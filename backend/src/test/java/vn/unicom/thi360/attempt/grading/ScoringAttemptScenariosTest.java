package vn.unicom.thi360.attempt.grading;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.attempt.application.AttemptPaperAssembler;
import vn.unicom.thi360.attempt.application.AttemptPaperAssembler.AssembledItem;
import vn.unicom.thi360.attempt.application.AttemptPaperAssembler.AssembledPart;
import vn.unicom.thi360.attempt.domain.AnswerValue;
import vn.unicom.thi360.attempt.domain.ItemOutcome;
import vn.unicom.thi360.attempt.domain.grading.GradingPolicy;
import vn.unicom.thi360.attempt.domain.grading.ItemGradeResult;
import vn.unicom.thi360.attempt.domain.grading.ItemGrader;
import vn.unicom.thi360.attempt.domain.grading.ScoreAggregator;
import vn.unicom.thi360.exam.spi.PaperSolverPort.GeneratedGroup;
import vn.unicom.thi360.exam.spi.PaperSolverPort.GeneratedPart;
import vn.unicom.thi360.exam.spi.PaperSolverPort.GeneratedQuestion;
import vn.unicom.thi360.exam.spi.PaperSolverPort.GeneratedSection;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;
import vn.unicom.thi360.questionbank.spi.QuestionSourcePort.Version;
import vn.unicom.thi360.questionbank.spi.QuestionSourcePort.VersionKey;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * UNI-3061 scenarios on the attempt side: the rule frozen on an issued item decides its maximum and its points, the
 * same for every question drawn into the group (09), and an item without a rule (an attempt started before scoring
 * existed, or a migrated version) is graded exactly as before (10).
 */
class ScoringAttemptScenariosTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final ScoringRule THPTQG_TF = ScoringRule.countTable(List.of(new BigDecimal("0"),
            new BigDecimal("0.1"), new BigDecimal("0.25"), new BigDecimal("0.5"), BigDecimal.ONE));
    private final AttemptPaperAssembler assembler = new AttemptPaperAssembler();

    // 09. Hai lần sinh câu khác nhau vào cùng nhóm nhận cùng quy tắc và cùng điểm tối đa; đảo ý vẫn đúng đáp án.
    @Test
    void scenario09_differentDrawsOfAGroupShareRuleAndMaximum() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        Map<VersionKey, Version> versions = Map.of(
                new VersionKey(first, 1), trueFalse(first, null, true),
                new VersionKey(second, 1), trueFalse(second, new BigDecimal("3"), false));
        GeneratedPart part = new GeneratedPart("P1", List.of(new GeneratedSection("S1", "TOAN", 2, List.of(
                new GeneratedGroup("G1", List.of(new GeneratedQuestion(first, 1),
                        new GeneratedQuestion(second, 1)))))));

        AssembledPart assembled = assembler.assemble(part, versions, Map.of(), 7L, 1, Map.of("G1", THPTQG_TF));

        assertThat(assembled.items()).extracting(AssembledItem::scoringRule).containsOnly(THPTQG_TF);
        assertThat(assembled.items()).extracting(AssembledItem::pointsMax)
                .usingElementComparator(BigDecimal::compareTo).containsOnly(BigDecimal.ONE);
        assertThat(assembled.totalMaxPoints()).isEqualByComparingTo("2");

        // 3 of 4 statements right scores 0.5 on both questions, whatever their own (old) points or statement order.
        for (UUID id : List.of(first, second)) {
            ItemGradeResult result = ItemGrader.gradeWithRule(QuestionType.TRUE_FALSE,
                    versions.get(new VersionKey(id, 1)).snapshot(), threeOfFour(), THPTQG_TF, null,
                    GradingPolicy.standard());
            assertThat(result.earnedPoints()).isEqualByComparingTo("0.5");
            assertThat(result.pointsMax()).isEqualByComparingTo("1");
            assertThat(result.outcome()).isEqualTo(ItemOutcome.PARTIAL);
            assertThat(result.gradingDetail()).containsEntry("scoringMode", "COUNT_TABLE")
                    .containsKey("statementResults");
        }
    }

    // 10. Lượt đang làm và đề cũ: không có quy tắc thì chấm như trước theo điểm của phiên bản câu.
    @Test
    void scenario10_itemsWithoutARuleAreGradedExactlyAsBefore() {
        UUID id = UUID.randomUUID();
        Version version = trueFalse(id, BigDecimal.ONE, true);
        ItemGradeResult before = ItemGrader.grade(QuestionType.TRUE_FALSE, version.snapshot(), threeOfFour(),
                BigDecimal.ONE, GradingPolicy.standard());
        ItemGradeResult after = ItemGrader.gradeWithRule(QuestionType.TRUE_FALSE, version.snapshot(), threeOfFour(),
                null, BigDecimal.ONE, GradingPolicy.standard());
        assertThat(after).isEqualTo(before);

        // A migrated version keeps the group's old points per question (the old filter made every question carry it).
        ScoringRule migrated = ScoringRule.questionPoints(new BigDecimal("0.25"));
        GeneratedPart part = new GeneratedPart("P1", List.of(new GeneratedSection("S1", "TOAN", 1, List.of(
                new GeneratedGroup("G1", List.of(new GeneratedQuestion(id, 1)))))));
        AssembledPart assembled = assembler.assemble(part, Map.of(new VersionKey(id, 1), version), Map.of(), 1L, 1,
                Map.of("G1", migrated));
        assertThat(assembled.items().getFirst().pointsMax()).isEqualByComparingTo("0.25");
        ItemGradeResult legacy = ItemGrader.gradeWithRule(QuestionType.TRUE_FALSE, version.snapshot(),
                threeOfFour(), migrated, new BigDecimal("0.25"), GradingPolicy.standard());
        assertThat(legacy).isEqualTo(ItemGrader.grade(QuestionType.TRUE_FALSE, version.snapshot(), threeOfFour(),
                new BigDecimal("0.25"), GradingPolicy.standard()));

        // Without rules the assembler keeps the version's points, as before.
        AssembledPart old = assembler.assemble(part, Map.of(new VersionKey(id, 1), version), Map.of(), 1L, 1);
        assertThat(old.items().getFirst().pointsMax()).isEqualByComparingTo("1");
        assertThat(old.items().getFirst().scoringRule()).isNull();
    }

    @Test
    void scoresAreNotRoundedAndTheBandComesFromTheFrozenSettings() {
        UUID part = UUID.randomUUID();
        ScoreAggregator.PartInput partInput = new ScoreAggregator.PartInput(part, "P1", "P1", 1,
                vn.unicom.thi360.attempt.domain.PartState.CLOSED, null, null);
        List<ScoreAggregator.ItemInput> items = List.of(
                item(part, "0.125", "1/8"), item(part, "0.125", "1/8"), item(part, "0.125", "1/8"));
        ScoringSettings settings = new ScoringSettings(
                List.of(new ScoringSettings.Band(BigDecimal.ZERO, new BigDecimal("0.37"), "Thấp"),
                        new ScoringSettings.Band(new BigDecimal("0.375"), BigDecimal.TEN, "Cao")));
        ScoreAggregator.AggregatedScore score = ScoreAggregator.aggregate(new ScoreAggregator.Input("HSCA", "RAW",
                null, List.of(partInput), items, List.of(), settings));
        // UNI-3077: 0,125 × 3 = 0,375 stays exact (no 0,38 or 0,4), trailing zeros only are dropped.
        assertThat(score.displayScore()).isEqualTo(new BigDecimal("0.375"));
        assertThat(score.rawScore()).isEqualTo(new BigDecimal("0.375"));
        assertThat(score.rawMaxScore()).isEqualTo(new BigDecimal("0.75"));
        assertThat(score.partBreakdowns().getFirst().score()).isEqualTo(new BigDecimal("0.375"));
        assertThat(score.band()).isEqualTo("Cao");
        assertThat(score.toResultJson()).containsEntry("band", "Cao");

        ScoreAggregator.AggregatedScore old = ScoreAggregator.aggregate(new ScoreAggregator.Input("HSCA", "RAW",
                null, List.of(partInput), items, List.of()));
        assertThat(old.displayScore()).isEqualTo(new BigDecimal("0.375"));
        assertThat(old.toResultJson()).doesNotContainKey("band");
    }

    private static ScoreAggregator.ItemInput item(UUID part, String earned, String fraction) {
        return new ScoreAggregator.ItemInput(UUID.randomUUID(), part, null, null, "S1", null,
                QuestionType.MULTIPLE_CHOICE, 1, true, new BigDecimal("0.25"), new BigDecimal(earned),
                ItemOutcome.PARTIAL, Map.of("exactFraction", fraction));
    }

    private static AnswerValue threeOfFour() {
        return new AnswerValue.TrueFalse(Map.of("s1", false, "s2", true, "s3", false, "s4", false));
    }

    /** Statements s1..s4 with answers F, T, F, T; {@code reversed} lists them in the opposite order. */
    private static Version trueFalse(UUID id, BigDecimal points, boolean reversed) {
        ObjectNode snap = MAPPER.createObjectNode();
        if (points != null) snap.put("points", points);
        ObjectNode body = snap.putObject("body");
        body.put("type", "TRUE_FALSE");
        ArrayNode statements = body.putArray("statements");
        List<Integer> order = reversed ? List.of(4, 3, 2, 1) : List.of(1, 2, 3, 4);
        for (int i : order) {
            statements.addObject().put("id", "s" + i).put("content", "<p>" + i + "</p>").put("answer", i % 2 == 0);
        }
        return new Version(new VersionKey(id, 1), snap);
    }
}
