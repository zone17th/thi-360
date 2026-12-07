package vn.unicom.thi360.exam.domain.scoring;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.UnaryOperator;
import vn.unicom.thi360.exam.domain.ExamPart;
import vn.unicom.thi360.exam.domain.ExamPartOption;
import vn.unicom.thi360.exam.domain.ExamSection;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.QuestionBlock;

/**
 * Giữ biểu điểm khớp với cấu trúc (UNI-3061).
 *
 * <ul>
 *   <li>{@link #reconcile}: dòng của nhóm bị xóa được bỏ; nhóm đổi dạng câu, số câu hoặc số ý mang "Cần kiểm tra
 *       lại" kèm cấu trúc cũ để hiện chênh lệch; đổi thứ tự không đổi gì vì dòng gắn theo mã nhóm; các dòng tùy
 *       chỉnh hợp lệ khác giữ nguyên.</li>
 *   <li>{@link #mirror}: ghi điểm tối đa mỗi câu tính từ biểu điểm vào {@code requiredPointsPerQuestion} của cấu
 *       trúc. Trường này chỉ còn là bản đọc của biểu điểm (tổng điểm của kiểm tra cấu trúc, xem trước, bảng chiếu);
 *       không còn là điều kiện lọc câu trong ngân hàng.</li>
 * </ul>
 */
public final class ScoringSync {

    private ScoringSync() {
    }

    public static ExamScoringSheet reconcile(ExamScoringSheet sheet, ExamStructureDocument doc) {
        ExamScoringSheet current = sheet == null ? ExamScoringSheet.empty() : sheet;
        Map<String, ScoringPositions.Position> positions = new HashMap<>();
        Set<String> partIds = new HashSet<>();
        Set<String> sectionKeys = new HashSet<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            positions.put(position.blockId(), position);
            partIds.add(position.partId());
            if (position.sectionId() != null) sectionKeys.add(position.partId() + "/" + position.sectionId());
        }
        if (doc != null) doc.parts().stream().filter(Objects::nonNull).map(ExamPart::id).forEach(partIds::add);
        List<ExamScoringSheet.Row> rows = new ArrayList<>();
        for (ExamScoringSheet.Row row : current.rows()) {
            ScoringPositions.Position position = positions.get(row.blockId());
            if (position == null) continue;
            ExamScoringSheet.Fingerprint now = position.fingerprint();
            if (row.fingerprint() == null) {
                rows.add(row.withFingerprint(now));
            } else if (!row.fingerprint().equals(now)) {
                ExamScoringSheet.Fingerprint before = row.isNeedsReview() && row.previous() != null
                        ? row.previous() : row.fingerprint();
                rows.add(before.equals(now) ? clearReview(row, now) : row.withReview(now, before));
            } else {
                rows.add(row);
            }
        }
        List<ExamScoringSheet.ScopeRule> scopes = current.scopeRules().stream()
                .filter(scope -> partIds.contains(scope.partId()) && (scope.sectionId() == null
                        || sectionKeys.contains(scope.partId() + "/" + scope.sectionId())))
                .toList();
        return new ExamScoringSheet(current.source(), current.examRule(), scopes, rows, current.settings());
    }

    /** Cấu trúc trở lại đúng như lúc xác nhận: bỏ nhãn "Cần kiểm tra lại". */
    private static ExamScoringSheet.Row clearReview(ExamScoringSheet.Row row, ExamScoringSheet.Fingerprint now) {
        return new ExamScoringSheet.Row(row.blockId(), row.rule(), row.groupTotal(), row.basis(), row.customized(),
                null, now, null);
    }

    /** Cấu trúc với {@code requiredPointsPerQuestion} của mọi nhóm lấy từ biểu điểm (null khi chưa tính được). */
    public static ExamStructureDocument mirror(ExamStructureDocument doc, ExamScoringSheet sheet) {
        Map<String, BigDecimal> points = ScoringEvaluation.evaluate(doc, sheet).pointsByBlock();
        return mapBlocks(doc, block -> withPoints(block, points.get(block.id())));
    }

    /**
     * Nhóm mang điểm mỗi câu {@code value} ở dạng gọn như điểm người soạn gửi trước UNI-3061 (10, không phải 10.0 hay
     * 1E+1), để mã băm cấu trúc không đổi khi biểu điểm đọc lại số từ JSON.
     */
    public static QuestionBlock withPoints(QuestionBlock b, BigDecimal value) {
        BigDecimal points = value == null ? null : plain(value);
        if (Objects.equals(b.requiredPointsPerQuestion(), points)) return b;
        return new QuestionBlock(b.id(), b.name(), b.questionType(), b.questionCount(), b.setCount(), b.setSize(),
                b.knowledgeScope(), b.matrix(), b.childAnswerType(), b.templateGroupCode(), b.answerTypeLocked(),
                points, b.tagCodes(), b.expectedScoring(), b.shuffleUnits(), b.shuffleEditable(), b.slots(),
                b.childConditions(), b.itemShape(), b.answerFormats(), b.omitted(), b.topicQuotas(),
                b.positionRange(), b.questionPercent(), b.setCountRange(), b.setSizeRange(), b.positionRow(),
                b.topicLabel());
    }

    private static BigDecimal plain(BigDecimal value) {
        BigDecimal stripped = value.stripTrailingZeros();
        return stripped.scale() < 0 ? stripped.setScale(0) : stripped;
    }

    public static ExamStructureDocument mapBlocks(ExamStructureDocument doc, UnaryOperator<QuestionBlock> fn) {
        if (doc == null) return null;
        List<ExamPart> parts = new ArrayList<>();
        for (ExamPart part : doc.parts()) {
            if (part == null) {
                parts.add(null);
                continue;
            }
            List<ExamPartOption> options = new ArrayList<>();
            for (ExamPartOption o : part.options()) {
                options.add(o == null ? null : new ExamPartOption(o.id(), o.kind(), o.code(), o.name(),
                        o.chooseSubjects(), o.countsByPick(), sections(o.sections(), fn), blocks(o.blocks(), fn),
                        o.expertConfirmed()));
            }
            parts.add(new ExamPart(part.id(), part.order(), part.name(), part.durationMinutes(), part.questionCount(),
                    part.questionCountOnPaper(), part.questionCountRequired(), part.participation(),
                    part.maxPoints(), sections(part.sections(), fn), options, sections(part.subjectPool(), fn),
                    part.codeSource(), part.displaySegments()));
        }
        return new ExamStructureDocument(parts, doc.examQuotas());
    }

    private static List<ExamSection> sections(List<ExamSection> sections, UnaryOperator<QuestionBlock> fn) {
        List<ExamSection> out = new ArrayList<>();
        for (ExamSection s : sections) {
            out.add(s == null ? null : new ExamSection(s.id(), s.subjectCode(), s.questionCount(), s.knowledgeScope(),
                    s.answerQuotas(), s.matrix(), s.choiceGroup(), blocks(s.blocks(), fn), s.topicQuotas(),
                    s.audioRequirement(), s.mapidMode(), s.mapidRules(), s.mixBlocks(), s.layoutMode(),
                    s.topicMatrix()));
        }
        return out;
    }

    private static List<QuestionBlock> blocks(List<QuestionBlock> blocks, UnaryOperator<QuestionBlock> fn) {
        List<QuestionBlock> out = new ArrayList<>();
        for (QuestionBlock b : blocks) out.add(b == null ? null : fn.apply(b));
        return out;
    }

    /** Ánh xạ mã nhóm cũ → mới khi nhân bản bài (cùng thứ tự cây cấu trúc). */
    public static Map<String, String> blockIdMapping(ExamStructureDocument before, ExamStructureDocument after) {
        List<ScoringPositions.Position> a = ScoringPositions.of(before);
        List<ScoringPositions.Position> b = ScoringPositions.of(after);
        Map<String, String> mapping = new HashMap<>();
        for (int i = 0; i < Math.min(a.size(), b.size()); i++) mapping.put(a.get(i).blockId(), b.get(i).blockId());
        return mapping;
    }

    /** Biểu điểm của bản sao: đổi mã nhóm, mã phần và mã môn theo cấu trúc mới. */
    public static ExamScoringSheet remap(ExamScoringSheet sheet, ExamStructureDocument before,
            ExamStructureDocument after) {
        if (sheet == null) return null;
        Map<String, String> blocks = blockIdMapping(before, after);
        Map<String, String> ids = new HashMap<>(blocks);
        List<ExamPart> oldParts = before.parts();
        List<ExamPart> newParts = after.parts();
        for (int i = 0; i < Math.min(oldParts.size(), newParts.size()); i++) {
            ExamPart o = oldParts.get(i);
            ExamPart n = newParts.get(i);
            if (o == null || n == null) continue;
            ids.put(o.id(), n.id());
            mapSections(ids, o.sections(), n.sections());
            mapSections(ids, o.subjectPool(), n.subjectPool());
            for (int j = 0; j < Math.min(o.options().size(), n.options().size()); j++) {
                ExamPartOption oo = o.options().get(j);
                ExamPartOption no = n.options().get(j);
                if (oo != null && no != null) mapSections(ids, oo.sections(), no.sections());
            }
        }
        List<ExamScoringSheet.Row> rows = sheet.rows().stream()
                .filter(row -> blocks.containsKey(row.blockId()))
                .map(row -> new ExamScoringSheet.Row(blocks.get(row.blockId()), row.rule(), row.groupTotal(),
                        row.basis(), row.customized(), row.needsReview(), row.fingerprint(), row.previous()))
                .toList();
        List<ExamScoringSheet.ScopeRule> scopes = sheet.scopeRules().stream()
                .filter(scope -> ids.containsKey(scope.partId())
                        && (scope.sectionId() == null || ids.containsKey(scope.sectionId())))
                .map(scope -> new ExamScoringSheet.ScopeRule(ids.get(scope.partId()),
                        scope.sectionId() == null ? null : ids.get(scope.sectionId()), scope.rule()))
                .toList();
        return new ExamScoringSheet(sheet.source(), sheet.examRule(), scopes, rows, sheet.settings());
    }

    private static void mapSections(Map<String, String> ids, List<ExamSection> before, List<ExamSection> after) {
        for (int i = 0; i < Math.min(before.size(), after.size()); i++) {
            if (before.get(i) != null && after.get(i) != null) ids.put(before.get(i).id(), after.get(i).id());
        }
    }
}
