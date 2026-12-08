package vn.unicom.thi360.exam.domain.scoring;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import vn.unicom.thi360.exam.domain.ChildCondition;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.QuestionBlock;
import vn.unicom.thi360.exam.spi.ScoringMode;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * Áp biểu điểm lên cấu trúc: quy tắc hiệu lực của từng vị trí (nhóm → môn → phần → bài), điểm tối đa tính được và
 * các vấn đề cần sửa trước khi công bố điểm (UNI-3061). Thuần, không I/O.
 */
public final class ScoringEvaluation {

    /** Cấp đã cấp quy tắc cho vị trí. */
    public enum Level { ROW, SECTION, PART, EXAM }

    /** Vấn đề của một dòng hoặc của cả biểu điểm; {@code blocking} chặn công bố điểm. */
    public record Issue(String code, String blockId, String field, boolean blocking, List<String> args) {
        public Issue {
            args = args == null ? List.of() : List.copyOf(args);
        }
    }

    /**
     * Một vị trí đã đánh giá.
     *
     * @param rule           quy tắc hiệu lực; null khi thiếu ở cả bốn cấp
     * @param level          cấp cấp quy tắc
     * @param maxPerQuestion điểm tối đa mỗi câu được chấm; null khi chưa tính được
     * @param rowMax         điểm tối đa của cả nhóm; null khi chưa tính được hoặc nhóm bị bỏ khỏi bài
     * @param perStructureQuestion điểm mỗi câu theo cách đếm của cấu trúc (điền khuyết: mỗi ô)
     */
    public record Evaluated(ScoringPositions.Position position, ExamScoringSheet.Row row, ScoringRule rule,
            Level level, BigDecimal maxPerQuestion, BigDecimal rowMax, BigDecimal perStructureQuestion,
            ScoringBasis basis, List<Issue> issues) {
        public boolean blocking() {
            return issues.stream().anyMatch(Issue::blocking);
        }
    }

    public record Result(List<Evaluated> positions, List<Issue> sheetIssues) {
        public boolean blocking() {
            return sheetIssues.stream().anyMatch(Issue::blocking) || positions.stream().anyMatch(Evaluated::blocking);
        }

        public List<Issue> allIssues() {
            List<Issue> all = new ArrayList<>(sheetIssues);
            positions.forEach(position -> all.addAll(position.issues()));
            return all;
        }

        /** Quy tắc hiệu lực theo mã nhóm, chỉ những vị trí có quy tắc. */
        public Map<String, ScoringRule> rulesByBlock() {
            Map<String, ScoringRule> rules = new LinkedHashMap<>();
            for (Evaluated position : positions) {
                if (position.rule() != null) rules.put(position.position().blockId(), position.rule());
            }
            return rules;
        }

        /** Điểm mỗi câu (theo cách đếm của cấu trúc) theo mã nhóm; null khi chưa tính được. */
        public Map<String, BigDecimal> pointsByBlock() {
            Map<String, BigDecimal> points = new LinkedHashMap<>();
            for (Evaluated position : positions) {
                points.put(position.position().blockId(), position.perStructureQuestion());
            }
            return points;
        }
    }

    /**
     * Khoảng hở lớn hơn mức này giữa hai band liền nhau được cảnh báo. Điểm cuối không làm tròn nên không còn "chữ số
     * lẻ hiển thị" để suy ra mức liền kề; band viết tới 0,01 ([0; 4,99] rồi [5; 10]) được coi là liền nhau.
     */
    static final BigDecimal BAND_GAP_STEP = new BigDecimal("0.01");

    private ScoringEvaluation() {
    }

    public static Result evaluate(ExamStructureDocument doc, ExamScoringSheet sheet) {
        ExamScoringSheet effective = sheet == null ? ExamScoringSheet.empty() : sheet;
        List<Evaluated> evaluated = new ArrayList<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            evaluated.add(evaluate(position, effective));
        }
        return new Result(evaluated, settingsIssues(effective.settings()));
    }

    static Evaluated evaluate(ScoringPositions.Position position, ExamScoringSheet sheet) {
        ExamScoringSheet.Row row = sheet.row(position.blockId()).orElse(null);
        ScoringRule rule = null;
        Level level = null;
        if (row != null && row.rule() != null) {
            rule = applyGroupTotal(row, position);
            level = Level.ROW;
        } else if (position.sectionId() != null && sheet.scopeRule(position.partId(), position.sectionId()).isPresent()) {
            rule = sheet.scopeRule(position.partId(), position.sectionId()).get();
            level = Level.SECTION;
        } else if (sheet.scopeRule(position.partId(), null).isPresent()) {
            rule = sheet.scopeRule(position.partId(), null).get();
            level = Level.PART;
        } else if (sheet.examRule() != null) {
            rule = sheet.examRule();
            level = Level.EXAM;
        }
        if (rule != null && level != Level.ROW) rule = adapt(rule, position);
        ScoringBasis basis = row != null && row.basis() != null ? row.basis()
                : rule != null && rule.mode() == ScoringMode.QUESTION_POINTS ? ScoringBasis.NEEDS_CONFIRMATION
                : ScoringBasis.PRACTICE;
        BigDecimal perQuestion = rule == null ? null : rule.maxPerQuestion(position.unitsPerQuestion());
        BigDecimal rowMax = position.omitted() ? null : rowMax(position, rule, perQuestion);
        BigDecimal perStructure = perStructureQuestion(position, rule, perQuestion);
        List<Issue> issues = position.omitted() ? List.of() : issues(position, row, rule, basis, level);
        return new Evaluated(position, row, rule, level, perQuestion, rowMax, perStructure, basis, issues);
    }

    /**
     * Điểm tối đa của nhóm. Câu chùm có quy tắc riêng theo dạng câu con cộng theo từng điều kiện câu con (khi các
     * điều kiện phủ đủ một chùm); còn lại là điểm mỗi câu nhân số câu được chấm.
     */
    private static BigDecimal rowMax(ScoringPositions.Position position, ScoringRule rule, BigDecimal perQuestion) {
        QuestionBlock block = position.block();
        if (rule != null && rule.children() != null && block.setCount() != null && block.setSize() != null) {
            BigDecimal perSet = BigDecimal.ZERO;
            int covered = 0;
            for (ChildCondition condition : block.childConditions()) {
                if (condition.from() == null || condition.to() == null) return null;
                int count = condition.to() - condition.from() + 1;
                BigDecimal max = rule.forChild(condition.answerType())
                        .maxPerQuestion(ScoringPositions.childUnits(block, condition));
                if (max == null) return null;
                perSet = perSet.add(max.multiply(BigDecimal.valueOf(count)));
                covered += count;
            }
            if (covered == block.setSize()) return perSet.multiply(BigDecimal.valueOf(block.setCount()));
        }
        return perQuestion == null || position.scoredCount() == null ? null
                : perQuestion.multiply(BigDecimal.valueOf(position.scoredCount()));
    }

    /** Nhóm cố định tổng: điểm mỗi câu = tổng nhóm / số câu được chấm (không lấy điểm từ nhóm khác bù). */
    static ScoringRule applyGroupTotal(ExamScoringSheet.Row row, ScoringPositions.Position position) {
        ScoringRule rule = row.rule();
        if (row.groupTotal() == null || position.scoredCount() == null || position.scoredCount() <= 0) return rule;
        if (rule.mode() != ScoringMode.WHOLE_ITEM && rule.mode() != ScoringMode.MULTI_ANSWER
                && rule.mode() != ScoringMode.MANUAL && rule.mode() != ScoringMode.PER_UNIT) {
            return rule;
        }
        BigDecimal each = splitTotal(row.groupTotal(), position.scoredCount());
        if (rule.mode() == ScoringMode.PER_UNIT) {
            return new ScoringRule(rule.mode(), each, null, rule.levels(), rule.multiAnswer(), rule.wrongPoints(),
                    rule.blankPoints(), rule.children());
        }
        return new ScoringRule(rule.mode(), each, rule.unitPoints(), rule.levels(), rule.multiAnswer(),
                rule.wrongPoints(), rule.blankPoints(), rule.children());
    }

    /** Chia tổng nhóm cho số câu; giữ tối đa 6 chữ số lẻ (đủ cho 0,125 và các mức chia thường gặp). */
    public static BigDecimal splitTotal(BigDecimal total, int count) {
        return total.divide(BigDecimal.valueOf(count), 6, RoundingMode.HALF_UP).stripTrailingZeros();
    }

    static boolean splitExact(BigDecimal total, int count) {
        try {
            total.divide(BigDecimal.valueOf(count));
            return true;
        } catch (ArithmeticException inexact) {
            return false;
        }
    }

    private static BigDecimal perStructureQuestion(ScoringPositions.Position position, ScoringRule rule,
            BigDecimal perQuestion) {
        if (rule == null) return null;
        if (position.block().questionType() == QuestionType.CLOZE) {
            if (rule.mode() == ScoringMode.PER_UNIT && rule.unitPoints() != null) return rule.unitPoints();
            Integer units = position.unitsPerQuestion();
            return perQuestion == null || units == null || units <= 0 ? null
                    : perQuestion.divide(BigDecimal.valueOf(units), 6, RoundingMode.HALF_UP).stripTrailingZeros();
        }
        return perQuestion;
    }

    /**
     * Quy tắc chung (bài/phần/môn) áp cho một dạng câu cụ thể: tự luận luôn chấm tay với cùng điểm tối đa; nhiều
     * đáp án ở dạng khác chấm đúng trọn câu.
     */
    static ScoringRule adapt(ScoringRule rule, ScoringPositions.Position position) {
        QuestionType type = position.scoredType();
        if (rule.mode() == ScoringMode.QUESTION_POINTS) return rule;
        if (type == QuestionType.ESSAY && rule.mode() != ScoringMode.MANUAL) {
            return ScoringRule.manual(rule.maxPerQuestion(1));
        }
        if (type != QuestionType.ESSAY && rule.mode() == ScoringMode.MANUAL) {
            return ScoringRule.whole(rule.points());
        }
        return rule;
    }

    private static List<Issue> issues(ScoringPositions.Position position, ExamScoringSheet.Row row, ScoringRule rule,
            ScoringBasis basis, Level level) {
        List<Issue> issues = new ArrayList<>();
        String blockId = position.blockId();
        if (rule == null) {
            issues.add(new Issue("SCORING_RULE_MISSING", blockId, null, true, List.of()));
            return issues;
        }
        if (row != null && row.isNeedsReview()) {
            issues.add(new Issue("SCORING_NEEDS_REVIEW", blockId, null, true, List.of()));
        }
        if (rule.mode() == ScoringMode.QUESTION_POINTS || basis == ScoringBasis.NEEDS_CONFIRMATION) {
            issues.add(new Issue("SCORING_NEEDS_CONFIRMATION", blockId, null, false, List.of()));
        } else if (basis == ScoringBasis.INCOMPLETE) {
            issues.add(new Issue("SCORING_BASIS_INCOMPLETE", blockId, null, true, List.of()));
        }
        for (String field : rule.missingValues()) {
            issues.add(new Issue("SCORING_RULE_INCOMPLETE", blockId, field, true, List.of(field)));
        }
        shapeIssues(issues, blockId, "", rule, position.scoredType(), position.unitsPerQuestion(), level);
        if (rule.children() != null) {
            // Quy tắc riêng của một dạng câu con: kiểm như một dòng của dạng đó, với số ý khai báo ở điều kiện câu con.
            for (ChildCondition condition : position.block().childConditions()) {
                ScoringRule child = rule.children().get(condition.answerType());
                if (child == null) continue;
                shapeIssues(issues, blockId, "children." + condition.answerType().name() + ".", child,
                        condition.answerType(), ScoringPositions.childUnits(position.block(), condition), Level.ROW);
            }
        }
        if (row != null && row.groupTotal() != null && position.scoredCount() != null && position.scoredCount() > 0
                && !splitExact(row.groupTotal(), position.scoredCount())) {
            issues.add(new Issue("SCORING_TOTAL_SPLIT_INEXACT", blockId, "groupTotal", false,
                    List.of(row.groupTotal().toPlainString(), String.valueOf(position.scoredCount()))));
        }
        return issues;
    }

    private static void shapeIssues(List<Issue> issues, String blockId, String prefix, ScoringRule rule,
            QuestionType type, Integer units, Level level) {
        String mismatch = level == Level.ROW ? modeMismatch(rule.mode(), type) : null;
        if (mismatch != null) {
            issues.add(new Issue(mismatch, blockId, prefix + "mode", true, List.of(rule.mode().name())));
        }
        if (rule.mode() == ScoringMode.COUNT_TABLE && rule.levels() != null && units != null
                && (level == Level.ROW || units > 1) && rule.levels().size() != units + 1) {
            issues.add(new Issue("SCORING_LEVELS_SIZE", blockId, prefix + "levels", true,
                    List.of(String.valueOf(units + 1), String.valueOf(rule.levels().size()))));
        }
        if (rule.mode() == ScoringMode.COUNT_TABLE && rule.levels() != null && !nonDecreasing(rule.levels())) {
            issues.add(new Issue("SCORING_LEVELS_ORDER", blockId, prefix + "levels", true, List.of()));
        }
        if (rule.mode() == ScoringMode.PER_UNIT && rule.unitPoints() != null && units == null) {
            issues.add(new Issue("SCORING_UNITS_UNKNOWN", blockId, prefix + "unitPoints", false, List.of()));
        }
        BigDecimal max = rule.maxPerQuestion(units);
        if (rule.mode() != ScoringMode.QUESTION_POINTS && max != null && max.signum() <= 0) {
            issues.add(new Issue("SCORING_MAX_NOT_POSITIVE", blockId, prefix + "points", true, List.of()));
        }
    }

    /** Cách chấm phải hợp với dạng câu: tự luận chấm tay, nhiều đáp án mới có mức một phần, bảng mức cần nhiều ý. */
    static String modeMismatch(ScoringMode mode, QuestionType scoredType) {
        if (mode == ScoringMode.QUESTION_POINTS) return null;
        boolean essay = scoredType == QuestionType.ESSAY;
        if (essay != (mode == ScoringMode.MANUAL)) return "SCORING_MODE_TYPE";
        if (mode == ScoringMode.MULTI_ANSWER && scoredType != QuestionType.MULTIPLE_CHOICE) return "SCORING_MODE_TYPE";
        if ((mode == ScoringMode.COUNT_TABLE || mode == ScoringMode.PER_UNIT) && scoredType != null
                && scoredType != QuestionType.TRUE_FALSE && scoredType != QuestionType.MATCHING
                && scoredType != QuestionType.CLOZE) {
            return "SCORING_MODE_TYPE";
        }
        return null;
    }

    static boolean nonDecreasing(List<BigDecimal> levels) {
        for (int i = 1; i < levels.size(); i++) {
            BigDecimal previous = levels.get(i - 1);
            BigDecimal current = levels.get(i);
            if (previous != null && current != null && current.compareTo(previous) < 0) return false;
        }
        return true;
    }

    static List<Issue> settingsIssues(ScoringSettings settings) {
        List<Issue> issues = new ArrayList<>();
        if (settings == null) return issues;
        List<ScoringSettings.Band> bands = settings.bands().stream()
                .sorted((a, b) -> compareNullable(a.from(), b.from())).toList();
        for (int i = 0; i < bands.size(); i++) {
            ScoringSettings.Band band = bands.get(i);
            String field = "settings.bands[" + i + "]";
            if (band.from() == null || band.to() == null || band.from().compareTo(band.to()) > 0
                    || band.label() == null || band.label().isBlank()) {
                issues.add(new Issue("SCORING_BAND_INVALID", null, field, true, List.of()));
                continue;
            }
            if (i == 0) continue;
            ScoringSettings.Band previous = bands.get(i - 1);
            if (previous.to() == null) continue;
            if (band.from().compareTo(previous.to()) <= 0) {
                issues.add(new Issue("SCORING_BAND_OVERLAP", null, field, true,
                        List.of(previous.label(), band.label())));
            } else if (band.from().subtract(previous.to()).compareTo(BAND_GAP_STEP) > 0) {
                issues.add(new Issue("SCORING_BAND_GAP", null, field, false,
                        List.of(previous.to().toPlainString(), band.from().toPlainString())));
            }
        }
        return issues;
    }

    private static int compareNullable(BigDecimal a, BigDecimal b) {
        if (Objects.equals(a, b)) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        return a.compareTo(b);
    }
}
