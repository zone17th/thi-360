package vn.unicom.thi360.reporting.query;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import vn.unicom.thi360.reporting.metric.LearningCohortSelector;
import vn.unicom.thi360.reporting.metric.IncidentExportEvidence.Receipt;
import vn.unicom.thi360.reporting.metric.IncidentReportEvidence.ReadReceipt;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.audit.spi.AuditEvent;
import vn.unicom.thi360.audit.spi.AuditRecorder;
import vn.unicom.thi360.identity.spi.OperationsAccess;
import vn.unicom.thi360.identity.spi.OperationsAccess.*;
import vn.unicom.thi360.identity.spi.Permission;
import vn.unicom.thi360.identity.spi.SupportReportScope;
import vn.unicom.thi360.shared.api.ForbiddenException;
import vn.unicom.thi360.shared.api.BusinessRuleException;

/** Snapshot ownership is bound to realm + principal, not to a browser-provided scope/version. */
@Service
@Transactional(isolation = Isolation.REPEATABLE_READ)
public class AppliedReports implements ReportSnapshotReader {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final OperationsAccess access;
    private final SupportReportScope supportScope;
    private final ReportSources sources;
    private final ObjectProvider<ReportSourceBindings.OrderVisibility> visibility;
    private final AuditRecorder audit;
    private final SnapshotOrderEvidence orderHistory;

    AppliedReports(JdbcTemplate db, ObjectMapper json, OperationsAccess access, SupportReportScope supportScope, ReportSources sources,
            ObjectProvider<ReportSourceBindings.OrderVisibility> visibility, AuditRecorder audit,SnapshotOrderEvidence orderHistory) {
        this.db=db; this.json=json; this.access=access; this.sources=sources; this.visibility=visibility; this.audit=audit;
        this.supportScope=supportScope;
        this.orderHistory=orderHistory;
    }

    public List<ReportDictionary.Definition> dictionary() {
        return ReportDictionary.forGroups(access.reportGroups(access.currentSession()));
    }

    private void requireScope(Session owner, ReportFilter f) {
        if (!access.reportGroups(owner).contains(f.group())) throw new ForbiddenException();
        // Never accept an internal queue key from a client or a historical filter.
        if (f.teamId() != null) throw new ForbiddenException();
    }

    public Summary apply(ReportFilter filter, boolean orderDetails) {
        if (filter == null) throw ReportFilter.invalid();
        var owner = access.currentSession();
        requireScope(owner,filter);
        Set<UUID> aggregateQueues = Set.of();
        if (filter.group() == MetricGroup.SUPPORT) {
            aggregateQueues = Set.copyOf(supportScope.currentAggregateQueueIds());
            if (aggregateQueues.isEmpty()) throw new ForbiddenException();
        }
        if (orderDetails) requireOrderPolicy(owner,filter.group());
        long version = access.scopeVersion(owner);
        var dictionary = ReportDictionary.forGroups(Set.of(filter.group()));
        var id = UUID.randomUUID();
        var source = sources.capture(id,filter,dictionary,aggregateQueues,owner);
        var result = new Summary(id,filter,1,ReportDictionary.versionFor(filter.group()),version,
                db.queryForObject("select transaction_timestamp()",Timestamp.class).toInstant(),
                Map.copyOf(source.cuts()),dictionary,Map.copyOf(source.measures()));
        Map<UUID,Long> allowed = orderDetails ? requireOrderPolicy(owner,filter.group()).versions(owner,
                source.rows().stream().map(r -> r.line().orderId()).collect(Collectors.toUnmodifiableSet())) : Map.of();
        var permitted = source.rows().stream().filter(r -> allowed.containsKey(r.line().orderId())).toList();
        // The row ACL version is supplied by the live source owner. The LEDGER observation revision
        // separately identifies which historical order relation was visible to this cash movement.
        var pins = orderDetails ? orderHistory.pin(source.cuts().get("commerce"),
                permitted.stream().map(r -> r.line().orderId()).collect(Collectors.toUnmodifiableSet())) : null;
        db.update("""
                INSERT INTO reporting.applied_snapshot(id,principal_id,realm,metric_group,has_order_details,summary)
                VALUES (?,?,?,?,?,?::jsonb)
                """,id,owner.principalId(),owner.realm().name(),filter.group().name(),orderDetails,
                encode(new Payload(result,aggregateQueues,source.metricCuts(),pins,source.incidentCut(),source.incidentReceipt(),source.readReceipt(),owner.sessionId(),source.learning())));
        if (orderDetails) {
            db.batchUpdate("""
                    INSERT INTO reporting.applied_order_line(snapshot_id,order_id,relationship_version,transition_id,confirmed_at,kind,vnd)
                    VALUES (?,?,?,?,?,?,?)
                    """,permitted,256,(ps,r) -> {
                var line = r.line();
                ps.setObject(1,id); ps.setObject(2,line.orderId()); ps.setLong(3,allowed.get(line.orderId()));
                ps.setObject(4,r.transition()); ps.setTimestamp(5,Timestamp.from(line.confirmedAt()));
                ps.setString(6,r.kind()); ps.setLong(7,line.vnd());
            });
            var proof=orderRows(id);
            if (proof.size()!=permitted.size()) throw new IllegalStateException("Incomplete applied order lines");
            db.update("update reporting.applied_snapshot set summary=jsonb_set(summary,'{orderRowProof}',to_jsonb(?::text)) where id=?",proof.digest(),id);
        }
        requireScope(owner,filter);
        requireQueues(owner,aggregateQueues);
        if ((orderDetails || !source.learning().isEmpty()) && version != access.scopeVersion(owner)) throw new ForbiddenException();
        audit.record(AuditEvent.builder("reporting","REPORT_SNAPSHOT_APPLIED").target("REPORT_SNAPSHOT",id.toString(),null)
                .after(Map.of("group",filter.group().name(),"orderDetails",orderDetails)).build());
        return result;
    }

    private void requireQueues(Session owner,Set<UUID> queues) {
        if (queues.isEmpty()) return;
        long before=access.scopeVersion(owner);
        for (UUID queue:queues) supportScope.requireAggregateQueue(owner,queue);
        if (before!=access.scopeVersion(owner)) throw new ForbiddenException();
    }

    private ReportSourceBindings.OrderVisibility requireOrderPolicy(Session owner, MetricGroup group) {
        if (group != MetricGroup.COMMERCE) throw new ForbiddenException();
        access.requirePermission(owner,Permission.ORDER_VIEW);
        var policy = visibility.getIfAvailable();
        if (policy == null) throw new ForbiddenException();
        return policy;
    }

    private record StoredSummary(MetricGroup group, String json, boolean details, boolean expired,
            Set<UUID> aggregateQueues,boolean hasHistoryManifest, UUID incidentCut, String receipt, String readReceipt,String learning) {}
    private record Saved(Summary summary) {}
    private Saved saved(Session owner, UUID id, boolean details, boolean forExport) {
        return saved(owner,id,details,forExport,null);
    }

    private Saved saved(Session owner, UUID id, boolean details, boolean forExport, ExportGrant heldGrant) {
        // Check principal before revealing even expiry or existence. Do not return source references in errors.
        var s = db.query("""
                SELECT metric_group,coalesce(summary->'result',summary),has_order_details,invalidated_at IS NOT NULL,
                       ARRAY(SELECT jsonb_array_elements_text(COALESCE(summary->'aggregateQueues',
                           CASE WHEN summary->>'aggregateQueue' IS NULL THEN '[]'::jsonb
                                ELSE jsonb_build_array(summary->>'aggregateQueue') END))::uuid),
                       jsonb_typeof(summary->'orderHistory')='object', (summary->>'incidentCut')::uuid,summary->>'incidentReceipt',summary->>'readReceipt',summary->>'learning'
                FROM reporting.applied_snapshot
                WHERE id=? AND principal_id=? AND realm=? AND summary->>'ownerSession'=?
                """,(rs,n) -> new StoredSummary(MetricGroup.valueOf(rs.getString(1)),rs.getString(2),rs.getBoolean(3),
                        rs.getBoolean(4),queueIds(rs.getArray(5)),rs.getBoolean(6),rs.getObject(7,UUID.class),rs.getString(8),rs.getString(9),rs.getString(10)),
                id,owner.principalId(),owner.realm().name(),owner.sessionId()).stream().findFirst().orElseThrow(ForbiddenException::new);
        if (!access.reportGroups(owner).contains(s.group)) throw new ForbiddenException();
        requireQueues(owner,s.aggregateQueues);
        if (details) {
            requireOrderPolicy(owner,s.group);
            // ORDER_VIEW proves the destination order, not its cash movements or a per-order net.
            // Withhold even page metadata until MONEY supplies an original tuple and live field grant.
            throw new ForbiddenException();
        }
        var summary = decode(s.json);
        if (heldGrant!=null && (!id.equals(summary.snapshotId()) || summary.filter()==null
                || summary.filter().group()!=s.group || !heldGrant.groups().equals(Set.of(s.group))))
            throw new ForbiddenException();
        requireScope(owner,summary.filter());
        if (details && access.scopeVersion(owner) != summary.scopeVersion()) throw new ForbiddenException();
        if (s.expired || details && !s.hasHistoryManifest) throw new ReportSnapshotExpiredException();
        sources.learning.verify(owner,summary,s.learning,json,forExport);
        var incident=summary.totals().get("incidents");
        if (s.group==MetricGroup.SUPPORT && forExport && (incident==null || incident.value()==null))
            throw new ForbiddenException();
        if (s.group==MetricGroup.SUPPORT && incident!=null && incident.value()!=null) {
            var read=privateProof(s.readReceipt,ReadReceipt.class);
            if (heldGrant!=null) {
                var receipt=privateProof(s.receipt,Receipt.class);
                if (summary.scopeVersion()!=heldGrant.scopeVersion() ||
                        incident.value()<0 || incident.availability()!=(incident.value()==0 ? Availability.CONFIRMED_ZERO : Availability.DATA)
                        || !"AT_INCIDENT_MEMBERSHIP_CUT".equals(incident.reason()))
                    throw new ForbiddenException();
                sources.requireFinalIncidents(heldGrant,summary.filter(),s.aggregateQueues,s.incidentCut,read,receipt,incident.value());
                requireQueues(owner,s.aggregateQueues);
                return new Saved(summary);
            }
            Measure checked;
            if (forExport) {
                var receipt=privateProof(s.receipt,Receipt.class);
                if (read==null || read.format()!=1 || read.binding()==null || read.binding().cut()==null || receipt==null || receipt.binding()==null ||
                        read.binding().scopeVersion()!=summary.scopeVersion() || receipt.binding().grant()==null || receipt.binding().grant().scopeVersion()!=summary.scopeVersion() ||
                        !owner.equals(read.binding().owner()) || !ReportSources.selection(summary.filter(),s.aggregateQueues,s.incidentCut).equals(read.binding().selection()) ||
                        !Objects.equals(read.binding().cut().epoch(),receipt.epoch()) || !read.pages().equals(receipt.pages()))
                    throw new ForbiddenException();
                checked=sources.readIncidents(owner,s.aggregateQueues,s.incidentCut,receipt);
            } else checked=sources.readIncident(summary.filter(),s.aggregateQueues,s.incidentCut,read);
            if (!incident.equals(checked)) {
                if (forExport) throw new ForbiddenException();
                var totals=new TreeMap<>(summary.totals());
                totals.put("incidents",ReportSources.incidentUnavailable());
                summary=new Summary(summary.snapshotId(),summary.filter(),summary.filterVersion(),summary.definitionVersion(),
                        summary.scopeVersion(),summary.asOf(),summary.watermarks(),summary.dictionary(),Map.copyOf(totals));
            }
            requireQueues(owner,s.aggregateQueues);
        }
        return new Saved(summary);
    }

    public Summary summary(UUID id) { return saved(access.currentSession(),id,false,false).summary; }

    private static Set<UUID> queueIds(java.sql.Array array) throws java.sql.SQLException {
        try {
            return Arrays.stream((Object[])array.getArray()).map(v -> UUID.fromString(v.toString()))
                    .collect(Collectors.toUnmodifiableSet());
        } finally { array.free(); }
    }

    public Page details(UUID id,String metric,UUID cursor,int size) {
        var caller=access.currentSession();
        var summary=saved(caller,id,true,false).summary;
        return page(caller,summary,metric,cursor,size,false);
    }

    private record OrderRows(long size,String digest) {}
    // The random page anchor, source transition, original ACL and historical relation all belong
    // to this saved selection. Do not reconstruct missing rows or a legacy proof on read.
    private OrderRows orderRows(UUID snapshot) {
        return db.queryForObject("""
                SELECT count(*),encode(sha256(convert_to(coalesce(string_agg(
                  encode(sha256(convert_to(jsonb_build_array(l.snapshot_id,l.anchor,l.order_id,l.relationship_version,
                    l.transition_id,extract(epoch from l.confirmed_at),l.kind,l.vnd,
                    s.summary->'orderHistory'->l.order_id::text)::text,'UTF8')),'hex'),
                  '' order by l.transition_id),''),'UTF8')),'hex')
                FROM reporting.applied_order_line l JOIN reporting.applied_snapshot s ON s.id=l.snapshot_id
                WHERE l.snapshot_id=?
                """,(rs,n)->new OrderRows(rs.getLong(1),rs.getString(2)),snapshot);
    }
    private record Stored(UUID anchor,long version,OrderLine line,SnapshotOrderEvidence.Pin history) {
        UUID cursor(String metric) {
            return UUID.nameUUIDFromBytes((anchor + ":" + metric).getBytes(StandardCharsets.UTF_8));
        }
    }
    private List<Stored> visibleOrders(Session owner,Summary summary,String metric,boolean fixedExport) {
        if (metric == null || summary.dictionary().stream().noneMatch(d -> d.family().equals("MONEY") && d.key().equals(metric)))
            throw ReportFilter.invalid();
        // A kind-filtered page would label its order IDs even if the JSON omitted kind.
        if (!"net".equals(metric)) throw new ForbiddenException();
        if (fixedExport && !ReportDictionary.VERSION.equals(summary.definitionVersion())) throw new ReportSnapshotExpiredException();
        var measure=summary.totals().get(metric);
        if (measure==null || measure.availability()==Availability.SOURCE_UNAVAILABLE || measure.availability()==Availability.NOT_APPLICABLE)
            throw new BusinessRuleException("REPORT_DETAIL_SOURCE_UNAVAILABLE");
        var candidates = db.query("""
                SELECT l.anchor,l.relationship_version,l.order_id,l.confirmed_at,l.vnd,
                       (s.summary->'orderHistory'->(l.order_id::text)->>'historyId')::uuid,
                       (s.summary->'orderHistory'->(l.order_id::text)->>'observationRevision')::bigint
                FROM reporting.applied_order_line l JOIN reporting.applied_snapshot s ON s.id=l.snapshot_id
                WHERE l.snapshot_id=? ORDER BY l.confirmed_at DESC,l.transition_id DESC
                """,(rs,n) -> new Stored(rs.getObject(1,UUID.class),rs.getLong(2),new OrderLine(
                        rs.getObject(3,UUID.class),rs.getTimestamp(4).toInstant(),rs.getLong(5)),new SnapshotOrderEvidence.Pin(rs.getObject(6,UUID.class),rs.getObject(7,Long.class))),summary.snapshotId());
        var keys = candidates.stream().map(r -> r.line.orderId()).collect(Collectors.toUnmodifiableSet());
        var allowed = requireOrderPolicy(owner,summary.filter().group()).versions(owner,keys);
        var visible = candidates.stream().filter(r -> Objects.equals(allowed.get(r.line.orderId()),r.version)).toList();
        // A job may already have written these rows. Never silently shrink its next page
        // or allow an older artifact after a source relationship changes (including A->B->A).
        if (fixedExport && visible.size()!=candidates.size()) throw new ForbiddenException();
        var savedProof=db.queryForObject("select summary->>'orderRowProof' from reporting.applied_snapshot where id=?",
                String.class,summary.snapshotId());
        if (savedProof==null || !savedProof.equals(orderRows(summary.snapshotId()).digest())) throw new ReportSnapshotExpiredException();
        if (visible.stream().anyMatch(r -> r.history().historyId()==null))
            throw new BusinessRuleException("REPORT_DETAIL_SOURCE_UNAVAILABLE");
        try {
            var retained=orderHistory.pin(summary.watermarks().get("commerce"),
                    visible.stream().map(r -> r.line().orderId()).collect(Collectors.toUnmodifiableSet()));
            if (visible.stream().anyMatch(r -> !r.history().equals(retained.get(r.line().orderId()))))
                throw new ReportSnapshotExpiredException();
        } catch (IllegalArgumentException | IllegalStateException lostCut) {
            throw new ReportSnapshotExpiredException();
        }
        return visible;
    }
    private Page page(Session owner,Summary summary,String metric,UUID cursor,int size,boolean fixedExport) {
        if (size < 1 || size > 200) throw ReportFilter.invalid();
        var visible=visibleOrders(owner,summary,metric,fixedExport);
        int start = 0;
        if (cursor != null) {
            while (start < visible.size() && !visible.get(start).cursor(metric).equals(cursor)) start++;
            if (start == visible.size()) throw new ForbiddenException();
            start++;
        }
        int end = start + Math.min(size,visible.size()-start);
        requireScope(owner,summary.filter());
        access.requirePermission(owner,Permission.ORDER_VIEW);
        if (access.scopeVersion(owner) != summary.scopeVersion()) throw new ForbiddenException();
        return new Page(summary.snapshotId(),metric,visible.subList(start,end).stream().map(Stored::line).toList(),visible.size(),
                end < visible.size() ? visible.get(end-1).cursor(metric) : null);
    }

    @Override @FreshExportRead
    public Binding prepareExport(UUID id,ReportDetail detail,String metric) {
        var owner=access.currentSession();
        access.requirePermission(owner,Permission.REPORT_VIEW);
        access.requirePermission(owner,Permission.REPORT_EXPORT);
        if (detail==null || detail==ReportDetail.TICKET_DETAILS || (detail==ReportDetail.TOTALS)!=(metric==null)) throw ReportFilter.invalid();
        var summary=saved(owner,id,detail==ReportDetail.ORDER_DETAILS,true).summary;
        var grant=access.authorizeExport(owner,Set.of(summary.filter().group()),detail);
        if (detail==ReportDetail.ORDER_DETAILS) visibleOrders(owner,summary,metric,true);
        access.recheckExport(grant);
        return new Binding(id,Dataset.OFFICIAL,grant,metric);
    }

    private Summary checked(Binding binding,boolean download) {
        return checked(binding,download,false);
    }

    private Summary checked(Binding binding,boolean download,boolean held) {
        if (binding==null || binding.grant()==null || binding.dataset()!=Dataset.OFFICIAL) throw new ForbiddenException();
        var grant=binding.grant();
        if (grant.detail()==ReportDetail.TICKET_DETAILS) throw new ForbiddenException(); // dedicated saved ticket reader
        if (download) {
            if (!grant.owner().equals(access.currentSession())) throw new ForbiddenException();
            access.requireDownload(grant);
        } else access.recheckExport(grant);
        var detailed=grant.detail()==ReportDetail.ORDER_DETAILS;
        if (detailed!=(binding.metric()!=null)) throw new ForbiddenException();
        var summary=saved(grant.owner(),binding.snapshotId(),detailed,true,held ? grant : null).summary;
        if (!grant.groups().equals(Set.of(summary.filter().group()))) throw new ForbiddenException();
        return summary;
    }

    @Override @FreshExportRead
    public Summary exportSummary(Binding binding) {
        var summary=checked(binding,false);
        if (binding.grant().detail()==ReportDetail.ORDER_DETAILS)
            visibleOrders(binding.grant().owner(),summary,binding.metric(),true);
        return summary;
    }
    @Override @FreshExportRead
    public Page exportOrders(Binding binding,UUID cursor,int size) {
        var summary=checked(binding,false);
        if (binding.grant().detail()!=ReportDetail.ORDER_DETAILS) throw new ForbiddenException();
        return page(binding.grant().owner(),summary,binding.metric(),cursor,size,true);
    }
    @Override @FreshExportRead
    public void requireReady(Binding binding) { checkArtifact(binding,false); }

    @Override @FreshExportRead
    public void requireDownload(Binding binding) { checkArtifact(binding,true); }

    @FreshExportRead
    void requireFinal(Binding binding,HeldReportAuthorization.Gate gate) {
        boolean download=gate==HeldReportAuthorization.Gate.DOWNLOAD;
        var summary=checked(binding,download,true);
        if (binding.grant().detail()==ReportDetail.ORDER_DETAILS)
            visibleOrders(binding.grant().owner(),summary,binding.metric(),true);
        if (download) {
            if (!binding.grant().owner().equals(access.currentSession())) throw new ForbiddenException();
            access.requireDownload(binding.grant());
        } else access.recheckExport(binding.grant());
    }

    private void checkArtifact(Binding binding,boolean download) {
        var summary=checked(binding,download);
        if (binding.grant().detail()==ReportDetail.ORDER_DETAILS)
            visibleOrders(binding.grant().owner(),summary,binding.metric(),true);
        access.recheckExport(binding.grant());
    }
    /** The export worker can itself be in an older repeatable-read transaction. */
    @java.lang.annotation.Retention(java.lang.annotation.RetentionPolicy.RUNTIME)
    @java.lang.annotation.Target(java.lang.annotation.ElementType.METHOD)
    @Transactional(readOnly=true,propagation=Propagation.REQUIRES_NEW,isolation=Isolation.REPEATABLE_READ)
    private @interface FreshExportRead {}
    private record Payload(Summary result,Set<UUID> aggregateQueues,List<ReportSources.PartitionCut> metricCuts,
            Map<UUID,SnapshotOrderEvidence.Pin> orderHistory, UUID incidentCut, Receipt incidentReceipt, ReadReceipt readReceipt, String ownerSession,Map<String,LearningCohortSelector.Receipt> learning) {}
    private String encode(Payload payload) {
        try { return json.writeValueAsString(payload); } catch (JsonProcessingException e) { throw new IllegalStateException("Invalid report encoding",e); }
    }
    private <T> T privateProof(String raw,Class<T> type) {
        if (raw==null) return null;
        try { return json.readValue(raw,type); }
        catch (JsonProcessingException invalid) { return null; }
    }
    private Summary decode(String s) {
        try { return json.readValue(s,Summary.class); } catch (JsonProcessingException e) { throw new ReportSnapshotExpiredException(); }
    }
}
