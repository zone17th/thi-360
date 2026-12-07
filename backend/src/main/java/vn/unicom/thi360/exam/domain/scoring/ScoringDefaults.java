package vn.unicom.thi360.exam.domain.scoring;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import vn.unicom.thi360.exam.domain.BlockExpectedScoring;
import vn.unicom.thi360.exam.domain.ChildCondition;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.QuestionBlock;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * Biểu điểm mặc định nạp từ mẫu và biểu điểm chuyển đổi từ điểm cũ của cấu trúc (UNI-3061).
 *
 * <p>Giá trị lấy từ điểm mỗi câu và cách chấm Đúng/Sai đã khai báo trên từng nhóm của mẫu (các số liệu BA đã nạp vào
 * mẫu), kèm quy ước của kỳ thi: TSA đúng trọn câu (kể cả Đúng/Sai nhiều ý, kéo thả); câu nhiều đáp án H-SCA theo quy
 * ước D17 đã duyệt (một phương án đúng hoặc chọn thiếu được nửa điểm, chọn lẫn sai 0). Nhãn nguồn theo các bảng đối
 * chiếu của đặc tả: mục nào đặc tả ghi cần chuyên môn xác nhận thì mang "Chưa đủ quy tắc" và để trống giá trị chưa có.
 */
public final class ScoringDefaults {

    /** Quy tắc Đúng/Sai và nhiều đáp án mặc định của kỳ thi (hồ sơ kỳ thi). */
    public record KindDefaults(String trueFalseMethod, List<BigDecimal> trueFalseTable, String multipleChoiceRule) {
        public KindDefaults {
            trueFalseTable = trueFalseTable == null ? List.of() : List.copyOf(trueFalseTable);
        }

        public static KindDefaults none() {
            return new KindDefaults(null, List.of(), null);
        }

        /** Từ hồ sơ kỳ thi: {@code tf_scoring = {"method", "table"}} và {@code mc_rule}. */
        public static KindDefaults of(com.fasterxml.jackson.databind.JsonNode trueFalse, String multipleChoiceRule) {
            if (trueFalse == null || trueFalse.isNull() || trueFalse.isMissingNode()) {
                return new KindDefaults(null, List.of(), multipleChoiceRule);
            }
            List<BigDecimal> table = new ArrayList<>();
            for (com.fasterxml.jackson.databind.JsonNode value : trueFalse.path("table")) {
                if (value.isNumber()) table.add(value.decimalValue());
            }
            String method = trueFalse.hasNonNull("method") ? trueFalse.get("method").asText() : null;
            return new KindDefaults(method, table, multipleChoiceRule);
        }
    }

    private static final Set<String> PRACTICE_KINDS = Set.of("TSA", "HSCA", "VACT");
    private static final Set<String> SP2E_PRACTICE_TEMPLATES = Set.of("SP2E_ANH_2026", "SP2E_MATH_2026",
            "SP2E_LY_2026", "SP2E_HOA_2026", "SP2E_SINH_2026", "SP2E_SU_2026");
    private static final Set<String> SP2E_INCOMPLETE_TEMPLATES = Set.of("SP2E_VAN_2026");

    private ScoringDefaults() {
    }

    /** Biểu điểm mặc định của một mẫu, áp trên cấu trúc thực tế của bài (chỉ các nhóm có trong cấu trúc). */
    public static ExamScoringSheet fromTemplate(ExamScoringSheet.Source source, ExamStructureDocument doc,
            KindDefaults kind) {
        String kindCode = source == null ? null : source.kindCode();
        String templateCode = source == null ? null : source.templateCode();
        List<ExamScoringSheet.Row> rows = new ArrayList<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            ExamScoringSheet.Row row = defaultRow(position, kindCode, templateCode, kind);
            if (row != null) rows.add(row);
        }
        return new ExamScoringSheet(source, null, List.of(), rows, settingsFor(kindCode));
    }

    /** Dòng mặc định của một nhóm; null khi nhóm không có điểm khai báo (bài tự tạo). */
    public static ExamScoringSheet.Row defaultRow(ScoringPositions.Position position, String kindCode,
            String templateCode, KindDefaults kind) {
        QuestionBlock block = position.block();
        ScoringRule rule = ruleFor(block, kindCode, templateCode, kind == null ? KindDefaults.none() : kind);
        if (rule == null) return null;
        ScoringBasis basis = basisFor(block, rule, kindCode, templateCode);
        return new ExamScoringSheet.Row(block.id(), rule, null, basis, null, null, position.fingerprint(), null);
    }

    /**
     * Biểu điểm chuyển đổi của bài nháp đã có trước UNI-3061: nhóm có điểm mỗi câu cố định và tái tạo đủ quy tắc thì
     * dùng quy tắc đó; nhóm còn lại giữ cách chấm cũ (điểm của phiên bản câu được giao, dự phòng điểm mỗi câu của
     * nhóm) và mang nhãn "Cần xác nhận biểu điểm" tới khi người soạn xác nhận.
     */
    public static ExamScoringSheet migratedDraft(ExamScoringSheet.Source source, ExamStructureDocument doc,
            KindDefaults kind) {
        String kindCode = source == null ? null : source.kindCode();
        String templateCode = source == null ? null : source.templateCode();
        List<ExamScoringSheet.Row> rows = new ArrayList<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            ExamScoringSheet.Row row = defaultRow(position, kindCode, templateCode, kind);
            if (row == null || !row.rule().missingValues().isEmpty()) row = legacyRow(position);
            rows.add(row);
        }
        return new ExamScoringSheet(source, null, List.of(), rows, ScoringSettings.defaults());
    }

    /**
     * Biểu điểm chuyển đổi của một phiên bản đã công bố: mọi nhóm giữ đúng cách chấm cũ (điểm của phiên bản câu được
     * giao, dự phòng điểm mỗi câu của nhóm) để đề cũ cho cùng điểm với cùng bộ đáp án. Nhóm không có điểm mỗi câu
     * mang nhãn "Cần xác nhận biểu điểm".
     */
    public static ExamScoringSheet migratedVersion(ExamScoringSheet.Source source, ExamStructureDocument doc) {
        List<ExamScoringSheet.Row> rows = new ArrayList<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            BigDecimal points = position.block().requiredPointsPerQuestion();
            rows.add(new ExamScoringSheet.Row(position.blockId(), ScoringRule.questionPoints(points), null,
                    points == null ? ScoringBasis.NEEDS_CONFIRMATION : ScoringBasis.DOCUMENTED, null, null,
                    position.fingerprint(), null));
        }
        return new ExamScoringSheet(source, null, List.of(), rows, ScoringSettings.defaults());
    }

    private static ExamScoringSheet.Row legacyRow(ScoringPositions.Position position) {
        return new ExamScoringSheet.Row(position.blockId(),
                ScoringRule.questionPoints(position.block().requiredPointsPerQuestion()), null,
                ScoringBasis.NEEDS_CONFIRMATION, null, null, position.fingerprint(), null);
    }

    /** Làm tròn mặc định: H-SCA lấy lẻ đến 0,1 theo tài liệu; còn lại 2 chữ số như trước. */
    public static ScoringSettings settingsFor(String kindCode) {
        int scale = "HSCA".equals(kindCode) ? 1 : ScoringSettings.DEFAULT_SCALE;
        return new ScoringSettings(scale, "HALF_UP", List.of(), "RAW");
    }

    static ScoringRule ruleFor(QuestionBlock block, String kindCode, String templateCode, KindDefaults kind) {
        BigDecimal points = block.requiredPointsPerQuestion();
        QuestionType type = block.questionType() == QuestionType.QUESTION_SET
                ? block.childAnswerType() : block.questionType();
        if (points == null || points.signum() <= 0) return null;
        ScoringRule rule = ruleFor(type, points, block.expectedScoring(), kindCode, templateCode, kind);
        if (block.questionType() != QuestionType.QUESTION_SET || type != null) return rule;
        // Câu chùm nhiều dạng câu con (V-SAT Tiếng Anh câu 8–15): dạng câu con nào chấm khác quy tắc của chùm thì
        // giữ quy tắc của dạng đó (câu Đúng/Sai trong chùm vẫn theo bảng mức 0/1/2/3/6).
        Map<QuestionType, ScoringRule> children = new EnumMap<>(QuestionType.class);
        for (ChildCondition condition : block.childConditions()) {
            QuestionType childType = condition.answerType();
            if (childType == null || children.containsKey(childType)) continue;
            ScoringRule own = ruleFor(childType, points, block.expectedScoring(), kindCode, templateCode, kind);
            if (!own.equals(rule)) children.put(childType, own);
        }
        return rule.withChildren(children);
    }

    private static ScoringRule ruleFor(QuestionType type, BigDecimal points, BlockExpectedScoring expected,
            String kindCode, String templateCode, KindDefaults kind) {
        if (type == QuestionType.ESSAY) return ScoringRule.manual(points);
        if ("TSA".equals(kindCode) || type == null) return ScoringRule.whole(points);
        return switch (type) {
            case SINGLE_CHOICE, SHORT_ANSWER, QUESTION_SET -> ScoringRule.whole(points);
            case MULTIPLE_CHOICE -> multipleChoice(points, kindCode, templateCode, expected, kind);
            case TRUE_FALSE -> trueFalse(points, expected, kind);
            case MATCHING -> ScoringRule.perUnit(points, null);
            case CLOZE -> ScoringRule.perUnit(null, points);
            case ESSAY -> ScoringRule.manual(points);
        };
    }

    private static ScoringRule multipleChoice(BigDecimal points, String kindCode, String templateCode,
            BlockExpectedScoring expected, KindDefaults kind) {
        String rule = expected != null && expected.multipleChoiceRule() != null ? expected.multipleChoiceRule()
                : kind.multipleChoiceRule();
        if ("HSCA".equals(kindCode)) {
            BigDecimal half = points.divide(BigDecimal.valueOf(2), 6, RoundingMode.HALF_UP).stripTrailingZeros();
            return ScoringRule.multiAnswer(points, new ScoringRule.MultiAnswerLevels(half, half, BigDecimal.ZERO));
        }
        if ("SP2E_MATH_2026".equals(templateCode) || "PARTIAL".equals(rule)) {
            // Đặc tả: cách cho điểm một phần của nhóm nhiều đáp án cần được xác nhận; giữ điểm đủ tập đúng để vẫn
            // tính được tổng tham khảo, để trống các mức một phần.
            return ScoringRule.multiAnswer(points, new ScoringRule.MultiAnswerLevels(null, null, null));
        }
        return ScoringRule.whole(points);
    }

    private static ScoringRule trueFalse(BigDecimal points, BlockExpectedScoring expected, KindDefaults kind) {
        String method = expected != null && expected.trueFalseMethod() != null ? expected.trueFalseMethod()
                : expected != null && expected.trueFalseTable() != null && !expected.trueFalseTable().isEmpty()
                        ? "COUNT_TABLE" : kind.trueFalseMethod();
        if ("COUNT_TABLE".equals(method)) {
            List<BigDecimal> table = expected != null && expected.trueFalseTable() != null
                    && !expected.trueFalseTable().isEmpty() ? expected.trueFalseTable() : kind.trueFalseTable();
            if (!table.isEmpty()) {
                BigDecimal last = table.getLast();
                List<BigDecimal> levels = new ArrayList<>();
                levels.add(BigDecimal.ZERO);
                for (BigDecimal value : table) {
                    levels.add(last == null || last.signum() == 0 ? value
                            : value.multiply(points).divide(last, 6, RoundingMode.HALF_UP).stripTrailingZeros());
                }
                return ScoringRule.countTable(levels);
            }
        }
        return ScoringRule.perUnit(points, null);
    }

    static ScoringBasis basisFor(QuestionBlock block, ScoringRule rule, String kindCode, String templateCode) {
        if (!rule.missingValues().isEmpty()) return ScoringBasis.INCOMPLETE;
        if (templateCode != null && SP2E_INCOMPLETE_TEMPLATES.contains(templateCode)) return ScoringBasis.INCOMPLETE;
        if ("SP2E_ECON_LAW_2026".equals(templateCode) && block.questionType() == QuestionType.TRUE_FALSE) {
            // Đặc tả: "Suy ra 0,2/ý nếu chia đều; cần xác nhận cách chấm một phần trước khi sử dụng."
            return ScoringBasis.INCOMPLETE;
        }
        if (kindCode != null && PRACTICE_KINDS.contains(kindCode)) return ScoringBasis.PRACTICE;
        // BCA: tài liệu chưa nêu điểm sai/bỏ trống. TẠM THỜI (Lead chốt 2026-12-07) sai và bỏ trống 0 điểm như các kỳ
        // khác (ScoringRule.whole), dòng mang nhãn quy ước luyện tập; chờ BA xác nhận (câu hỏi 1 của UNI-3061).
        if ("BCA".equals(kindCode) && rule.mode() == vn.unicom.thi360.exam.spi.ScoringMode.WHOLE_ITEM) {
            return ScoringBasis.PRACTICE;
        }
        if (templateCode != null && SP2E_PRACTICE_TEMPLATES.contains(templateCode)) return ScoringBasis.PRACTICE;
        return ScoringBasis.DOCUMENTED;
    }
}
