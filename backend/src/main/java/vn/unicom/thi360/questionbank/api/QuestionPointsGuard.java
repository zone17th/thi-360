package vn.unicom.thi360.questionbank.api;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import vn.unicom.thi360.questionbank.domain.QuestionBody;
import vn.unicom.thi360.shared.api.BusinessRuleException;
import vn.unicom.thi360.shared.api.FieldError;

/**
 * UNI-3061: điểm không còn thuộc câu hỏi. API ghi câu hỏi trả lỗi rõ tên trường khi còn gửi điểm: điểm của câu, câu
 * con, từng ý Đúng/Sai, từng chỗ trống, từng cặp ghép và bảng điểm Đúng/Sai. Điểm tiêu chí tự luận là hướng dẫn chấm
 * tay, không phải điểm của câu, nên vẫn nhận.
 */
public final class QuestionPointsGuard {

    public static final String CODE = "QUESTION_POINTS_REMOVED";

    private QuestionPointsGuard() {
    }

    public static void reject(BigDecimal points, QuestionBody body) {
        List<FieldError> errors = new ArrayList<>();
        if (points != null) errors.add(error("points"));
        collect(body, "body", errors);
        if (!errors.isEmpty()) throw new BusinessRuleException(CODE, null, errors);
    }

    private static void collect(QuestionBody body, String path, List<FieldError> errors) {
        switch (body) {
            case null -> {
            }
            case QuestionBody.TrueFalseBody b -> {
                for (int i = 0; i < b.statements().size(); i++) {
                    if (b.statements().get(i) != null && b.statements().get(i).points() != null) {
                        errors.add(error(path + ".statements[" + i + "].points"));
                    }
                }
                if (!b.scoreTable().isEmpty()) errors.add(error(path + ".scoreTable"));
            }
            case QuestionBody.ClozeBody b -> {
                for (int i = 0; i < b.blanks().size(); i++) {
                    if (b.blanks().get(i) != null && b.blanks().get(i).points() != null) {
                        errors.add(error(path + ".blanks[" + i + "].points"));
                    }
                }
            }
            case QuestionBody.MatchingBody b -> {
                for (int i = 0; i < b.pairs().size(); i++) {
                    if (b.pairs().get(i) != null && b.pairs().get(i).points() != null) {
                        errors.add(error(path + ".pairs[" + i + "].points"));
                    }
                }
            }
            case QuestionBody.QuestionSetBody b -> {
                for (int i = 0; i < b.children().size(); i++) {
                    QuestionBody.ChildQuestion child = b.children().get(i);
                    if (child == null) continue;
                    if (child.points() != null) errors.add(error(path + ".children[" + i + "].points"));
                    collect(child.body(), path + ".children[" + i + "].body", errors);
                }
            }
            default -> {
            }
        }
    }

    /** Thân câu như trả cho trình soạn: bỏ điểm cũ của câu con, từng ý, chỗ trống, cặp ghép và bảng điểm. */
    public static QuestionBody strip(QuestionBody body) {
        return switch (body) {
            case null -> null;
            case QuestionBody.TrueFalseBody b -> new QuestionBody.TrueFalseBody(b.type(),
                    b.statements().stream().map(st -> st == null ? null
                            : new QuestionBody.TrueFalseStatement(st.id(), st.content(), st.answer(), null)).toList(),
                    b.scoringMethod(), List.of());
            case QuestionBody.ClozeBody b -> new QuestionBody.ClozeBody(b.type(), b.passage(),
                    b.blanks().stream().map(bl -> bl == null ? null
                            : new QuestionBody.ClozeBlank(bl.id(), bl.answers(), null)).toList());
            case QuestionBody.MatchingBody b -> new QuestionBody.MatchingBody(b.type(), b.left(), b.right(),
                    b.pairs().stream().map(pair -> pair == null ? null
                            : new QuestionBody.MatchingPair(pair.leftId(), pair.rightId(), null)).toList(),
                    b.reuseRight());
            case QuestionBody.QuestionSetBody b -> new QuestionBody.QuestionSetBody(b.type(), b.passage(),
                    b.blankNumberStart(), b.children().stream().map(c -> c == null ? null
                            : new QuestionBody.ChildQuestion(c.type(), c.content(), strip(c.body()), c.solution(),
                                    null, c.gradeItemId(), c.levelItemId(), c.knowledgeItemIds(), c.id())).toList());
            default -> body;
        };
    }

    private static FieldError error(String field) {
        return new FieldError(field, CODE, null);
    }
}
