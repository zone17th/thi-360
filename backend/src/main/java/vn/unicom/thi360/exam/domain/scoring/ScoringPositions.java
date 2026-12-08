package vn.unicom.thi360.exam.domain.scoring;

import java.util.ArrayList;
import java.util.List;
import vn.unicom.thi360.exam.domain.BlockCounts;
import vn.unicom.thi360.exam.domain.ChildCondition;
import vn.unicom.thi360.exam.domain.ExamPart;
import vn.unicom.thi360.exam.domain.ExamPartOption;
import vn.unicom.thi360.exam.domain.ExamSection;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.ItemShape;
import vn.unicom.thi360.exam.domain.QuestionBlock;
import vn.unicom.thi360.exam.domain.ResolvedCounts;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * Các vị trí chấm điểm của một cấu trúc: mỗi nhóm câu (block) của các môn, môn tự chọn, nhánh/mã và nhóm cấp
 * phương án, theo đúng thứ tự cây cấu trúc (UNI-3061).
 */
public final class ScoringPositions {

    private ScoringPositions() {
    }

    /**
     * Một vị trí chấm.
     *
     * @param scoredCount      số câu được chấm theo quy tắc: câu đơn, câu con của câu chùm, câu điền khuyết
     * @param unitsPerQuestion số ý/vị trí của mỗi câu được chấm; null khi cấu trúc không cố định
     * @param structureCount   số câu theo cách đếm của cấu trúc (điền khuyết đếm từng ô)
     */
    public record Position(ExamPart part, ExamSection section, ExamPartOption option, boolean pool,
            QuestionBlock block, Integer scoredCount, Integer unitsPerQuestion, Integer structureCount) {

        public String blockId() {
            return block.id();
        }

        public String partId() {
            return part.id();
        }

        public String sectionId() {
            return section == null ? null : section.id();
        }

        public String subjectCode() {
            return section == null ? null : section.subjectCode();
        }

        public boolean omitted() {
            return Boolean.TRUE.equals(block.omitted());
        }

        /** Dạng câu được chấm theo quy tắc: dạng câu con với câu chùm, còn lại là dạng của nhóm. */
        public QuestionType scoredType() {
            return block.questionType() == QuestionType.QUESTION_SET ? block.childAnswerType() : block.questionType();
        }

        public ExamScoringSheet.Fingerprint fingerprint() {
            return new ExamScoringSheet.Fingerprint(
                    block.questionType() == null ? null : block.questionType().name(),
                    block.childAnswerType() == null ? null : block.childAnswerType().name(),
                    structureCount, unitsPerQuestion, omitted() ? Boolean.TRUE : null);
        }
    }

    public static List<Position> of(ExamStructureDocument doc) {
        List<Position> out = new ArrayList<>();
        if (doc == null) return out;
        for (ExamPart part : doc.parts()) {
            if (part == null) continue;
            for (ExamSection section : part.sections()) collect(out, part, section, null, false);
            for (ExamSection section : part.subjectPool()) collect(out, part, section, null, true);
            for (ExamPartOption option : part.options()) {
                if (option == null) continue;
                for (ExamSection section : option.sections()) collect(out, part, section, option, false);
                for (QuestionBlock block : option.blocks()) {
                    if (block == null || block.id() == null) continue;
                    out.add(position(part, null, option, false, block, BlockCounts.configured(block)));
                }
            }
        }
        return out;
    }

    private static void collect(List<Position> out, ExamPart part, ExamSection section, ExamPartOption option,
            boolean pool) {
        if (section == null) return;
        ResolvedCounts resolved = BlockCounts.resolve(section, section.questionCount());
        for (QuestionBlock block : section.blocks()) {
            if (block == null || block.id() == null) continue;
            Integer count = resolved.of(block.id());
            if (count == null || Boolean.TRUE.equals(block.omitted())) count = BlockCounts.configured(block);
            out.add(position(part, section, option, pool, block, count));
        }
    }

    private static Position position(ExamPart part, ExamSection section, ExamPartOption option, boolean pool,
            QuestionBlock block, Integer structureCount) {
        boolean cloze = block.questionType() == QuestionType.CLOZE;
        Integer scored = structureCount;
        Integer units = unitsPerQuestion(block);
        if (cloze) {
            scored = block.setCount() != null ? block.setCount()
                    : structureCount != null && units != null && units > 0 ? structureCount / units : null;
        }
        return new Position(part, section, option, pool, block, scored, units, structureCount);
    }

    /** Số ý của mỗi câu được chấm, khi cấu trúc cố định được. */
    static Integer unitsPerQuestion(QuestionBlock block) {
        QuestionType type = block.questionType() == QuestionType.QUESTION_SET
                ? block.childAnswerType() : block.questionType();
        return units(type, block.itemShape(), block);
    }

    /** Số ý của câu con dạng {@code condition.answerType()} trong câu chùm, theo hình dạng khai báo ở điều kiện câu con. */
    static Integer childUnits(QuestionBlock block, ChildCondition condition) {
        return condition.answerType() == QuestionType.CLOZE ? null
                : units(condition.answerType(), condition.itemShape(), block);
    }

    private static Integer units(QuestionType type, ItemShape shape, QuestionBlock block) {
        if (type == null) return 1;
        return switch (type) {
            case TRUE_FALSE -> shape == null ? null
                    : shape.statements() != null ? shape.statements()
                    : shape.statementsIn().size() == 1 ? shape.statementsIn().getFirst() : null;
            case MATCHING -> shape == null ? null : shape.leftItems();
            case CLOZE -> block.setSize();
            case SINGLE_CHOICE, MULTIPLE_CHOICE, SHORT_ANSWER, ESSAY, QUESTION_SET -> 1;
        };
    }
}
