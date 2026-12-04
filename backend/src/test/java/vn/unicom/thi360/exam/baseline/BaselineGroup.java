package vn.unicom.thi360.exam.baseline;

import java.util.Locale;

public enum BaselineGroup {
    STRUCTURE, CHECK, PAPER, GRADING, SOLVER;

    String directory() {
        return name().toLowerCase(Locale.ROOT);
    }
}
