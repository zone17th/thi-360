package vn.unicom.thi360.support.workflow;

import static org.assertj.core.api.Assertions.assertThat;

import static vn.unicom.thi360.support.workflow.spi.RefundAssessment.*;

import org.junit.jupiter.api.Test;

import java.time.Instant;

class RefundAssessmentTest {
    private final Instant fault = Instant.parse("2026-12-10T03:00:00Z");

    @Test
    void unfulfilledNeedsConfirmedOutageDurationAndUsageFacts() {
        var u = new Unfulfilled(fault, null, 0, 120000L);
        assertThat(review(u, fault.plusSeconds(72 * 3600)))
                .isEqualTo(new Result(Outcome.NOT_ELIGIBLE, 0L));
        assertThat(review(u, fault.plusSeconds(72 * 3600 + 60)))
                .isEqualTo(new Result(Outcome.REVIEW_PRINCIPAL, 120000L));
        assertThat(
                        review(
                                        new Unfulfilled(fault, null, 1, 120000L),
                                        fault.plusSeconds(73 * 3600))
                                .outcome())
                .isEqualTo(Outcome.NOT_ELIGIBLE);
        assertThat(
                        review(
                                        new Unfulfilled(fault, null, null, 120000L),
                                        fault.plusSeconds(73 * 3600))
                                .outcome())
                .isEqualTo(Outcome.NEED_EVIDENCE);
        assertThat(
                        review(
                                        new Unfulfilled(fault, fault.plusSeconds(12), 0, 120000L),
                                        fault.plusSeconds(73 * 3600))
                                .outcome())
                .isEqualTo(Outcome.NOT_ELIGIBLE);
    }

    @Test
    void separateReasonsDoNotOverwriteEachOthersAmounts() {
        assertThat(review(new Excess(45000L), fault))
                .isEqualTo(new Result(Outcome.REVIEW_EXCESS, 45000L));
        assertThat(review(new AfterDeletion(fault.minusSeconds(1), fault, 120000L), fault))
                .isEqualTo(new Result(Outcome.PROACTIVE_REVIEW, 120000L));
        assertThat(
                        review(new AfterDeletion(fault, fault.minusSeconds(1), 120000L), fault)
                                .outcome())
                .isEqualTo(Outcome.NOT_ELIGIBLE);
        var end = Instant.parse("2026-12-17T17:00:00Z");
        assertThat(review(new WithdrawnWithoutNotice(fault, end.minusNanos(1), 80000L), end))
                .isEqualTo(new Result(Outcome.REVIEW_UNUSED, 80000L));
        assertThat(review(new WithdrawnWithoutNotice(fault, end, 80000L), end).outcome())
                .isEqualTo(Outcome.NOT_ELIGIBLE);
        for (var reason : Exclusion.values())
            assertThat(review(reason, fault).outcome()).isEqualTo(Outcome.NOT_ELIGIBLE);
        assertThat(review(new Excess(null), fault).eligibleVnd()).isNull();
    }
}
