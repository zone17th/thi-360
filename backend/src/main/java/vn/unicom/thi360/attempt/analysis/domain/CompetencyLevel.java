package vn.unicom.thi360.attempt.analysis.domain;

import java.util.Optional;

public enum CompetencyLevel {
    EXCELLENT,
    GOOD,
    FAIR,
    AVERAGE,
    WEAK,
    VERY_WEAK;

    public static Optional<CompetencyLevel> of(int correct, int total) {
        throw new UnsupportedOperationException("CompetencyLevel.of is implemented by CR1-T1");
    }
}
