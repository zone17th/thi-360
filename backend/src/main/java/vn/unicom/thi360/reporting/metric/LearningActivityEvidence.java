package vn.unicom.thi360.reporting.metric;

import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.unicom.thi360.attempt.metricfeed.spi.AttemptLifecycleEvidence;
import vn.unicom.thi360.commerce.metricfeed.spi.GrantUsageEvidence;
import vn.unicom.thi360.commerce.metricfeed.spi.GrantUsageEvidence.Origin;
import vn.unicom.thi360.reporting.metric.MetricEventConsumer.Dataset;

/** Trusted import of explicit authorized IDs, not a population enumerator. No buyer count is inferred from a grant. */
@Service
public class LearningActivityEvidence {
    public record Selection(Dataset dataset, Set<UUID> grantIds, Set<UUID> attemptIds, Instant from, Instant until) {
        public Selection {
            grantIds=Set.copyOf(grantIds); attemptIds=Set.copyOf(attemptIds);
            if (!from.isBefore(until)) throw new IllegalArgumentException("Invalid learning period");
        }
        boolean includes(Instant value) { return value!=null && !value.isBefore(from) && value.isBefore(until); }
    }
    /** Failures count distinct affected attempts per category. A missing terminal witness is not a valid zero. */
    public record Counts(Map<Origin,Long> grantsByOrigin,long allowedAttempts,long used,long opened,Optional<Long> completed,
                         long unwitnessedClosures,long generationFailures,long saveFailures,long gradingFailures,long faultClosures) {
        public Counts { grantsByOrigin=Map.copyOf(grantsByOrigin); }
    }
    public record Cut(Selection selection, Counts counts) {}
    private final GrantUsageEvidence commerce;
    private final AttemptLifecycleEvidence attempts;
    public LearningActivityEvidence(GrantUsageEvidence commerce, AttemptLifecycleEvidence attempts) {
        this.commerce=commerce; this.attempts=attempts;
    }
    @Transactional(readOnly=true, propagation=Propagation.REQUIRES_NEW,isolation=Isolation.REPEATABLE_READ)
    public Optional<Cut> pin(Selection s) {
        if (s.dataset()!=Dataset.OFFICIAL || (s.attemptIds().isEmpty() && s.grantIds().isEmpty())) return Optional.empty();
        var grants=new EnumMap<Origin,Long>(Origin.class);
        long allowed = 0;
        for (var id:s.grantIds()) {
            var g=commerce.grant(id);
            if (g.isEmpty() || !id.equals(g.get().grantId()) || g.get().originId()==null) return Optional.empty();
            if (s.includes(g.get().grantedAt())) {
                grants.merge(g.get().origin(),1L,Long::sum);
                allowed = Math.addExact(allowed, g.get().allowedAttempts());
            }
        }
        long used=0,opened=0,completed=0,unknown=0,generation=0,save=0,grade=0,fault=0;
        for (var id:s.attemptIds()) {
            var a=attempts.observed(id,s.from(),s.until()).orElse(null);
            if (a==null || !id.equals(a.attemptId()) || !s.grantIds().contains(a.grantId())) return Optional.empty();
            var u=commerce.usedByAttempt(id);
            if (u.isPresent()) {
                if (!id.equals(u.get().attemptId()) || !a.grantId().equals(u.get().grantId())) return Optional.empty();
                if (s.includes(u.get().usedAt())) used++;
            }
            if (s.includes(a.openedAt())) opened++;
            if (s.includes(a.finishedAt())) {
                if ("FAULT_CLOSED".equals(a.endReason())) fault++;
                if ("TIME_UP".equals(a.endReason()) || "SUBMITTED".equals(a.endReason())) {
                    if (a.openedAt()!=null && a.closeWitness()) completed++; else unknown++;
                }
            }
            if (a.generationFailure()) generation++;
            if (a.saveFailure()) save++;
            if (a.gradingFailure()) grade++;
        }
        return Optional.of(new Cut(s,new Counts(grants,allowed,used,opened,unknown==0?Optional.of(completed):Optional.empty(),
                unknown,generation,save,grade,fault)));
    }
    public Optional<Counts> read(Selection currentlyAuthorized,Cut saved) {
        return saved!=null && saved.selection().equals(currentlyAuthorized)?Optional.of(saved.counts()):Optional.empty();
    }
}
