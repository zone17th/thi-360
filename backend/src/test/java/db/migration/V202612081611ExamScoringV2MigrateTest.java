package db.migration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.exam.domain.ExamStructureCodec;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.scoring.ExamScoringSheet;
import vn.unicom.thi360.exam.domain.scoring.ScoringCatalog;
import vn.unicom.thi360.exam.domain.scoring.ScoringEvaluation;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * Kiểm thử chuyển đổi biểu điểm cũ (UNI-3061 rows/scopeRules) sang mô hình v2 mặc định + ghi đè cấp phần/môn.
 */
class V202612081611ExamScoringV2MigrateTest {

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();
    private static final ScoringCatalog CATALOG = ScoringCatalog.standard();

    @Test
    void convertsMixedRowPointsToPartTotalAndFlagsNonUniformCountTableNeedsReview() throws Exception {
        // Phần I: 2 dòng SINGLE_CHOICE khác điểm (4×0.5 + 6×0.25 = 3.5) -> chuyển sang PART_TOTAL 3.5.
        // Phần II: 2 dòng TRUE_FALSE khác bảng bậc thang -> giữ dòng đầu và gắn needsReview.
        ExamStructureDocument doc = new ExamStructureCodec(MAPPER).read("""
                {"parts":[
                  {"id":"p1","order":1,"name":"Phần I","sections":[{"id":"s1","subjectCode":"TOAN","blocks":[
                    {"id":"b1","questionType":"SINGLE_CHOICE","questionCount":4},
                    {"id":"b2","questionType":"SINGLE_CHOICE","questionCount":6}
                  ]}]},
                  {"id":"p2","order":2,"name":"Phần II","sections":[{"id":"s2","subjectCode":"TOAN","blocks":[
                    {"id":"b3","questionType":"TRUE_FALSE","questionCount":2,"itemShape":{"statements":4}},
                    {"id":"b4","questionType":"TRUE_FALSE","questionCount":2,"itemShape":{"statements":4}}
                  ]}]}
                ]}
                """);
        var legacy = MAPPER.readTree("""
                {
                  "rows":[
                    {"blockId":"b1","basis":"DOCUMENTED","rule":{"mode":"WHOLE_ITEM","points":0.5,"wrongPoints":0,"blankPoints":0}},
                    {"blockId":"b2","basis":"PRACTICE","rule":{"mode":"WHOLE_ITEM","points":0.25,"wrongPoints":0,"blankPoints":0}},
                    {"blockId":"b3","basis":"DOCUMENTED","rule":{"mode":"COUNT_TABLE","levels":[0,0.1,0.25,0.5,1],"blankPoints":0}},
                    {"blockId":"b4","basis":"DOCUMENTED","rule":{"mode":"COUNT_TABLE","levels":[0,0.2,0.4,0.6,1.2],"blankPoints":0}}
                  ]
                }
                """);

        V202612081611__ExamScoringV2Migrate.ConversionResult converted =
                V202612081611__ExamScoringV2Migrate.convertLegacy(legacy, doc, "THPTQG", CATALOG);
        ExamScoringSheet migrated = converted.sheet();
        ExamStructureDocument migratedDoc = converted.applyTo(doc);

        ExamScoringSheet.Override p1Ov = migrated.findOverride(
                ExamScoringSheet.OverrideScope.PART, "p1", "TOAN", QuestionType.SINGLE_CHOICE).orElseThrow();
        assertThat(p1Ov.inputMode()).isEqualTo(ExamScoringSheet.InputMode.PART_TOTAL);
        assertThat(p1Ov.partTotal()).isEqualByComparingTo("3.5");
        assertThat(converted.preservedBlockPoints())
                .containsEntry("b1", new BigDecimal("0.5"))
                .containsEntry("b2", new BigDecimal("0.25"));

        ExamScoringSheet.ReviewTrack p2Track = migrated.findTrack("p2", "TOAN", QuestionType.TRUE_FALSE).orElseThrow();
        assertThat(p2Track.isNeedsReview()).isTrue();

        ScoringEvaluation.Result eval = ScoringEvaluation.evaluate(migratedDoc, migrated, CATALOG,
                ScoringEvaluation.Context.minimal("THPTQG"));
        assertThat(eval.cells().get(0).cellMax()).isEqualByComparingTo("3.5");
        assertThat(eval.cells().get(0).preservesBlockPoints()).isTrue();
        assertThat(eval.rulesByBlock().get("b1").points()).isEqualByComparingTo("0.5");
        assertThat(eval.rulesByBlock().get("b2").points()).isEqualByComparingTo("0.25");
        assertThat(eval.pointsByBlock().get("b1")).isEqualByComparingTo("0.5");
        assertThat(eval.pointsByBlock().get("b2")).isEqualByComparingTo("0.25");
        assertThat(eval.cells().get(1).needsReview()).isTrue();
        assertThat(eval.blocking()).isTrue();
    }

    @Test
    void preservesLegacyScopeRulesWhenRowHasNoExplicitRule() throws Exception {
        ExamStructureDocument doc = new ExamStructureCodec(MAPPER).read("""
                {"parts":[
                  {"id":"p1","order":1,"name":"Phần I","sections":[{"id":"s1","subjectCode":"TOAN","blocks":[
                    {"id":"b1","questionType":"SHORT_ANSWER","questionCount":6}
                  ]}]}
                ]}
                """);
        var legacy = MAPPER.readTree("""
                {
                  "scopeRules":[
                    {"partId":"p1","sectionId":"s1","rule":{"mode":"WHOLE_ITEM","points":0.5,"wrongPoints":0,"blankPoints":0}}
                  ],
                  "rows":[]
                }
                """);

        ExamScoringSheet migrated = V202612081611__ExamScoringV2Migrate.convertLegacySheet(
                legacy, doc, "THPTQG", CATALOG);

        ExamScoringSheet.Override ov = migrated.findOverride(
                ExamScoringSheet.OverrideScope.PART, "p1", "TOAN", QuestionType.SHORT_ANSWER).orElseThrow();
        assertThat(ov.rule().points()).isEqualByComparingTo(new BigDecimal("0.5"));
    }

    @Test
    void preservesSingleBlockGroupTotalAndFlagsMixedModesAndChildRules() throws Exception {
        // p1: 1 block 26 câu có groupTotal = 5.2 (rule cũ 0.25) -> phải giữ PART_TOTAL 5.2, không rơi về 6.5.
        // p2: 2 block cùng dạng nhưng khác ScoringMode (FIXED_POINTS vs ALL_OR_NOTHING) -> gắn needsReview.
        // p3: câu chùm nhiều dạng có rule.children -> giải riêng theo từng dạng câu con.
        ExamStructureDocument doc = new ExamStructureCodec(MAPPER).read("""
                {"parts":[
                  {"id":"p1","order":1,"name":"Phần I","sections":[{"id":"s1","subjectCode":"ECON_LAW","blocks":[
                    {"id":"b1","questionType":"SINGLE_CHOICE","questionCount":26}
                  ]}]},
                  {"id":"p2","order":2,"name":"Phần II","sections":[{"id":"s2","subjectCode":"TOAN","blocks":[
                    {"id":"b2","questionType":"SINGLE_CHOICE","questionCount":2},
                    {"id":"b3","questionType":"SINGLE_CHOICE","questionCount":2}
                  ]}]},
                  {"id":"p3","order":3,"name":"Phần III","sections":[{"id":"s3","subjectCode":"VAN","blocks":[
                    {"id":"b4","questionType":"QUESTION_SET","questionCount":4,"setCount":1,"setSize":4,
                     "childConditions":[
                       {"from":1,"to":2,"answerType":"SINGLE_CHOICE"},
                       {"from":3,"to":4,"answerType":"SHORT_ANSWER"}
                     ]}
                  ]}]}
                ]}
                """);
        var legacy = MAPPER.readTree("""
                {
                  "rows":[
                    {"blockId":"b1","basis":"DOCUMENTED","groupTotal":5.2,"rule":{"mode":"WHOLE_ITEM","points":0.25,"wrongPoints":0,"blankPoints":0}},
                    {"blockId":"b2","basis":"DOCUMENTED","rule":{"mode":"FIXED_POINTS","points":0.5,"wrongPoints":0,"blankPoints":0}},
                    {"blockId":"b3","basis":"DOCUMENTED","rule":{"mode":"ALL_OR_NOTHING","points":1.0,"wrongPoints":0,"blankPoints":0}},
                    {"blockId":"b4","basis":"DOCUMENTED","rule":{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0,
                      "children":{"SHORT_ANSWER":{"mode":"FIXED_POINTS","points":0.75,"wrongPoints":0,"blankPoints":0}}}}
                  ]
                }
                """);

        ExamScoringSheet migrated = V202612081611__ExamScoringV2Migrate.convertLegacySheet(
                legacy, doc, "THPTQG", CATALOG);

        ExamScoringSheet.Override p1Ov = migrated.findOverride(
                ExamScoringSheet.OverrideScope.PART, "p1", "ECON_LAW", QuestionType.SINGLE_CHOICE).orElseThrow();
        assertThat(p1Ov.inputMode()).isEqualTo(ExamScoringSheet.InputMode.PART_TOTAL);
        assertThat(p1Ov.partTotal()).isEqualByComparingTo("5.2");

        ExamScoringSheet.ReviewTrack p2Track = migrated.findTrack("p2", "TOAN", QuestionType.SINGLE_CHOICE).orElseThrow();
        assertThat(p2Track.isNeedsReview()).isTrue();

        ExamScoringSheet.Override p3Short = migrated.findOverride(
                ExamScoringSheet.OverrideScope.PART, "p3", "VAN", QuestionType.SHORT_ANSWER).orElseThrow();
        assertThat(p3Short.rule().points()).isEqualByComparingTo("0.75");

        ScoringEvaluation.Result eval = ScoringEvaluation.evaluate(doc, migrated, CATALOG,
                ScoringEvaluation.Context.minimal("THPTQG"));
        assertThat(eval.cells().get(0).cellMax()).isEqualByComparingTo("5.2");
    }
}
