package vn.unicom.thi360.support.workflow.spi;

import java.time.*;
import java.util.Objects;

/**
 * Advisory only. Inputs are facts attested by the source owner; no payment, grant, or reversal is
 * executed.
 */
public final class RefundAssessment {
    public sealed interface Basis
            permits Unfulfilled, Excess, AfterDeletion, WithdrawnWithoutNotice, Exclusion {}

    public record Unfulfilled(
            Instant confirmedFailureAt,
            Instant rectifiedAt,
            Integer startedAttempts,
            Long verifiedPrincipalVnd)
            implements Basis {}

    public record Excess(Long verifiedExcessVnd) implements Basis {}

    public record AfterDeletion(Instant deletedAt, Instant paidAt, Long verifiedPrincipalVnd)
            implements Basis {}

    public record WithdrawnWithoutNotice(
            Instant changedAt, Instant requestAt, Long verifiedUnusedVnd) implements Basis {}

    public enum Exclusion implements Basis {
        ALREADY_STARTED,
        PERSONAL_REASON,
        RESULT_DISSATISFACTION,
        DISCOUNT_ONLY,
        GIFT_TRANSFER_OR_VIOLATION,
        DEVICE_OR_CONNECTION,
        ACCOUNT_DELETION_ALONE
    }

    public enum Outcome {
        REVIEW_PRINCIPAL,
        REVIEW_EXCESS,
        REVIEW_UNUSED,
        PROACTIVE_REVIEW,
        NOT_ELIGIBLE,
        NEED_EVIDENCE
    }

    public record Result(Outcome outcome, Long eligibleVnd) {}

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public static Result review(Basis basis, Instant asOf) {
        Objects.requireNonNull(asOf);
        return switch (basis) {
            case Unfulfilled u -> {
                if (u.confirmedFailureAt() == null
                        || u.startedAttempts() == null
                        || u.startedAttempts() < 0
                        || u.confirmedFailureAt().isAfter(asOf)
                        || u.rectifiedAt() != null
                                && u.rectifiedAt().isBefore(u.confirmedFailureAt()))
                    yield unknown();
                Instant end =
                        u.rectifiedAt() == null || u.rectifiedAt().isAfter(asOf)
                                ? asOf
                                : u.rectifiedAt();
                if (u.startedAttempts() > 0
                        || Duration.between(u.confirmedFailureAt(), end)
                                        .compareTo(Duration.ofHours(72))
                                <= 0) yield denied();
                yield amount(Outcome.REVIEW_PRINCIPAL, u.verifiedPrincipalVnd());
            }
            case Excess e -> amount(Outcome.REVIEW_EXCESS, e.verifiedExcessVnd());
            case AfterDeletion d -> {
                if (d.deletedAt() == null
                        || d.paidAt() == null
                        || d.paidAt().isAfter(asOf)
                        || d.deletedAt().isAfter(asOf)) yield unknown();
                yield d.paidAt().isAfter(d.deletedAt())
                        ? amount(Outcome.PROACTIVE_REVIEW, d.verifiedPrincipalVnd())
                        : denied();
            }
            case WithdrawnWithoutNotice w -> {
                if (w.changedAt() == null
                        || w.requestAt() == null
                        || w.requestAt().isAfter(asOf)
                        || w.requestAt().isBefore(w.changedAt())) yield unknown();
                var end =
                        w.changedAt()
                                .atZone(ZONE)
                                .toLocalDate()
                                .plusDays(8)
                                .atStartOfDay(ZONE)
                                .toInstant();
                yield w.requestAt().isBefore(end)
                        ? amount(Outcome.REVIEW_UNUSED, w.verifiedUnusedVnd())
                        : denied();
            }
            case Exclusion ignored -> denied();
        };
    }

    private static Result amount(Outcome eligible, Long amount) {
        if (amount == null || amount < 0) return unknown();
        return amount == 0 ? denied() : new Result(eligible, amount);
    }

    private static Result denied() {
        return new Result(Outcome.NOT_ELIGIBLE, 0L);
    }

    private static Result unknown() {
        return new Result(Outcome.NEED_EVIDENCE, null);
    }

    private RefundAssessment() {}
}
