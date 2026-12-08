package vn.unicom.thi360.exam.domain.scoring;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;

/**
 * Biểu điểm của một bài thi (bản nháp) hoặc của một phiên bản đã công bố (UNI-3061). Đây là nơi duy nhất giữ điểm áp
 * cho bài; ngân hàng câu hỏi không còn điểm.
 *
 * <p>Mỗi vị trí (nhóm câu, theo {@code blockId}) lấy đúng một quy tắc theo thứ tự: dòng của nhóm → quy tắc của môn
 * ({@code partId} + {@code sectionId}) → quy tắc của phần ({@code partId}) → quy tắc chung của bài. Thiếu ở cả bốn
 * cấp là lỗi tại nhóm; không tự gán 0 hoặc 1 điểm.
 *
 * @param source     nguồn biểu điểm: mẫu, phiên bản cấu trúc, phạm vi, môn; {@code null} cho bài tự tạo
 * @param examRule   quy tắc chung của bài
 * @param scopeRules quy tắc theo phần/môn
 * @param rows       dòng điểm theo nhóm câu
 * @param settings   làm tròn điểm cuối và band
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ExamScoringSheet(Source source, ScoringRule examRule, List<ScopeRule> scopeRules, List<Row> rows,
        ScoringSettings settings) {

    public ExamScoringSheet {
        scopeRules = scopeRules == null ? List.of() : Collections.unmodifiableList(new ArrayList<>(scopeRules));
        rows = rows == null ? List.of() : Collections.unmodifiableList(new ArrayList<>(rows));
        settings = settings == null ? ScoringSettings.defaults() : settings;
    }

    public static ExamScoringSheet empty() {
        return new ExamScoringSheet(null, null, List.of(), List.of(), ScoringSettings.defaults());
    }

    /**
     * @param templateCode  mẫu đã nạp biểu điểm
     * @param kindCode      kỳ thi
     * @param scope         FULL, PART hoặc SUBJECT
     * @param partCode      mã phần của bài theo phần
     * @param subjectCode   môn
     * @param structureYear năm của phiên bản cấu trúc (phân biệt mẫu 2025/2026)
     * @param migrated      biểu điểm chuyển từ điểm cũ trong ngân hàng/cấu trúc
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Source(String templateCode, String kindCode, String scope, String partCode, String subjectCode,
            Integer structureYear, Boolean migrated) {
    }

    /** Quy tắc của một phần ({@code sectionId} null) hoặc của một môn trong phần. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ScopeRule(String partId, String sectionId, ScoringRule rule) {
    }

    /**
     * Dòng điểm của một nhóm câu.
     *
     * @param blockId     mã nhóm trong cấu trúc; giữ khi đổi thứ tự nhóm
     * @param rule        quy tắc riêng của nhóm; {@code null} thì lấy theo môn/phần/bài
     * @param groupTotal  tổng điểm nhóm cố định; có giá trị thì điểm mỗi câu = tổng / số câu
     * @param basis       nhãn nguồn: Theo tài liệu, Quy ước luyện tập, Chưa đủ quy tắc, Cần xác nhận biểu điểm
     * @param customized  dòng đã sửa khác mặc định ("Tùy chỉnh")
     * @param needsReview cấu trúc của nhóm đã đổi kể từ lần xác nhận ("Cần kiểm tra lại")
     * @param fingerprint cấu trúc nhóm lúc dòng được xác nhận
     * @param previous    cấu trúc trước thay đổi gần nhất (để hiện chênh lệch cũ/mới)
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Row(String blockId, ScoringRule rule, BigDecimal groupTotal, ScoringBasis basis, Boolean customized,
            Boolean needsReview, Fingerprint fingerprint, Fingerprint previous) {

        public boolean isCustomized() {
            return Boolean.TRUE.equals(customized);
        }

        public boolean isNeedsReview() {
            return Boolean.TRUE.equals(needsReview);
        }

        public Row withRule(ScoringRule newRule) {
            return new Row(blockId, newRule, groupTotal, basis, customized, needsReview, fingerprint, previous);
        }

        public Row withReview(Fingerprint current, Fingerprint before) {
            return new Row(blockId, rule, groupTotal, basis, customized, Boolean.TRUE, current, before);
        }

        public Row withFingerprint(Fingerprint current) {
            return new Row(blockId, rule, groupTotal, basis, customized, needsReview, current, previous);
        }
    }

    /** Những gì của nhóm ảnh hưởng tới điểm: dạng câu, dạng câu con, số câu, số ý mỗi câu, bỏ khỏi bài. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Fingerprint(String questionType, String childAnswerType, Integer questionCount,
            Integer unitsPerQuestion, Boolean omitted) {
    }

    public Optional<Row> row(String blockId) {
        return rows.stream().filter(row -> Objects.equals(row.blockId(), blockId)).findFirst();
    }

    public Optional<ScoringRule> scopeRule(String partId, String sectionId) {
        return scopeRules.stream()
                .filter(rule -> Objects.equals(rule.partId(), partId) && Objects.equals(rule.sectionId(), sectionId))
                .map(ScopeRule::rule).filter(Objects::nonNull).findFirst();
    }

    public ExamScoringSheet withRows(List<Row> newRows) {
        return new ExamScoringSheet(source, examRule, scopeRules, newRows, settings);
    }
}
