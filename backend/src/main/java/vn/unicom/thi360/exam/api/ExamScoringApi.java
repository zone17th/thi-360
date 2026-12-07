package vn.unicom.thi360.exam.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;

/** Hợp đồng HTTP của bước "Thiết lập điểm" (UNI-3061). */
public final class ExamScoringApi {

    private ExamScoringApi() {
    }

    @Schema(name = "ExamScoringSource", description = "Nguồn biểu điểm: mẫu, phiên bản cấu trúc, phạm vi, môn")
    public record Source(String templateCode, String templateLabel, String kindCode, String scope, String partCode,
            String subjectCode, Integer structureYear, boolean migrated) {
    }

    @Schema(name = "ExamScoringScopeRule", description = "Quy tắc của một phần (sectionId null) hoặc một môn")
    public record ScopeRule(@NotNull String partId, String sectionId, @NotNull @Valid ScoringRule rule) {
    }

    @Schema(name = "ExamScoringIssue", description = "Vấn đề của biểu điểm; blocking chặn công bố điểm")
    public record Issue(String code, String blockId, String field, boolean blocking, List<String> args) {
    }

    @Schema(name = "ExamScoringFingerprint", description = "Những gì của nhóm ảnh hưởng tới điểm")
    public record Fingerprint(String questionType, String childAnswerType, Integer questionCount,
            Integer unitsPerQuestion, Boolean omitted) {
    }

    /**
     * Một dòng điểm (một nhóm câu) với vị trí trong cây cấu trúc, quy tắc riêng, quy tắc hiệu lực và trạng thái.
     */
    @Schema(name = "ExamScoringRow")
    public record Row(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String blockId,
            String blockName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String partId,
            String partName,
            Integer partOrder,
            String sectionId,
            String subjectCode,
            String optionId,
            String optionCode,
            String optionName,
            boolean pool,
            String questionType,
            String childAnswerType,
            Integer questionCount,
            Integer scoredCount,
            Integer unitsPerQuestion,
            boolean omitted,
            @Schema(description = "Quy tắc riêng của nhóm; null thì lấy theo môn/phần/bài") ScoringRule rule,
            BigDecimal groupTotal,
            @Schema(description = "Quy tắc đang áp cho nhóm") ScoringRule effectiveRule,
            @Schema(description = "ROW, SECTION, PART, EXAM; null khi thiếu quy tắc") String level,
            BigDecimal maxPerQuestion,
            BigDecimal rowMax,
            @Schema(description = "DOCUMENTED, PRACTICE, INCOMPLETE, NEEDS_CONFIRMATION") String basis,
            boolean customized,
            boolean needsReview,
            Fingerprint fingerprint,
            Fingerprint previous,
            BigDecimal defaultMaxPerQuestion,
            boolean hasDefault,
            List<Issue> issues) {
    }

    @Schema(name = "ExamScoringTotals", description = "Tổng điểm tối đa theo môn, phương án, phần và bài")
    public record Totals(Map<String, BigDecimal> sections, Map<String, BigDecimal> options,
            Map<String, BigDecimal> parts, BigDecimal exam, boolean examComplete) {
    }

    @Schema(name = "ExamScoringResponse")
    public record Response(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID examId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Revision của bài, dùng làm expectedRevision")
            long revision,
            Source source,
            ScoringRule examRule,
            List<ScopeRule> scopeRules,
            List<Row> rows,
            ScoringSettings settings,
            List<Issue> issues,
            Totals totals,
            boolean blocking,
            boolean templateDefaults) {
    }

    @Schema(name = "ExamScoringRowInput")
    public record RowInput(@NotNull String blockId, @Valid ScoringRule rule, BigDecimal groupTotal, String basis,
            Boolean needsReview) {
    }

    @Schema(name = "UpdateExamScoringRequest")
    public record UpdateRequest(
            @NotNull Long expectedRevision,
            @Valid ScoringRule examRule,
            @Valid @Size(max = 500) List<ScopeRule> scopeRules,
            @Valid @Size(max = 2000) List<RowInput> rows,
            ScoringSettings settings) {
    }

    @Schema(name = "RestoreExamScoringRequest", description = "Khôi phục mặc định cho cả bài, một phần, một môn hoặc một nhóm")
    public record RestoreRequest(
            @NotNull Long expectedRevision,
            @NotNull @Schema(description = "EXAM, PART, SECTION hoặc ROW") String scope,
            String targetId,
            @Schema(description = "false: chỉ xem trước phạm vi và giá trị sắp thay") boolean apply) {
    }

    @Schema(name = "ExamScoringRestoreChange", description = "Một dòng sẽ đổi khi khôi phục mặc định")
    public record RestoreChange(String blockId, String blockName, ScoringRule current, ScoringRule defaults,
            BigDecimal currentMax, BigDecimal defaultMax) {
    }

    @Schema(name = "ExamScoringRestoreResponse")
    public record RestoreResponse(List<RestoreChange> changes, boolean applied, Response scoring) {
    }

    /**
     * Một câu chấm thử: số ý đúng (Đúng/Sai, ghép, điền), hoặc đúng/sai/bỏ trống, hoặc phương án đã chọn của câu nhiều
     * đáp án.
     */
    @Schema(name = "ExamScoringTrialAnswer")
    public record TrialAnswer(@NotNull String blockId, Integer units, Integer correctUnits, Boolean blank,
            Integer correctSelected, Integer wrongSelected, Integer totalCorrect) {
    }

    @Schema(name = "ExamScoringTrialRequest", description = "Chấm thử theo biểu điểm đang soạn (chưa lưu) hoặc đã lưu")
    public record TrialRequest(@Valid UpdateRequest draft, @NotNull @Valid @Size(max = 500) List<TrialAnswer> answers) {
    }

    @Schema(name = "ExamScoringTrialLine")
    public record TrialLine(String blockId, BigDecimal earned, BigDecimal max, String outcome, String reason,
            String level, ScoringRule rule) {
    }

    @Schema(name = "ExamScoringTrialResponse")
    public record TrialResponse(List<TrialLine> lines, BigDecimal total, BigDecimal max, BigDecimal rounded,
            String band) {
    }
}
