package vn.unicom.thi360.audit.trace;

import static vn.unicom.thi360.audit.trace.TraceChain.*;
import static vn.unicom.thi360.audit.trace.TraceChain.Kind.*;
import static vn.unicom.thi360.audit.trace.TraceChain.State.*;

import org.springframework.stereotype.Service;

import vn.unicom.thi360.attempt.tracefeed.spi.IssuedAttemptFeed;
import vn.unicom.thi360.attempt.tracefeed.spi.PublishedScoreFeed;
import vn.unicom.thi360.classroom.spi.ClassroomLookupPort;
import vn.unicom.thi360.commerce.tracefeed.spi.CommittedUsageFeed;
import vn.unicom.thi360.commerce.tracefeed.spi.MoneyTraceFeed;
import vn.unicom.thi360.shared.api.ForbiddenException;
import vn.unicom.thi360.shared.api.NotFoundException;
import vn.unicom.thi360.shared.api.ValidationException;
import vn.unicom.thi360.support.workflow.spi.SupportWorkflowGraph.Origin;

import vn.unicom.thi360.audit.trace.DirectAuditStore.PathSource;
import vn.unicom.thi360.audit.trace.DirectAuditStore.PathRow;
import vn.unicom.thi360.identity.spi.Permission;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

@Service
public class AuditChainReader {
    private final DirectAuditReader audit;
    private final DirectAuditStore store;
    private final MoneyTraceFeed money;
    private final CommittedUsageFeed usage;
    private final IssuedAttemptFeed attempts;
    private final PublishedScoreFeed grades;
    private final GrantIssuanceEvidenceReader issuance;
    private final WorkflowEvidenceReader workflow;
    private final EventWorkflowBindingReader bindings;
    private final VisibleEventFileLinks fileLinks;
    private final Clock clock;
    private final ClassroomLookupPort classes;

    AuditChainReader(
            DirectAuditReader audit,
            DirectAuditStore store,
            MoneyTraceFeed money,
            CommittedUsageFeed usage,
            IssuedAttemptFeed attempts,
            PublishedScoreFeed grades,
            GrantIssuanceEvidenceReader issuance,
            WorkflowEvidenceReader workflow,
            EventWorkflowBindingReader bindings,
            Clock clock,
            ClassroomLookupPort classes, VisibleEventFileLinks fileLinks) {
        this.fileLinks = fileLinks;
        this.audit = audit;
        this.store = store;
        this.money = money;
        this.usage = usage;
        this.attempts = attempts;
        this.grades = grades;
        this.issuance = issuance;
        this.workflow = workflow;
        this.bindings = bindings;
        this.clock = clock;
        this.classes = classes;
    }

    // Context stays on the server and is reconstructed from authorized edges on every request.
    private record Node(Ref ref, UUID attempt, UUID payment, UUID issue) {
        UUID id() {
            return ref.id();
        }

        Node child(Kind kind, UUID id, Long version) {
            return new Node(
                    new Ref(kind, id, version),
                    kind == ATTEMPT ? id : attempt,
                    kind == PAYMENT ? id : payment,
                    null);
        }
    }

    private record Hop(Node target, String relation, UUID evidence, UUID cursor, Instant evidenceOccurredAt) {
        Hop(Node target, String relation, UUID evidence, UUID cursor) {
            this(target, relation, evidence, cursor, null);
        }

        Hop(Node target, String relation, UUID evidence) {
            this(target, relation, evidence, evidence);
        }

        Hop recordedAt(Instant at) {
            return new Hop(target, relation, evidence, cursor, at);
        }
    }

    private record Batch(State state, List<Hop> hops, UUID next, boolean hasRestricted) {
        static Batch empty(State state) {
            return new Batch(state, List.of(), null, false);
        }

        View view(Node origin, MoneyTraceFeed money) {
            if (state != PRESENT) return new Unavailable(state);
            var edges = new ArrayList<Edge>(hops.size());
            for (var h : hops) {
                String orderCode = null;
                if (h.target.ref.kind() == ORDER) {
                    // The order screen needs its business code. Resolve it under the caller's
                    // current order scope; a missing binding must not produce a usable link.
                    try {
                        var order = money.orderById(h.target.id());
                        if (order.isEmpty()) return new Unavailable(RESTRICTED);
                        orderCode = order.get().code();
                    } catch (ForbiddenException | NotFoundException denied) {
                        return new Unavailable(RESTRICTED);
                    }
                }
                edges.add(new Edge(origin.ref,h.relation,h.target.ref,h.evidence,orderCode,h.evidenceOccurredAt));
            }
            return new Present(
                    PRESENT,
                    hops.stream().map(h -> h.target.ref).toList(),
                    List.copyOf(edges),
                    next,
                    hasRestricted ? List.of(new Unavailable(RESTRICTED)) : null);
        }
    }

    private static final int MAX = 100;

    public View read(
            UUID event,
            Direction direction,
            Kind requested,
            List<String> via,
            UUID after,
            int limit) {
        if (limit < 1 || limit > MAX || via.size() > 8 || (after != null && requested == null))
            throw invalid();
        var row =
                audit.detail(
                        event); // Failure to see the origin is never converted into a visible
                                // branch.
        Kind kind;
        try {
            kind =
                    switch (String.valueOf(row.targetType())) {
                        case "PURCHASE_ORDER" -> ORDER;
                        case "CLASS_EXAM_ASSIGNMENT" -> ASSIGNMENT;
                        default -> Kind.valueOf(String.valueOf(row.targetType()));
                    };
        } catch (IllegalArgumentException unknown) {
            return new Unavailable(MISSING_SOURCE);
        }
        UUID id = AuditEventScope.exactUuid(row.targetId());
        if (id == null) return new Unavailable(MISSING_SOURCE);
        Node n =
                new Node(
                        new Ref(kind, id, null),
                        kind == ATTEMPT || kind == RESULT ? id : null,
                        kind == PAYMENT ? id : null,
                        kind == GRANT && "GRANT_CREATED".equals(row.action()) ? event : null);
        if (kind == RESULT) {
            var publication =
                    "SCORE_CORRECTED".equals(row.action())
                            ? store.correctionPublication(row, id)
                            : Optional.<UUID>empty();
            if (publication.isEmpty()) return new Unavailable(MISSING_SOURCE);
            var revision = grades.officialRevision(id, publication.get());
            if (revision.isEmpty()) return new Unavailable(MISSING_SOURCE);
            n =
                    new Node(
                            new Ref(RESULT, revision.get().id(), revision.get().ordinal()),
                            id,
                            null,
                            null);
        }
        var visited = new HashSet<Ref>();
        visited.add(n.ref);
        for (String step : via) {
            // KIND:evidenceId:targetId[:pageAnchor]. Neither ID grants direct navigation.
            String[] keys = step.split(":", -1);
            if (keys.length < 3 || keys.length > 4) throw invalid();
            Kind child;
            try {
                child = Kind.valueOf(keys[0]);
            } catch (IllegalArgumentException malformed) {
                throw invalid();
            }
            UUID evidence = uuid(keys[1]), target = uuid(keys[2]);
            Batch accessible =
                    branch(n, row, direction, child, keys.length == 4 ? uuid(keys[3]) : null, MAX);
            var next =
                    accessible.hops.stream()
                            .filter(
                                    h ->
                                            h.evidence.equals(evidence)
                                                    && h.target.id().equals(target))
                            .findFirst();
            if (next.isEmpty()) return new Unavailable(RESTRICTED);
            n = next.get().target;
            if (!visited.add(n.ref)) throw invalid();
        }
        // A correction links two direct receipts, not two copies of their shared refund target.
        boolean correctionOrigin = via.isEmpty() && kind == REFUND && "commerce".equals(row.module())
                && ((direction == Direction.REVERSE && "REFUND_REVERSED".equals(row.action()))
                || (direction == Direction.FORWARD && "REFUND_CONFIRMED".equals(row.action())));
        if (requested == AUDIT_EVENT) {
            if (!correctionOrigin) return new Unavailable(NOT_APPLICABLE);
            return after == null ? refundCorrection(row, n, direction) : new Unavailable(RESTRICTED);
        }
        if (requested != null) return branch(n, row, direction, requested, after, limit).view(n, money);
        var result = new ArrayList<View>();
        if (correctionOrigin) {
            var correction = refundCorrection(row, n, direction);
            if (correction instanceof Present) result.add(correction);
        }
        for (var target : targets(n.ref.kind(), direction)) {
            View view = branch(n, row, direction, target, null, limit).view(n, money);
            if (target == FILE && view instanceof Unavailable) continue;
            if (!(view instanceof Unavailable) || !result.contains(view)) result.add(view);
        }
        return result.isEmpty()
                ? new Unavailable(NOT_APPLICABLE)
                : new Branches(List.copyOf(result));
    }

    private View refundCorrection(AuditEventSummary root, Node refund, Direction direction) {
        try {
            audit.requireDestination(Permission.ORDER_VIEW);
            if (money.refund(refund.id()).isEmpty()) return new Unavailable(RESTRICTED);
            var originals = store.paths(PathSource.CONFIRM, true, refund.id(), null, 2);
            var corrections = store.paths(PathSource.REVERSE, true, refund.id(), null, 2);
            if (originals.size() != 1 || corrections.size() != 1) return new Unavailable(MISSING_SOURCE);
            var original = originals.getFirst();
            var correction = corrections.getFirst();
            boolean reverse = direction == Direction.REVERSE;
            if (!root.id().equals(reverse ? correction.event() : original.event())
                    || !original.event().equals(correction.corrected())
                    || !refund.id().equals(original.linked())
                    || original.order() == null || !original.order().equals(correction.order())
                    || original.payment() == null || !original.payment().equals(correction.payment()))
                return new Unavailable(MISSING_SOURCE);
            var witness = audit.detail(correction.event());
            // Reuse the movement branch's independent checks on the confirmed receipt,
            // refund, reversal and original movement before either receipt ID is disclosed.
            if (historicalHop(refund, LEDGER_ENTRY, direction, PathSource.REVERSE, true, correction) == null)
                return new Unavailable(MISSING_SOURCE);
            var from = new Ref(AUDIT_EVENT, root.id(), null);
            var to = new Ref(AUDIT_EVENT, reverse ? original.event() : correction.event(), null);
            var edge = new Edge(from, reverse ? "CORRECTS" : "CORRECTED_BY", to,
                    witness.id(), null, witness.occurredAt());
            return new Present(PRESENT, List.of(to), List.of(edge), null, null);
        } catch (ForbiddenException | NotFoundException denied) {
            return new Unavailable(RESTRICTED);
        }
    }

    private static List<Kind> targets(Kind kind, Direction direction) {
        boolean reverse = direction == Direction.REVERSE;
        return switch (kind) {
            case PAYMENT -> reverse ? List.of() : List.of(ORDER, GRANT, REFUND);
            case ORDER -> reverse ? List.of(PAYMENT_ATTEMPT) : List.of(PRODUCT, GRANT, PAYMENT);
            case CLASS -> reverse ? List.of() : List.of(ASSIGNMENT);
            case LEDGER_ENTRY -> List.of(LEDGER_ENTRY);
            case GRANT ->
                    reverse
                            ? List.of(ORDER, PAYMENT, ASSIGNMENT, COMPENSATION, REFUND)
                            : List.of(ATTEMPT, EXAM_SNAPSHOT);
            case ATTEMPT ->
                    reverse
                            ? List.of(GRANT, OPTIONAL_PART_SNAPSHOT)
                            : List.of(EXAM_SNAPSHOT, PART, OPTIONAL_PART_SNAPSHOT, RESULT, COMPENSATION);
            case PART, OPTIONAL_PART_SNAPSHOT -> List.of(QUESTION);
            case RESULT -> reverse ? List.of(RESULT) : List.of(QUESTION);
            case QUESTION -> List.of(MAPID);
            case ASSIGNMENT -> reverse ? List.of(CLASS) : List.of(GRANT);
            case COMPENSATION -> reverse ? List.of(ATTEMPT) : List.of(GRANT);
            case TICKET -> reverse ? List.of() : List.of(INCIDENT, FILE);
            case INCIDENT -> reverse ? List.of(TICKET) : List.of();
            case REFUND -> reverse ? List.of(PAYMENT, ORDER, LEDGER_ENTRY) : List.of(DECISION, LEDGER_ENTRY, GRANT);
            default -> List.of();
        };
    }

    private Batch branch(Node n, AuditEventSummary row, Direction d, Kind k, UUID after, int size) {
        if (!targets(n.ref.kind(), d).contains(k)) return Batch.empty(NOT_APPLICABLE);
        try {
            var path = historical(n,row,d,k,after,size);
            if (path != null) return path;
            return switch (n.ref.kind()) {
                case PAYMENT ->
                        switch (k) {
                            case ORDER ->
                                    single(
                                            n,
                                            ORDER,
                                            money.orderOfPayment(n.id()),
                                            "PAYMENT_ORDER",
                                            n.id(),
                                            RESTRICTED);
                            case REFUND ->
                                    page(
                                            n,
                                            money.refundsForPayment(n.id(), after, size + 1),
                                            size,
                                            id -> hop(n, REFUND, id, null, "PAYMENT_REFUND", id),
                                            NOT_YET);
                            default -> paidGrants(n, n.id(), after, size);
                        };
                case ORDER -> order(n, k, after, size);
                case GRANT -> grant(n, k, after, size);
                case COMPENSATION -> {
                    if (n.attempt == null || n.issue == null) yield Batch.empty(MISSING_SOURCE);
                    yield attempts.adjustment(n.attempt, n.issue)
                            .filter(n.id()::equals)
                            .map(
                                    id ->
                                            one(
                                                    hop(
                                                            n,
                                                            ATTEMPT,
                                                            n.attempt,
                                                            null,
                                                            "COMPENSATED_ATTEMPT",
                                                            id)))
                            .orElse(Batch.empty(MISSING_SOURCE));
                }
                case ATTEMPT -> attempt(n, k, after, size);
                case PART, OPTIONAL_PART_SNAPSHOT ->
                        page(
                                n,
                                attempts.items(n.attempt, n.id(), after, size + 1),
                                size,
                                i ->
                                        issuedQuestion(
                                                n,
                                                i.questionId(),
                                                i.questionVersionNo(),
                                                i.itemId(),
                                                "ISSUED_QUESTION"),
                                MISSING_SOURCE);
                case QUESTION -> {
                    if (n.issue == null || n.attempt == null || n.ref.version() == null)
                        yield Batch.empty(MISSING_SOURCE);
                    var observation =
                            attempts.knowledge(
                                    n.attempt, n.issue, n.id(), n.ref.version(), after, size + 1);
                    if (observation.isEmpty() || !observation.get().observed())
                        yield Batch.empty(MISSING_SOURCE);
                    yield page(
                            n,
                            observation.get().ids(),
                            size,
                            id -> new Hop(n.child(MAPID, id, null), "ISSUED_MAPID", n.issue, id),
                            NOT_APPLICABLE);
                }
                case RESULT -> result(n, k, after, size);
                case TICKET -> k == FILE ? fileBranch(n, row, after, size) : workflow(n, row, k, after, size);
                case INCIDENT -> workflow(n, row, k, after, size);
                default -> Batch.empty(NOT_APPLICABLE);
            };
        } catch (ForbiddenException | NotFoundException denied) {
            return Batch.empty(RESTRICTED);
        }
    }

    /** Enumerate only committed producer evidence. A caller-supplied cursor must itself
     * resolve to a currently visible edge in this exact branch before we continue. */
    private Batch historical(Node n, AuditEventSummary root, Direction d, Kind k, UUID after, int size) {
        Kind from=n.ref.kind();
        if (from==ORDER && k==GRANT && money.orderById(n.id()).isEmpty()) return Batch.empty(RESTRICTED);
        if (from==GRANT && (k==ORDER || k==PAYMENT)) {
            // A class or compensatory issuance has no purchase side, even when reached
            // through an attempt. Require its recorded origin and recheck the destination.
            for (PathSource other:List.of(PathSource.CLASS,PathSource.COMP)) {
                boolean byGrant=other==PathSource.CLASS;
                var rows=store.paths(other,byGrant,n.id(),null,2);
                if(rows.size()!=1) continue;
                var evidence=rows.getFirst();
                audit.detail(evidence.event());
                if(historicalHop(n,byGrant?ASSIGNMENT:COMPENSATION,d,other,byGrant,evidence)!=null)
                    return Batch.empty(NOT_APPLICABLE);
            }
        }
        if (from==COMPENSATION && k==GRANT) {
            if(n.issue==null || n.attempt==null) return Batch.empty(MISSING_SOURCE);
            return attempts.adjustment(n.attempt,n.issue).filter(n.id()::equals)
                    .filter(id->usage.compensatedAttempt(n.issue).filter(n.attempt::equals).isPresent())
                    .map(id->one(hop(n,GRANT,n.issue,null,"COMPENSATION_GRANT",id))).orElse(Batch.empty(MISSING_SOURCE));
        }
        if (from==REFUND && (k==ORDER || k==PAYMENT || k==DECISION)) {
            audit.requireDestination(Permission.ORDER_VIEW);
            boolean direct="REFUND".equals(root.targetType()) && n.id().toString().equals(root.targetId());
            PathSource receipt=direct ? switch(root.action()) {
                case "REFUND_REVERSED" -> PathSource.REVERSE;
                case "REFUND_REQUESTED" -> PathSource.REQUEST;
                case "REFUND_REJECTED" -> PathSource.REJECT;
                default -> PathSource.CONFIRM;
            } : PathSource.CONFIRM;
            var rows=store.paths(receipt,true,n.id(),null,2);
            if(rows.size()!=1 || direct && !rows.getFirst().event().equals(root.id())) return Batch.empty(MISSING_SOURCE);
            var r=rows.getFirst();
            var witness=audit.detail(r.event());
            var refund=money.refund(n.id()).orElseThrow(ForbiddenException::new);
            if(r.order()==null || r.payment()==null || !r.order().equals(refund.orderId()) || !r.payment().equals(refund.paymentId()))
                return Batch.empty(MISSING_SOURCE);
            if(k==PAYMENT && money.orderOfPayment(r.payment()).filter(r.order()::equals).isEmpty()) return Batch.empty(RESTRICTED);
            if(k==DECISION && r.decision()==null) return Batch.empty(MISSING_SOURCE);
            if(k==DECISION && money.decision(r.decision()).filter(dec->r.payment().equals(dec.paymentId())).isEmpty()) return Batch.empty(RESTRICTED);
            return one(hop(n,k,k==ORDER?r.order():k==PAYMENT?r.payment():r.decision(),null,receipt.action,r.event())
                    .recordedAt(witness.occurredAt()));
        }
        if(from==REFUND && k==LEDGER_ENTRY) audit.requireDestination(Permission.ORDER_VIEW);
        if(from==REFUND && k==LEDGER_ENTRY && d==Direction.FORWARD && !"REFUND_REVERSED".equals(root.action())) {
            var claims=store.paths(PathSource.CONFIRM,true,n.id(),null,2);
            if(claims.size()!=1) return Batch.empty(MISSING_SOURCE);
            var r=claims.getFirst();
            if("REFUND_CONFIRMED".equals(root.action()) && !r.event().equals(root.id())) return Batch.empty(MISSING_SOURCE);
            var witness=audit.detail(r.event());
            var original=money.originalRefundMovement(n.id()).orElse(null);
            if(original==null || !original.orderId().equals(r.order()) || !original.paymentId().equals(r.payment())
                    || !n.id().equals(r.linked())) return Batch.empty(MISSING_SOURCE);
            return one(new Hop(new Node(new Ref(k,original.id(),null),null,null,n.id()),"REFUND_MOVEMENT",r.event())
                    .recordedAt(witness.occurredAt()));
        }
        PathSource source; boolean byTarget;
        if(from==ORDER && k==GRANT && n.payment==null) {source=PathSource.PURCHASE;byTarget=false;}
        else if(from==GRANT && k==ORDER) {
            source=PathSource.PURCHASE;byTarget=true;
        }
        else if(from==CLASS && k==ASSIGNMENT || from==ASSIGNMENT && k==CLASS) {source=PathSource.ROOM;byTarget=from==ASSIGNMENT;}
        else if(from==GRANT && k==ASSIGNMENT || from==ASSIGNMENT && k==GRANT) {source=PathSource.CLASS;byTarget=from==GRANT;}
        else if((from==ATTEMPT || from==GRANT) && k==COMPENSATION) {source=PathSource.COMP;byTarget=from==ATTEMPT;}
        else if(from==REFUND && k==GRANT || from==GRANT && k==REFUND) {source=PathSource.REVOKE;byTarget=from==GRANT;}
        else if(from==REFUND && k==LEDGER_ENTRY || from==LEDGER_ENTRY && k==LEDGER_ENTRY) {
            source=PathSource.REVERSE;byTarget=true;
            if(from==LEDGER_ENTRY && n.issue==null) return Batch.empty(MISSING_SOURCE);
        }
        else return null;
        audit.requireDestination(switch (source) {
            case CLASS, ROOM -> Permission.CLASS_VIEW;
            case COMP -> Permission.ATTEMPT_VIEW;
            default -> Permission.ORDER_VIEW;
        });
        UUID lookup=from==LEDGER_ENTRY?n.issue:n.id();
        var found=new ArrayList<Hop>(); UUID scan=null; boolean started=after==null, restricted=false;
        do {
            var rows=store.paths(source,byTarget,lookup,scan,MAX);
            for(var r:rows) {
                if(root.action().equals(source.action) && root.targetId().equals(n.id().toString())
                        && !r.event().equals(root.id())) continue;
                if (source==PathSource.REVERSE && "REFUND_CONFIRMED".equals(root.action())
                        && root.targetId().equals(n.id().toString()) && !root.id().equals(r.corrected())) continue;
                Hop h;
                try {
                    var witness=audit.detail(r.event());
                    h=historicalHop(n,k,d,source,byTarget,r);
                    if(h!=null) h=h.recordedAt(witness.occurredAt());
                } catch(ForbiddenException | NotFoundException denied) {if(started) restricted=true;continue;}
                if(h==null) continue;
                if(!started) {started=h.cursor.equals(after);continue;}
                if(found.size()==size) return new Batch(PRESENT,found,found.getLast().cursor,restricted);
                found.add(h);
            }
            scan=rows.size()==MAX?rows.getLast().event():null;
        } while(scan!=null);
        if(!started || found.isEmpty() && restricted) return Batch.empty(RESTRICTED);
        return found.isEmpty()?Batch.empty(MISSING_SOURCE):new Batch(PRESENT,found,null,restricted);
    }

    private Hop historicalHop(Node n, Kind k, Direction direction, PathSource source, boolean byTarget, PathRow r) {
        if(r.target()==null || r.linked()==null) return null;
        UUID dst=byTarget?r.linked():r.target();
        switch(source) {
            case REQUEST, REJECT, CONFIRM -> throw new IllegalStateException();
            case PURCHASE -> {
                var visible=usage.purchaseOrder(r.target()).orElseThrow(ForbiddenException::new);
                if(!visible.equals(r.linked())) return null;
            }
            case ROOM, CLASS -> {
                UUID assignment=source==PathSource.CLASS?r.linked():r.target();
                if(r.room()==null) return null;
                var room=usage.assignedClass(assignment).orElseThrow(ForbiddenException::new);
                if(!room.equals(r.room())) return null;
                if(classes.findById(room).filter(c->!c.deleted()).isEmpty()) throw new ForbiddenException();
                if(source==PathSource.CLASS && !usage.classAssignment(r.target()).filter(assignment::equals).isPresent()) return null;
            }
            case COMP -> {
                var grant=usage.compensatedAttempt(r.linked());
                if(grant.filter(r.target()::equals).isEmpty()) return null;
                var id=attempts.adjustment(r.target(),r.linked()).orElse(null);
                return id==null?null:new Hop(new Node(new Ref(COMPENSATION,id,null),r.target(),null,r.linked()),
                        "COMPENSATED_ATTEMPT",r.event());
            }
            case REVOKE -> {
                if(r.order()==null) return null;
                var refund=money.refund(r.linked()).orElseThrow(ForbiddenException::new);
                var order=usage.purchaseOrder(r.target()).orElseThrow(ForbiddenException::new);
                if(!order.equals(r.order()) || !order.equals(refund.orderId())) return null;
            }
            case REVERSE -> {
                if(r.original()==null || r.corrected()==null || r.order()==null || r.payment()==null) return null;
                var confirmed=audit.detail(r.corrected());
                if(!"commerce".equals(confirmed.module()) || !"REFUND_CONFIRMED".equals(confirmed.action())
                        || !"REFUND".equals(confirmed.targetType()) || !r.target().toString().equals(confirmed.targetId())) return null;
                var refund=money.refund(r.target()).orElseThrow(ForbiddenException::new);
                var reversal=money.transition(r.linked()).orElseThrow(ForbiddenException::new);
                var original=money.transition(r.original()).orElseThrow(ForbiddenException::new);
                if(!r.order().equals(refund.orderId()) || !r.payment().equals(refund.paymentId())
                        || !r.original().equals(reversal.correctsId())) return null;
                for(var leg:List.of(original,reversal))
                    if(!r.target().equals(leg.refundId()) || !r.order().equals(leg.orderId()) || !r.payment().equals(leg.paymentId())) return null;
                boolean previous=n.ref.kind()==LEDGER_ENTRY && direction==Direction.REVERSE;
                if(n.ref.kind()==LEDGER_ENTRY && !n.id().equals(previous?r.linked():r.original())) return null;
                return new Hop(new Node(new Ref(k,previous?r.original():r.linked(),null),null,null,r.target()),
                        previous?"ORIGINAL_REFUND_MOVEMENT":"REFUND_REVERSAL",r.event());
            }
        }
        return hop(n,k,dst,null,source.action,r.event());
    }

    private Batch fileBranch(Node n, AuditEventSummary row, UUID after, int size) {
        var visible = fileLinks.desk(row, n.id());
        int start = 0;
        if (after != null) {
            while (start < visible.size() && !visible.get(start).fileId().equals(after)) start++;
            if (start == visible.size()) return Batch.empty(RESTRICTED);
            start++;
        }
        return page(n, visible.subList(start, visible.size()), size,
                link -> new Hop(n.child(FILE, link.fileId(), null), "MESSAGE_FILE", link.messageId(), link.fileId()),
                RESTRICTED);
    }

    private Batch order(Node n, Kind k, UUID after, int size) {
        var free = money.freeOrder(n.id());
        if (k == PRODUCT)
            return page(
                    n,
                    money.purchasedVersions(n.id(), after, size + 1),
                    size,
                    p ->
                            hop(
                                    n,
                                    PRODUCT,
                                    p.examId(),
                                    (long) p.version(),
                                    "PURCHASED_VERSION",
                                    p.lineId()),
                    MISSING_SOURCE);
        if (k == GRANT) {
            if (n.payment != null) return paidGrants(n, n.payment, after, size);
            return Batch.empty(MISSING_SOURCE);
        }
        if (n.payment != null) return Batch.empty(NOT_APPLICABLE);
        if (free.isEmpty()) return Batch.empty(MISSING_SOURCE);
        if (free.get()) return Batch.empty(NOT_APPLICABLE);
        return page(
                n,
                money.paymentsForOrder(n.id(), after, size + 1),
                size,
                id -> hop(n, k, id, null, "ORDER_PAYMENT_ATTEMPT", id),
                NOT_YET);
    }

    private Batch paidGrants(Node n, UUID payment, UUID after, int size) {
        var awaiting = money.awaitingFirstGrant(payment);
        if (awaiting.isEmpty()) return Batch.empty(RESTRICTED);
        var found = new ArrayList<Hop>();
        boolean restricted = false;
        UUID cursor = null;
        boolean started = after == null;
        while (true) {
            var ids = store.issuanceEventsForPayment(payment, cursor, MAX);
            for (UUID event : ids) {
                GrantIssuanceEvidenceReader.Result claim;
                try {
                    claim = issuance.forEvent(event);
                } catch (NotFoundException denied) {
                    restricted = true;
                    continue;
                }
                if (claim instanceof GrantIssuanceEvidenceReader.Result.Restricted) {
                    restricted = true;
                    continue;
                }
                if (claim instanceof GrantIssuanceEvidenceReader.Result.Present p
                        && payment.equals(p.paymentId())
                        && (n.ref.kind() != ORDER || n.id().equals(p.orderId()))) {
                    if (!started) { started = event.equals(after); continue; }
                    if (found.size() == size)
                        return new Batch(PRESENT, found, found.getLast().evidence, restricted);
                    found.add(
                            new Hop(
                                    new Node(
                                            new Ref(GRANT, p.grantId(), null),
                                            null,
                                            payment,
                                            event),
                                    "PAID_ISSUANCE",
                                    event).recordedAt(p.occurredAt()));
                }
            }
            if (ids.size() < MAX) break;
            cursor = ids.getLast();
        }
        if (!started) return Batch.empty(RESTRICTED);
        return found.isEmpty()
                ? Batch.empty(
                        restricted
                                ? RESTRICTED
                                : awaiting.get() ? NOT_YET : MISSING_SOURCE)
                : new Batch(PRESENT, found, null, restricted);
    }

    private Batch grant(Node n, Kind k, UUID after, int size) {
        if (k == ATTEMPT)
            return page(
                    n,
                    usage.forGrant(n.id(), after, size + 1),
                    size,
                    u -> hop(n, ATTEMPT, u.attemptId(), null, "DEBITED_GRANT", u.evidenceId()),
                    NOT_YET);
        if (k == EXAM_SNAPSHOT)
            return usage.grantedVersion(n.id())
                    .map(
                            g ->
                                    one(
                                            hop(
                                                    n,
                                                    k,
                                                    g.examId(),
                                                    (long) g.grantedVersion(),
                                                    "GRANTED_VERSION",
                                                    g.grantId())))
                    .orElse(Batch.empty(MISSING_SOURCE));
        if (k != PAYMENT) return Batch.empty(MISSING_SOURCE);
        var issued = store.paths(PathSource.PURCHASE,true,n.id(),null,2);
        if (issued.size()!=1 || issued.getFirst().linked()==null
                || n.issue!=null && !n.issue.equals(issued.getFirst().event())) return Batch.empty(MISSING_SOURCE);
        UUID recordedOrder = issued.getFirst().linked();
        if (!usage.purchaseOrder(n.id()).filter(recordedOrder::equals).isPresent()) return Batch.empty(RESTRICTED);
        if (money.freeOrder(recordedOrder).orElse(false)) return Batch.empty(NOT_APPLICABLE);
        UUID issue = n.issue != null ? n.issue : store.issuanceEvent(n.id()).orElse(null);
        if (issue == null) return Batch.empty(MISSING_SOURCE);
        GrantIssuanceEvidenceReader.Result claim;
        try {
            claim = issuance.forEvent(issue);
        } catch (NotFoundException denied) {
            return Batch.empty(RESTRICTED);
        }
        if (claim instanceof GrantIssuanceEvidenceReader.Result.Present p
                && p.grantId().equals(n.id()))
            return one(hop(n, PAYMENT, p.paymentId(), null, "PAID_ISSUANCE", p.eventId()).recordedAt(p.occurredAt()));
        return Batch.empty(
                claim instanceof GrantIssuanceEvidenceReader.Result.Restricted
                        ? RESTRICTED
                        : MISSING_SOURCE);
    }

    private Batch attempt(Node n, Kind k, UUID after, int size) {
        if (k == GRANT)
            return usage.forAttempt(n.id())
                    .map(
                            u ->
                                    one(
                                            hop(
                                                    n,
                                                    GRANT,
                                                    u.grantId(),
                                                    null,
                                                    "DEBITED_GRANT",
                                                    u.evidenceId())))
                    .orElse(Batch.empty(MISSING_SOURCE));
        if (k == EXAM_SNAPSHOT)
            return attempts.exam(n.id())
                    .map(
                            e ->
                                    one(
                                            hop(
                                                    n,
                                                    k,
                                                    e.examId(),
                                                    (long) e.examVersionNo(),
                                                    "OPENED_VERSION",
                                                    e.attemptId())))
                    .orElse(Batch.empty(MISSING_SOURCE));
        if (k == RESULT)
            return grades.officialAt(n.id(), clock.instant())
                    .map(r -> one(hop(n, k, r.id(), r.ordinal(), "OFFICIAL_RESULT", r.id())))
                    .orElse(Batch.empty(MISSING_SOURCE));
        boolean optional = k == OPTIONAL_PART_SNAPSHOT;
        var parts = attempts.parts(n.id(), optional, after, size + 1);
        if (optional && parts.stream().anyMatch(p -> !p.confirmed()
                || !("OPEN".equals(p.state()) || "CLOSED".equals(p.state())))) return Batch.empty(NOT_YET);
        return page(
                n,
                parts,
                size,
                p -> hop(n, k, p.id(), null, "ISSUED_PART", p.id()),
                optional ? MISSING_SOURCE : NOT_YET);
    }

    private Batch result(Node n, Kind k, UUID after, int size) {
        var current = grades.officialRevision(n.attempt, n.id());
        if (current.isEmpty()) return Batch.empty(MISSING_SOURCE);
        if (k == RESULT) {
            var prior = current.get().previousId();
            if (prior == null)
                return Batch.empty(
                        current.get().initialIssuance() ? NOT_APPLICABLE : MISSING_SOURCE);
            return grades.officialRevision(n.attempt, prior)
                    .map(r -> one(hop(n, RESULT, r.id(), r.ordinal(), "PREVIOUS_RESULT", n.id())))
                    .orElse(Batch.empty(MISSING_SOURCE));
        }
        return page(
                n,
                grades.issuedLeaves(n.attempt, n.id(), after, size + 1),
                size,
                i ->
                        issuedQuestion(
                                n,
                                i.questionId(),
                                i.questionVersion(),
                                i.itemId(),
                                "GRADED_ISSUED_ITEM"),
                MISSING_SOURCE);
    }

    private Batch workflow(Node n, AuditEventSummary row, Kind k, UUID after, int size) {
        if (n.ref.kind() == TICKET
                && row.targetType().equals("TICKET")
                && n.id().toString().equals(row.targetId())) {
            var binding = bindings.byEvent(row.id()).orElse(null);
            if (!(binding instanceof EventWorkflowBindingReader.Binding.TicketChange change))
                return Batch.empty(MISSING_SOURCE);
            var read = workflow.incidentAtChange(n.id(), change.changeId());
            if (read
                    instanceof
                    WorkflowEvidenceReader.Read.Present<WorkflowEvidenceReader.IncidentLink> p)
                return one(
                        hop(
                                n,
                                k,
                                p.value().incidentId(),
                                null,
                                p.value().action().name(),
                                p.value().changeId()).recordedAt(p.value().occurredAt()));
            return Batch.empty(
                    read instanceof WorkflowEvidenceReader.Read.Restricted<?>
                            ? RESTRICTED
                            : read instanceof WorkflowEvidenceReader.Read.NotApplicable<?>
                                    ? NOT_APPLICABLE
                                    : MISSING_SOURCE);
        }
        var read =
                workflow.edges(
                        n.ref.kind() == INCIDENT ? Origin.INCIDENT : Origin.TICKET,
                        n.id(),
                        after,
                        size);
        if (!(read instanceof WorkflowEvidenceReader.Read.Present<WorkflowEvidenceReader.Edges> p))
            return Batch.empty(RESTRICTED);
        var edges = p.value();
        var hops =
                edges.visible().stream()
                        .filter(e -> k == TICKET || e.visibleIncidentId() != null)
                        .map(
                                e ->
                                        hop(
                                                n,
                                                k,
                                                k == TICKET ? e.ticketId() : e.visibleIncidentId(),
                                                null,
                                                e.action().name(),
                                                e.changeId()).recordedAt(e.occurredAt()))
                        .toList();
        return hops.isEmpty()
                ? Batch.empty(edges.restricted() ? RESTRICTED : NOT_YET)
                : new Batch(PRESENT, hops, edges.nextAfterVisibleChangeId(), edges.restricted());
    }

    private static Hop hop(Node n, Kind k, UUID id, Long version, String relation, UUID evidence) {
        return new Hop(n.child(k, id, version), relation, evidence);
    }

    private static Hop issuedQuestion(
            Node n, UUID question, long version, UUID item, String relation) {
        return new Hop(
                new Node(new Ref(QUESTION, question, version), n.attempt, n.payment, item),
                relation,
                item);
    }

    private static Batch one(Hop hop) {
        return new Batch(PRESENT, List.of(hop), null, false);
    }

    private static Batch single(
            Node n, Kind k, Optional<UUID> target, String relation, UUID evidence, State absent) {
        return target.map(id -> one(hop(n, k, id, null, relation, evidence)))
                .orElse(Batch.empty(absent));
    }

    private static <T> Batch page(
            Node n, List<T> rows, int size, Function<T, Hop> map, State absent) {
        if (rows.isEmpty()) return Batch.empty(absent);
        var hops = rows.stream().limit(size).map(map).toList();
        return new Batch(PRESENT, hops, rows.size() > size ? hops.getLast().cursor : null, false);
    }

    private static UUID uuid(String value) {
        var id = AuditEventScope.exactUuid(value);
        if (id == null) throw invalid();
        return id;
    }

    private static ValidationException invalid() {
        return new ValidationException(List.of());
    }
}
