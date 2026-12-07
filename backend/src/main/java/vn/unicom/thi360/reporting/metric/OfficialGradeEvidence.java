package vn.unicom.thi360.reporting.metric;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.attempt.metricfeed.spi.IssuedAttemptEvidence;
import vn.unicom.thi360.attempt.spi.OfficialGradeSource;
import vn.unicom.thi360.attempt.spi.OfficialGradeSource.*;

/** Exact authorized-attempt evidence. No global coverage, backfill or FR-15 threshold is implied. */
@Component
@Transactional(readOnly = true, propagation = Propagation.REQUIRES_NEW, isolation = Isolation.REPEATABLE_READ)
public class OfficialGradeEvidence {
    public record Segment(String part, String section, UUID subject) {}
    public record Scale(UUID exam, int examVersion, String form, String scope, String part, UUID subject,
                 Set<Segment> issuedSegments, String method, BigDecimal rawMax, BigDecimal scaleMax) {}
    record Question(int version, Optional<Outcome> outcome, Optional<Set<UUID>> issuedMapids) {}
    record Grade(UUID attemptId, UUID revisionId, long ordinal, Instant effectiveAt, BigDecimal raw,
                 BigDecimal display, Optional<Scale> reportedScale, Map<UUID,Question> questions) {}

    private final OfficialGradeSource source;

    private final IssuedAttemptEvidence issued;
    OfficialGradeEvidence(OfficialGradeSource source, IssuedAttemptEvidence issued) { this.source = source; this.issued = issued; }

    Optional<UUID> pin(UUID authorizedAttempt, Instant asOf) {
        return source.at(authorizedAttempt, asOf).map(r -> {
            if (!authorizedAttempt.equals(r.attemptId()) || r.effectiveAt().isAfter(asOf) || !matchesIssued(r))
                throw new IllegalStateException("Grade does not match retained issuance");
            return r.id();
        });
    }

    /** Only these authorized attempts have been looked up. Missing source decisions remain explicit. */
    public record Cut(Instant asOf, Map<UUID,Optional<UUID>> decisions) {
        public Cut { java.util.Objects.requireNonNull(asOf); decisions = Map.copyOf(decisions); }
    }

    public Cut pin(Set<UUID> authorizedAttempts, Instant asOf) {
        return new Cut(asOf, Set.copyOf(authorizedAttempts).stream().collect(
                Collectors.toMap(a -> a, a -> pin(a, asOf))));
    }

    public record Observations(long questions, long attempts, Instant firstDecisionAt, Instant lastDecisionAt,
                               Map<Outcome,Long> outcomes, long ungraded) {}
    /** No FR-15 rule version/threshold is present in the source. These are sample counts only. */
    public record ObservedGrades(Map<Scale,Map<BigDecimal,Long>> displayScores, Optional<Observations> sampled,
                           Map<UUID,Observations> byIssuedMapid, long unobservedItemMapids,
                           long observedWithoutMapids, long unobservedDecisions, long excludedDecisions) {}

    /** Describes a fixed exact set of observed grades, never a complete population, historical interval or competence comparison.
     * The grade captures fault status at issuance; later fault/eligibility decisions need independent evidence. A lost authorization or missing previously observed revision invalidates the whole read. */
    public Optional<ObservedGrades> summarizeObserved(Set<UUID> authorizedAttempts, Cut cut, MetricEventConsumer.Dataset dataset) {
        if (dataset != MetricEventConsumer.Dataset.OFFICIAL || authorizedAttempts.isEmpty()
                || !cut.decisions().keySet().equals(authorizedAttempts)) return Optional.empty();
        var scores = new HashMap<Scale,Map<BigDecimal,Long>>();
        var samples = new Samples();
        var groups = new HashMap<UUID,Samples>();
        long unobserved = 0, excluded = 0, unknownMapids = 0, emptyMapids = 0;
        for (var entry : cut.decisions().entrySet()) {
            if (entry.getValue().isEmpty()) { unobserved++; continue; }
            var observed = read(entry.getKey(),entry.getValue(),cut.asOf(),dataset);
            if (observed.isEmpty()) return Optional.empty();
            var grade = observed.get();
            if (grade.reportedScale().isEmpty() || grade.display() == null) { excluded++; continue; }
            scores.computeIfAbsent(grade.reportedScale().get(),k -> new HashMap<>())
                    .merge(grade.display().stripTrailingZeros(),1L,Long::sum);
            for (var question : grade.questions().values()) {
                samples.add(grade,question);
                if (question.issuedMapids().isEmpty()) { unknownMapids++; continue; }
                var ids = question.issuedMapids().get();
                if (ids.isEmpty()) emptyMapids++;
                for (var id : ids) groups.computeIfAbsent(id,k -> new Samples()).add(grade,question);
            }
        }
        return Optional.of(new ObservedGrades(scores.entrySet().stream().collect(Collectors.toUnmodifiableMap(
                Map.Entry::getKey,e -> Map.copyOf(e.getValue()))), samples.questions == 0 ? Optional.empty() : Optional.of(samples.freeze()),
                groups.entrySet().stream().collect(Collectors.toUnmodifiableMap(Map.Entry::getKey,e -> e.getValue().freeze())),
                unknownMapids,emptyMapids,unobserved,excluded));
    }

    private static final class Samples {
        final Set<UUID> attempts = new java.util.HashSet<>();
        final Map<Outcome,Long> outcomes = new java.util.EnumMap<>(Outcome.class);
        long questions, ungraded;
        Instant first, last;
        void add(Grade grade, Question question) {
            questions++;
            attempts.add(grade.attemptId());
            if (first == null || grade.effectiveAt().isBefore(first)) first = grade.effectiveAt();
            if (last == null || grade.effectiveAt().isAfter(last)) last = grade.effectiveAt();
            if (question.outcome().isEmpty()) ungraded++;
            else outcomes.merge(question.outcome().get(),1L,Long::sum);
        }
        Observations freeze() {
            return new Observations(questions,attempts.size(),first,last,Map.copyOf(outcomes),ungraded);
        }
    }

    /** Reopening uses the saved identity, not a new call to at(). Dataset is supplied by the trusted import. */
    Optional<Grade> read(UUID authorizedAttempt, Optional<UUID> pinnedRevision, Instant asOf,
                         MetricEventConsumer.Dataset dataset) {
        return pinnedRevision.flatMap(id -> source.revision(id).filter(r -> id.equals(r.id())
                        && authorizedAttempt.equals(r.attemptId()) && !r.effectiveAt().isAfter(asOf)))
                .filter(this::matchesIssued).map(r -> project(r, dataset));
    }

    private boolean matchesIssued(Revision r) {
        var parent = issued.issued(r.attemptId()).orElse(null);
        if (parent == null || !r.attemptId().equals(parent.attemptId()) || !r.grantId().equals(parent.grantId())
                || !r.examId().equals(parent.examId()) || r.examVersion()!=parent.examVersion()) return false;
        var items = parent.items().stream().collect(Collectors.toMap(IssuedAttemptEvidence.Item::attemptItemId,i -> i));
        for (var grade : r.items()) {
            var i = items.remove(grade.itemId());
            if (i == null || !grade.questionId().equals(i.questionId()) || grade.questionVersion()!=i.questionVersion()
                    || !i.placement().equals(Optional.of(new IssuedAttemptEvidence.Placement(
                            grade.partId(),grade.partCode(),grade.sectionId(),grade.blockId())))) return false;
            var knowledge = grade.knowledge() instanceof Knowledge.Observed k
                    ? Optional.of(Set.copyOf(k.mapids())) : Optional.empty();
            if (!knowledge.equals(i.issuedMapids())) return false;
        }
        // EXAM intentionally omits unscored containers and out-of-scope items from its decision.
        return true;
    }

    private static Grade project(Revision r, MetricEventConsumer.Dataset dataset) {
        var questions = new HashMap<UUID,Question>();
        for (Item i : r.items()) {
            Optional<Set<UUID>> ids = i.knowledge() instanceof Knowledge.Observed k
                    ? Optional.of(Set.copyOf(k.mapids())) : Optional.empty();
            var sample = new Question(i.questionVersion(), Optional.ofNullable(i.outcome()), ids);
            questions.merge(i.questionId(), sample, (a,b) -> {
                if (a.version() != b.version()) throw new IllegalStateException("Conflicting issued question versions");
                return new Question(a.version(), a.outcome().equals(b.outcome()) ? a.outcome() : Optional.empty(),
                        a.issuedMapids().equals(b.issuedMapids()) ? a.issuedMapids() : Optional.empty());
            });
        }
        Optional<Scale> scale = Optional.empty();
        if (dataset == MetricEventConsumer.Dataset.OFFICIAL && r.faultFlag() == null && !"FAULT_CLOSED".equals(r.endReason())
                && r.rawMax() != null && r.scaleMax() != null && r.scoringMethod() != null && !r.items().isEmpty()) {
            var segments = r.items().stream().map(i -> new Segment(i.partCode(), i.sectionId(), i.subjectId()))
                    .collect(Collectors.toUnmodifiableSet());
            scale = Optional.of(new Scale(r.examId(), r.examVersion(), r.examKind(), r.scope(), r.partCode(),
                    r.subjectId(), segments, r.scoringMethod(), r.rawMax().stripTrailingZeros(), r.scaleMax().stripTrailingZeros()));
        }
        return new Grade(r.attemptId(), r.id(), r.revision(), r.effectiveAt(), r.rawScore(), r.displayScore(), scale,
                Map.copyOf(questions));
    }
}
