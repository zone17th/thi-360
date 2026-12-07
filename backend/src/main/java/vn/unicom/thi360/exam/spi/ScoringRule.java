package vn.unicom.thi360.exam.spi;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Một quy tắc chấm của biểu điểm bài thi, áp cho từng câu (hoặc từng câu con của câu chùm) tại vị trí/nhóm.
 *
 * @param mode        cách chấm
 * @param points      điểm tối đa của câu (WHOLE_ITEM, MULTI_ANSWER, MANUAL; PER_UNIT khi chia đều cho số ý)
 * @param unitPoints  điểm mỗi ý (PER_UNIT); có giá trị thì thắng {@code points}
 * @param levels      bảng mức theo số ý đúng (COUNT_TABLE), phần tử {@code k} là điểm khi đúng {@code k} ý
 * @param multiAnswer các mức một phần của câu nhiều đáp án (MULTI_ANSWER)
 * @param wrongPoints điểm khi sai (WHOLE_ITEM, MULTI_ANSWER khi không có mức riêng); {@code null} là chưa khai báo
 * @param blankPoints điểm khi bỏ trống; {@code null} là chưa khai báo
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScoringRule(
        ScoringMode mode,
        BigDecimal points,
        BigDecimal unitPoints,
        List<BigDecimal> levels,
        MultiAnswerLevels multiAnswer,
        BigDecimal wrongPoints,
        BigDecimal blankPoints) {

    public ScoringRule {
        levels = levels == null ? null : Collections.unmodifiableList(new ArrayList<>(levels));
    }

    /** Mức một phần của câu nhiều đáp án; {@code null} ở một mức là "Chưa đủ quy tắc" cho mức đó. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Schema(name = "ScoringMultiAnswerLevels")
    public record MultiAnswerLevels(BigDecimal oneCorrect, BigDecimal missing, BigDecimal mixed) {
    }

    public static ScoringRule whole(BigDecimal points) {
        return new ScoringRule(ScoringMode.WHOLE_ITEM, points, null, null, null, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    public static ScoringRule perUnit(BigDecimal points, BigDecimal unitPoints) {
        return new ScoringRule(ScoringMode.PER_UNIT, points, unitPoints, null, null, null, BigDecimal.ZERO);
    }

    public static ScoringRule countTable(List<BigDecimal> levels) {
        return new ScoringRule(ScoringMode.COUNT_TABLE, null, null, levels, null, null, BigDecimal.ZERO);
    }

    public static ScoringRule multiAnswer(BigDecimal points, MultiAnswerLevels levels) {
        return new ScoringRule(ScoringMode.MULTI_ANSWER, points, null, null, levels, null, BigDecimal.ZERO);
    }

    public static ScoringRule manual(BigDecimal points) {
        return new ScoringRule(ScoringMode.MANUAL, points, null, null, null, null, null);
    }

    /** Điểm theo phiên bản câu được giao; {@code fallback} là điểm mỗi câu khi phiên bản câu không mang điểm. */
    public static ScoringRule questionPoints(BigDecimal fallback) {
        return new ScoringRule(ScoringMode.QUESTION_POINTS, fallback, null, null, null, null, null);
    }

    /**
     * Điểm tối đa của một câu theo quy tắc. {@code units} là số ý/vị trí của câu (null khi chưa biết); trả
     * {@code null} khi chưa tính được (thiếu giá trị hoặc thiếu số ý).
     */
    public BigDecimal maxPerQuestion(Integer units) {
        if (mode == null) return null;
        return switch (mode) {
            case WHOLE_ITEM, MULTI_ANSWER, MANUAL -> points;
            case PER_UNIT -> unitPoints != null
                    ? (units == null ? null : unitPoints.multiply(BigDecimal.valueOf(units)))
                    : points;
            case COUNT_TABLE -> levels == null || levels.isEmpty() ? null : max(levels);
            case QUESTION_POINTS -> points;
        };
    }

    /**
     * Các giá trị còn thiếu để quy tắc chấm được ("Chưa đủ quy tắc"): danh sách mã trường, rỗng khi đủ.
     */
    @JsonIgnore
    public List<String> missingValues() {
        List<String> missing = new ArrayList<>();
        if (mode == null) {
            missing.add("mode");
            return missing;
        }
        switch (mode) {
            case WHOLE_ITEM -> {
                if (points == null) missing.add("points");
                if (wrongPoints == null) missing.add("wrongPoints");
                if (blankPoints == null) missing.add("blankPoints");
            }
            case PER_UNIT -> {
                if (points == null && unitPoints == null) missing.add("unitPoints");
            }
            case COUNT_TABLE -> {
                if (levels == null || levels.isEmpty() || levels.contains(null)) missing.add("levels");
            }
            case MULTI_ANSWER -> {
                if (points == null) missing.add("points");
                if (multiAnswer == null || multiAnswer.oneCorrect() == null) missing.add("multiAnswer.oneCorrect");
                if (multiAnswer == null || multiAnswer.missing() == null) missing.add("multiAnswer.missing");
                if (multiAnswer == null || multiAnswer.mixed() == null) missing.add("multiAnswer.mixed");
            }
            case MANUAL -> {
                if (points == null) missing.add("points");
            }
            case QUESTION_POINTS -> {
                // Điểm lấy theo phiên bản câu; không thiếu giá trị nào nhưng dòng cần được xác nhận.
            }
        }
        return missing;
    }

    private static BigDecimal max(List<BigDecimal> values) {
        BigDecimal best = null;
        for (BigDecimal value : values) {
            if (value != null && (best == null || value.compareTo(best) > 0)) best = value;
        }
        return best;
    }
}
