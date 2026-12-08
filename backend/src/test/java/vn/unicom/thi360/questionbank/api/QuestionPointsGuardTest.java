package vn.unicom.thi360.questionbank.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.questionbank.domain.QuestionBody;
import vn.unicom.thi360.questionbank.spi.QuestionType;
import vn.unicom.thi360.shared.api.BusinessRuleException;
import vn.unicom.thi360.shared.api.FieldError;

/** UNI-3061 scenario 12: the question bank has no points field; writes that still send one get the field named. */
class QuestionPointsGuardTest {

    @Test
    void writesWithoutPointsPass() {
        QuestionPointsGuard.reject(null, new QuestionBody.TrueFalseBody(QuestionType.TRUE_FALSE,
                List.of(new QuestionBody.TrueFalseStatement("s1", "<p>A</p>", true, null)), null, List.of()));
    }

    @Test
    void everyPointsFieldIsNamed() {
        QuestionBody tf = new QuestionBody.TrueFalseBody(QuestionType.TRUE_FALSE,
                List.of(new QuestionBody.TrueFalseStatement("s1", "<p>A</p>", true, new BigDecimal("0.25"))),
                QuestionBody.TrueFalseScoringMethod.COUNT_TABLE, List.of(BigDecimal.ONE));
        QuestionBody set = new QuestionBody.QuestionSetBody(QuestionType.QUESTION_SET, "<p>P</p>", 1, List.of(
                new QuestionBody.ChildQuestion(QuestionType.TRUE_FALSE, "<p>C</p>", tf, null, BigDecimal.ONE, null,
                        null, null, null)));
        assertThatThrownBy(() -> QuestionPointsGuard.reject(BigDecimal.ONE, set))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo(QuestionPointsGuard.CODE);
                    assertThat(ex.getFieldErrors()).extracting(FieldError::field).containsExactly(
                            "points",
                            "body.children[0].points",
                            "body.children[0].body.statements[0].points",
                            "body.children[0].body.scoreTable");
                });
        QuestionBody cloze = new QuestionBody.ClozeBody(QuestionType.CLOZE, "[[b1]]",
                List.of(new QuestionBody.ClozeBlank("b1", List.of("x"), BigDecimal.ONE)));
        assertThatThrownBy(() -> QuestionPointsGuard.reject(null, cloze))
                .isInstanceOfSatisfying(BusinessRuleException.class, ex -> assertThat(ex.getFieldErrors())
                        .extracting(FieldError::field).containsExactly("body.blanks[0].points"));
    }

    @Test
    void oldBodiesAreReturnedWithoutPoints() {
        QuestionBody matching = new QuestionBody.MatchingBody(QuestionType.MATCHING,
                List.of(new QuestionBody.MatchingSide("l1", "<p>L</p>")),
                List.of(new QuestionBody.MatchingSide("r1", "<p>R</p>")),
                List.of(new QuestionBody.MatchingPair("l1", "r1", new BigDecimal("0.5"))), false);
        QuestionBody stripped = QuestionPointsGuard.strip(matching);
        QuestionPointsGuard.reject(null, stripped);
        assertThat(((QuestionBody.MatchingBody) stripped).pairs().getFirst().rightId()).isEqualTo("r1");
    }
}
