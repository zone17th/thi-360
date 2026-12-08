package vn.unicom.thi360.exam.domain.scoring;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.exam.domain.ExamStructureCodec;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.spi.ScoringMode;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringRules;
import vn.unicom.thi360.exam.spi.ScoringSettings;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * UNI-3061: the BA scenarios of "Thiết lập điểm" (spec section "Kịch bản chấp nhận") on the pure scoring model:
 * template defaults, resolution row → part/subject → exam, the shared grader, rounding, structure changes and the
 * migration of old data. Attempt-side scenarios (09, 10) live in {@code ScoringAttemptScenariosTest}; the question
 * bank (12) in {@code QuestionPointsGuardTest} and the import parser tests.
 */
class ScoringScenariosTest {

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    private static ExamStructureDocument doc(String blocksJson) {
        return doc(blocksJson, "");
    }

    private static ExamStructureDocument doc(String blocksJson, String extraParts) {
        String json = "{\"parts\":[{\"id\":\"p1\",\"order\":1,\"name\":\"P1\",\"sections\":[{\"id\":\"s1\","
                + "\"subjectCode\":\"TOAN\",\"blocks\":[" + blocksJson + "]}]}" + extraParts + "]}";
        return new ExamStructureCodec(MAPPER).read(json);
    }

    private static ExamScoringSheet.Source source(String kind, String template) {
        return new ExamScoringSheet.Source(template, kind, "SUBJECT", null, null, null, null);
    }

    private static ScoringEvaluation.Evaluated only(ExamStructureDocument doc, ExamScoringSheet sheet) {
        return ScoringEvaluation.evaluate(doc, sheet).positions().getFirst();
    }

    private static BigDecimal dec(String value) {
        return new BigDecimal(value);
    }

    // 01. Cùng câu Đ/S, đúng 3/4 ý: THPTQG 0,5; V-SAT 3 điểm thô; TSA 0 điểm.
    @Test
    void scenario01_sameTrueFalseAnswerScoresByEachKindsRule() {
        String tf = "{\"id\":\"b1\",\"name\":\"Đ/S\",\"questionType\":\"TRUE_FALSE\",\"questionCount\":4,"
                + "\"itemShape\":{\"statements\":4},\"requiredPointsPerQuestion\":%s%s}";
        ScoringRules.Tally threeOfFour = ScoringRules.Tally.units(4, 3, false);

        ExamStructureDocument thptqg = doc(tf.formatted("1",
                ",\"expectedScoring\":{\"trueFalseMethod\":\"COUNT_TABLE\",\"trueFalseTable\":[0.1,0.25,0.5,1]}"));
        ScoringRule thptqgRule = only(thptqg, ScoringDefaults.fromTemplate(source("THPTQG", "THPTQG_MATH_2025"),
                thptqg, ScoringDefaults.KindDefaults.none())).rule();
        assertThat(ScoringRules.apply(thptqgRule, threeOfFour).earned()).isEqualByComparingTo("0.5");

        ExamStructureDocument vsat = doc(tf.formatted("6",
                ",\"expectedScoring\":{\"trueFalseMethod\":\"COUNT_TABLE\",\"trueFalseTable\":[1,2,3,6]}"));
        ScoringRule vsatRule = only(vsat, ScoringDefaults.fromTemplate(source("VSAT", "VSAT_SUBJECT_TOAN"), vsat,
                ScoringDefaults.KindDefaults.none())).rule();
        assertThat(ScoringRules.apply(vsatRule, threeOfFour).earned()).isEqualByComparingTo("3");

        ExamStructureDocument tsa = doc(tf.formatted("1", ""));
        ScoringRule tsaRule = only(tsa, ScoringDefaults.fromTemplate(source("TSA", "TSA_SUBJECT"), tsa,
                ScoringDefaults.KindDefaults.none())).rule();
        assertThat(tsaRule.mode()).isEqualTo(ScoringMode.WHOLE_ITEM);
        assertThat(ScoringRules.apply(tsaRule, threeOfFour).earned()).isEqualByComparingTo("0");
    }

    // 02. Thứ tự áp quy tắc: nhóm → phần/môn → bài; thiếu cả ba thì báo đúng nhóm, không tự gán 0 hay 1.
    @Test
    void scenario02_ruleResolvesRowThenScopeThenExamAndMissingIsReportedAtTheGroup() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"SINGLE_CHOICE\",\"questionCount\":10},"
                + "{\"id\":\"b2\",\"questionType\":\"SINGLE_CHOICE\",\"questionCount\":5}");
        ExamScoringSheet empty = ExamScoringSheet.empty();
        ScoringEvaluation.Result missing = ScoringEvaluation.evaluate(doc, empty);
        assertThat(missing.blocking()).isTrue();
        assertThat(missing.allIssues()).extracting(ScoringEvaluation.Issue::code, ScoringEvaluation.Issue::blockId)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("SCORING_RULE_MISSING", "b1"),
                        org.assertj.core.groups.Tuple.tuple("SCORING_RULE_MISSING", "b2"));
        assertThat(missing.pointsByBlock().values()).containsOnlyNulls();

        ExamScoringSheet layered = new ExamScoringSheet(null, ScoringRule.whole(dec("0.25")),
                List.of(new ExamScoringSheet.ScopeRule("p1", "s1", ScoringRule.whole(dec("0.5")))),
                List.of(new ExamScoringSheet.Row("b1", ScoringRule.whole(BigDecimal.ONE), null, ScoringBasis.PRACTICE,
                        true, null, null, null)),
                ScoringSettings.defaults());
        ScoringEvaluation.Result result = ScoringEvaluation.evaluate(doc, layered);
        assertThat(result.positions()).extracting(p -> p.level().name())
                .containsExactly("ROW", "SECTION");
        assertThat(result.positions()).extracting(ScoringEvaluation.Evaluated::maxPerQuestion)
                .usingElementComparator(BigDecimal::compareTo).containsExactly(BigDecimal.ONE, dec("0.5"));
        assertThat(result.blocking()).isFalse();

        ExamScoringSheet examOnly = new ExamScoringSheet(null, ScoringRule.whole(dec("0.25")), List.of(), List.of(),
                ScoringSettings.defaults());
        assertThat(only(doc, examOnly).level()).isEqualTo(ScoringEvaluation.Level.EXAM);
    }

    // 03. Nhiều đáp án H-SCA: 2 câu chọn một phương án đúng, mỗi câu 0,125; cộng 0,25 trước khi làm tròn cuối.
    @Test
    void scenario03_partialMultiAnswerKeepsComponentsBeforeTheFinalRounding() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"MULTIPLE_CHOICE\",\"questionCount\":2,"
                + "\"requiredPointsPerQuestion\":0.25}");
        ExamScoringSheet sheet = ScoringDefaults.fromTemplate(source("HSCA", "HSCA_SUBJECT_TOAN"), doc,
                ScoringDefaults.KindDefaults.none());
        ScoringRule rule = only(doc, sheet).rule();
        ScoringRules.Scored one = ScoringRules.apply(rule, ScoringRules.Tally.choices(1, 0, 2));
        assertThat(one.earned()).isEqualByComparingTo("0.125");
        assertThat(one.reason()).isEqualTo("MULTI_ONE_CORRECT");
        BigDecimal total = one.earned().add(one.earned());
        assertThat(total).isEqualByComparingTo("0.25");
        assertThat(sheet.settings().effectiveScale()).isEqualTo(1);
        // Rounding happens once, on the total, at the configured place (0,1 for H-SCA).
        assertThat(sheet.settings().round(total)).isEqualByComparingTo("0.3");
        assertThat(new ScoringSettings(1, "HALF_EVEN", List.of(), "RAW").round(total)).isEqualByComparingTo("0.2");
        // Any wrong option selected scores the "mixed" level (0 by default), never the partial one.
        assertThat(ScoringRules.apply(rule, ScoringRules.Tally.choices(1, 1, 2)).earned()).isEqualByComparingTo("0");
    }

    // 04. Chùm và câu con: HSA 2/3 câu con đúng = 2 điểm; V-SAT ghép đúng 3/4 = 4,5 khác Đ/S đúng 3/4 = 3.
    @Test
    void scenario04_setChildrenAndMatchingScoreByTheirOwnUnits() {
        ExamStructureDocument hsa = doc("{\"id\":\"b1\",\"questionType\":\"QUESTION_SET\",\"childAnswerType\":"
                + "\"SINGLE_CHOICE\",\"setCount\":1,\"setSize\":3,\"requiredPointsPerQuestion\":1}");
        ScoringRule child = only(hsa, ScoringDefaults.fromTemplate(source("HSA", "HSA_FULL"), hsa,
                ScoringDefaults.KindDefaults.none())).rule();
        BigDecimal set = ScoringRules.apply(child, ScoringRules.Tally.single(false, true)).earned()
                .add(ScoringRules.apply(child, ScoringRules.Tally.single(false, true)).earned())
                .add(ScoringRules.apply(child, ScoringRules.Tally.single(false, false)).earned());
        assertThat(set).isEqualByComparingTo("2");

        ExamStructureDocument vsat = doc("{\"id\":\"b1\",\"questionType\":\"MATCHING\",\"questionCount\":1,"
                + "\"itemShape\":{\"leftItems\":4},\"requiredPointsPerQuestion\":6}");
        ScoringEvaluation.Evaluated matching = only(vsat, ScoringDefaults.fromTemplate(
                source("VSAT", "VSAT_SUBJECT_TOAN"), vsat, ScoringDefaults.KindDefaults.none()));
        assertThat(matching.maxPerQuestion()).isEqualByComparingTo("6");
        assertThat(ScoringRules.apply(matching.rule(), ScoringRules.Tally.units(4, 3, false)).earned())
                .isEqualByComparingTo("4.5");
    }

    // 04b. Chùm nhiều dạng câu con (V-SAT Tiếng Anh câu 8–15): câu Đ/S trong chùm giữ bảng 0/1/2/3/6 (đúng 3/4 = 3),
    // câu chọn một theo quy tắc của chùm; quy tắc riêng của dạng câu con được kiểm như một dòng của dạng đó.
    @Test
    void scenario04b_mixedClusterScoresEachChildByItsOwnType() {
        ExamStructureDocument cluster = doc("{\"id\":\"b1\",\"questionType\":\"QUESTION_SET\",\"questionCount\":8,"
                + "\"setCount\":1,\"setSize\":8,\"requiredPointsPerQuestion\":6,\"childConditions\":["
                + "{\"from\":1,\"to\":2,\"answerType\":\"TRUE_FALSE\",\"itemShape\":{\"statements\":4}},"
                + "{\"from\":3,\"to\":8,\"answerType\":\"SINGLE_CHOICE\"}]}");
        ScoringDefaults.KindDefaults vsatKind = new ScoringDefaults.KindDefaults("COUNT_TABLE",
                List.of(dec("1"), dec("2"), dec("3"), dec("6")), "ALL_OR_NOTHING");
        ExamScoringSheet sheet = ScoringDefaults.fromTemplate(source("VSAT", "VSAT_SUBJECT_ANH"), cluster, vsatKind);
        ScoringEvaluation.Evaluated row = only(cluster, sheet);
        ScoringRule rule = row.rule();

        ScoringRule trueFalse = rule.forChild(QuestionType.TRUE_FALSE);
        assertThat(trueFalse.mode()).isEqualTo(ScoringMode.COUNT_TABLE);
        assertThat(ScoringRules.apply(trueFalse, ScoringRules.Tally.units(4, 3, false)).earned())
                .isEqualByComparingTo("3");
        ScoringRule single = rule.forChild(QuestionType.SINGLE_CHOICE);
        assertThat(single).isSameAs(rule);
        assertThat(ScoringRules.apply(single, ScoringRules.Tally.single(false, true)).earned())
                .isEqualByComparingTo("6");
        assertThat(row.issues()).isEmpty();
        assertThat(row.rowMax()).isEqualByComparingTo("48");

        ScoringRule shortTable = rule.withChildren(Map.of(
                QuestionType.TRUE_FALSE,
                ScoringRule.countTable(List.of(dec("0"), dec("3"), dec("6")))));
        ExamScoringSheet edited = sheet.withRows(List.of(sheet.rows().getFirst().withRule(shortTable)));
        assertThat(only(cluster, edited).issues()).extracting(ScoringEvaluation.Issue::code,
                ScoringEvaluation.Issue::field).containsExactly(
                        org.assertj.core.groups.Tuple.tuple("SCORING_LEVELS_SIZE", "children.TRUE_FALSE.levels"));
    }

    // 05. Mã và nhánh: chỉ phương án đã chọn được tính; tổng cả bài không cộng các phương án.
    @Test
    void scenario05_optionTotalsAreKeptApartAndNotAddedToTheExamTotal() {
        String json = "{\"parts\":[{\"id\":\"p1\",\"order\":1,\"name\":\"P1\",\"sections\":[],\"options\":["
                + "{\"id\":\"o1\",\"kind\":\"CODE\",\"code\":\"A\",\"name\":\"A\",\"sections\":[{\"id\":\"s1\","
                + "\"subjectCode\":\"LY\",\"blocks\":[{\"id\":\"b1\",\"questionType\":\"SINGLE_CHOICE\","
                + "\"questionCount\":10}]}]},"
                + "{\"id\":\"o2\",\"kind\":\"CODE\",\"code\":\"B\",\"name\":\"B\",\"sections\":[{\"id\":\"s2\","
                + "\"subjectCode\":\"HOA\",\"blocks\":[{\"id\":\"b2\",\"questionType\":\"SINGLE_CHOICE\","
                + "\"questionCount\":20}]}]}]}]}";
        ExamStructureDocument doc = new ExamStructureCodec(MAPPER).read(json);
        ExamScoringSheet sheet = new ExamScoringSheet(null, ScoringRule.whole(dec("0.5")), List.of(), List.of(),
                ScoringSettings.defaults());
        ScoringEvaluation.Result result = ScoringEvaluation.evaluate(doc, sheet);
        assertThat(result.positions()).extracting(ScoringEvaluation.Evaluated::rowMax)
                .usingElementComparator(BigDecimal::compareTo).containsExactly(dec("5"), dec("10"));
        assertThat(result.positions()).extracting(p -> p.position().option().id()).containsExactly("o1", "o2");
    }

    // 06. Thiếu biểu điểm: quy tắc thiếu sai/bỏ trống → đánh dấu đúng dòng cần xác nhận, chặn công bố điểm. BCA tạm
    // đặt sai/bỏ trống 0 điểm, nhãn quy ước luyện tập, trong lúc chờ BA xác nhận (câu hỏi 1 của UNI-3061).
    @Test
    void scenario06_aRuleWithoutWrongAndBlankMarksExactlyThatRowAndBcaDefaultsAreTemporaryZeros() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"SINGLE_CHOICE\",\"questionCount\":35,"
                + "\"requiredPointsPerQuestion\":1},{\"id\":\"b2\",\"questionType\":\"ESSAY\",\"questionCount\":1,"
                + "\"requiredPointsPerQuestion\":25}");
        ExamScoringSheet defaults = ScoringDefaults.fromTemplate(source("BCA", "BCA_FULL"), doc,
                ScoringDefaults.KindDefaults.none());
        ScoringEvaluation.Result byDefault = ScoringEvaluation.evaluate(doc, defaults);
        assertThat(byDefault.blocking()).isFalse();
        assertThat(byDefault.positions().getFirst().rule()).isEqualTo(ScoringRule.whole(dec("1")));
        assertThat(byDefault.positions().getFirst().basis()).isEqualTo(ScoringBasis.PRACTICE);
        // The essay stays a manual row: no machine score.
        assertThat(byDefault.positions().get(1).rule().mode()).isEqualTo(ScoringMode.MANUAL);

        ExamScoringSheet.Row first = defaults.rows().getFirst();
        ExamScoringSheet missing = new ExamScoringSheet(defaults.source(), null, List.of(), List.of(
                new ExamScoringSheet.Row(first.blockId(), new ScoringRule(ScoringMode.WHOLE_ITEM, dec("1"), null, null,
                        null, null, null), null, ScoringBasis.INCOMPLETE, null, null, first.fingerprint(), null),
                defaults.rows().get(1)), defaults.settings());
        ScoringEvaluation.Result result = ScoringEvaluation.evaluate(doc, missing);
        assertThat(result.blocking()).isTrue();
        assertThat(result.allIssues()).filteredOn(ScoringEvaluation.Issue::blocking)
                .extracting(ScoringEvaluation.Issue::blockId).containsOnly("b1");
        assertThat(result.allIssues()).filteredOn(i -> "SCORING_RULE_INCOMPLETE".equals(i.code()))
                .extracting(ScoringEvaluation.Issue::field).containsExactlyInAnyOrder("wrongPoints", "blankPoints");
        // The maximum is still known (35 × 1), so the reference total can be shown.
        assertThat(result.positions().getFirst().rowMax()).isEqualByComparingTo("35");
    }

    // 07. Chỉ làm phần tự động: SP2E Văn 25/30 câu đọc hiểu → 5/6; tự luận không có điểm máy chấm giả.
    @Test
    void scenario07_autoGradedPartsOnlyAndEssaysStayManual() {
        ScoringRule reading = ScoringRule.whole(dec("0.2"));
        BigDecimal earned = BigDecimal.ZERO;
        for (int i = 0; i < 30; i++) {
            earned = earned.add(ScoringRules.apply(reading, ScoringRules.Tally.single(false, i < 25)).earned());
        }
        assertThat(earned).isEqualByComparingTo("5");
        assertThat(reading.maxPerQuestion(1).multiply(BigDecimal.valueOf(30))).isEqualByComparingTo("6");

        ScoringRules.Scored essay = ScoringRules.apply(ScoringRule.manual(dec("4")),
                new ScoringRules.Tally(1, 0, false, 0, 0, 0));
        assertThat(essay.outcome()).isEqualTo(ScoringRules.Outcome.PENDING_REVIEW);
        assertThat(essay.earned()).isEqualByComparingTo("0");
        assertThat(essay.max()).isEqualByComparingTo("4");
    }

    // 08. Thay đổi cấu trúc: đổi số ý báo chênh lệch đúng nhóm, giữ dòng tùy chỉnh khác; quay lại thì bỏ nhãn.
    @Test
    void scenario08_structureChangeFlagsOnlyTheChangedGroupAndKeepsOtherCustomRows() {
        String a = "{\"id\":\"b1\",\"questionType\":\"TRUE_FALSE\",\"questionCount\":4,\"itemShape\":{\"statements\":%d}}";
        String b = "{\"id\":\"b2\",\"questionType\":\"SINGLE_CHOICE\",\"questionCount\":10}";
        ExamStructureDocument before = doc(a.formatted(4) + "," + b);
        ExamStructureDocument after = doc(a.formatted(3) + "," + b);
        ScoringRule custom = ScoringRule.whole(dec("0.3"));
        ExamScoringSheet sheet = new ExamScoringSheet(null, null, List.of(), List.of(
                new ExamScoringSheet.Row("b1", ScoringRule.countTable(List.of(dec("0"), dec("0.1"), dec("0.25"),
                        dec("0.5"), dec("1"))), null, ScoringBasis.DOCUMENTED, null, null, null, null),
                new ExamScoringSheet.Row("b2", custom, null, ScoringBasis.PRACTICE, true, null, null, null)),
                ScoringSettings.defaults());
        ExamScoringSheet stamped = ScoringSync.reconcile(sheet, before);
        ExamScoringSheet changed = ScoringSync.reconcile(stamped, after);

        ExamScoringSheet.Row b1 = changed.row("b1").orElseThrow();
        assertThat(b1.isNeedsReview()).isTrue();
        assertThat(b1.previous().unitsPerQuestion()).isEqualTo(4);
        assertThat(b1.fingerprint().unitsPerQuestion()).isEqualTo(3);
        assertThat(changed.row("b2").orElseThrow().isNeedsReview()).isFalse();
        assertThat(changed.row("b2").orElseThrow().rule()).isEqualTo(custom);
        // A 5-level table no longer fits 3 statements: the row is blocked until it is fixed.
        assertThat(ScoringEvaluation.evaluate(after, changed).allIssues())
                .extracting(ScoringEvaluation.Issue::code).contains("SCORING_NEEDS_REVIEW", "SCORING_LEVELS_SIZE");

        ExamScoringSheet reverted = ScoringSync.reconcile(changed, before);
        assertThat(reverted.row("b1").orElseThrow().isNeedsReview()).isFalse();

        ExamScoringSheet removed = ScoringSync.reconcile(stamped, doc(b));
        assertThat(removed.rows()).extracting(ExamScoringSheet.Row::blockId).containsExactly("b2");
    }

    // 09. Câu ngẫu nhiên: mọi câu rút vào cùng nhóm nhận cùng quy tắc và cùng điểm tối đa.
    @Test
    void scenario09_everyDrawnQuestionOfAGroupGetsTheSameRuleAndMaximum() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"TRUE_FALSE\",\"questionCount\":4,"
                + "\"itemShape\":{\"statements\":4},\"requiredPointsPerQuestion\":1,\"expectedScoring\":"
                + "{\"trueFalseMethod\":\"COUNT_TABLE\",\"trueFalseTable\":[0.1,0.25,0.5,1]}}");
        ExamScoringSheet sheet = ScoringDefaults.fromTemplate(source("THPTQG", "THPTQG_MATH_2025"), doc,
                ScoringDefaults.KindDefaults.none());
        var rules = ScoringEvaluation.evaluate(doc, sheet).rulesByBlock();
        assertThat(rules).containsOnlyKeys("b1");
        // Two different questions of 4 statements: same rule, same maximum, whatever the order of the statements.
        assertThat(rules.get("b1").maxPerQuestion(4)).isEqualByComparingTo("1");
        assertThat(ScoringRules.apply(rules.get("b1"), ScoringRules.Tally.units(4, 2, false)).earned())
                .isEqualByComparingTo(ScoringRules.apply(rules.get("b1"), ScoringRules.Tally.units(4, 2, false))
                        .earned());
    }

    // 10. Tương thích: biểu điểm chuyển đổi của phiên bản cũ giữ điểm mỗi câu cũ; mirror không đổi tổng cũ.
    @Test
    void scenario10_migratedVersionsKeepTheOldPointsPerQuestion() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"SINGLE_CHOICE\",\"questionCount\":10,"
                + "\"requiredPointsPerQuestion\":0.25},{\"id\":\"b2\",\"questionType\":\"SINGLE_CHOICE\","
                + "\"questionCount\":5}");
        ExamScoringSheet migrated = ScoringDefaults.migratedVersion(source("HSA", null), doc);
        assertThat(migrated.rows()).extracting(r -> r.rule().mode()).containsOnly(ScoringMode.QUESTION_POINTS);
        assertThat(migrated.row("b1").orElseThrow().rule().points()).isEqualByComparingTo("0.25");
        assertThat(migrated.row("b2").orElseThrow().basis()).isEqualTo(ScoringBasis.NEEDS_CONFIRMATION);
        ExamStructureDocument mirrored = ScoringSync.mirror(doc, migrated);
        assertThat(ScoringPositions.of(mirrored).getFirst().block().requiredPointsPerQuestion())
                .isEqualByComparingTo("0.25");

        // A draft migrated from a derivable template row gets a real rule; the rest keep question points.
        ExamScoringSheet draft = ScoringDefaults.migratedDraft(source("HSA", "HSA_FULL"), doc,
                ScoringDefaults.KindDefaults.none());
        assertThat(draft.row("b1").orElseThrow().rule().mode()).isEqualTo(ScoringMode.WHOLE_ITEM);
        assertThat(draft.row("b2").orElseThrow().rule().mode()).isEqualTo(ScoringMode.QUESTION_POINTS);
        // Old data does not block publishing: it is graded as before and labelled.
        assertThat(ScoringEvaluation.evaluate(doc, migrated).allIssues())
                .filteredOn(i -> "b1".equals(i.blockId()))
                .allMatch(i -> !i.blocking());
    }

    // 11. Bài luyện tự tạo: khai báo theo nhóm; thiếu quy tắc ở nhóm bắt buộc vẫn lưu nháp nhưng chặn công bố.
    @Test
    void scenario11_customExamWithoutTemplateNeedsItsOwnRules() {
        ExamStructureDocument doc = doc("{\"id\":\"b1\",\"questionType\":\"SHORT_ANSWER\",\"questionCount\":8}");
        assertThat(ScoringDefaults.fromTemplate(source("HSA", null), doc, ScoringDefaults.KindDefaults.none()).rows())
                .isEmpty();
        assertThat(ScoringEvaluation.evaluate(doc, ExamScoringSheet.empty()).blocking()).isTrue();
        ExamScoringSheet declared = new ExamScoringSheet(null, null, List.of(), List.of(new ExamScoringSheet.Row("b1",
                null, dec("10"), ScoringBasis.PRACTICE, true, null, null, null)), ScoringSettings.defaults());
        // A group total without a rule is not enough; with a rule the total splits per question.
        assertThat(ScoringEvaluation.evaluate(doc, declared).blocking()).isTrue();
        ExamScoringSheet withRule = new ExamScoringSheet(null, null, List.of(), List.of(new ExamScoringSheet.Row("b1",
                ScoringRule.whole(null), dec("10"), ScoringBasis.PRACTICE, true, null, null, null)),
                ScoringSettings.defaults());
        ScoringEvaluation.Evaluated row = only(doc, withRule);
        assertThat(row.maxPerQuestion()).isEqualByComparingTo("1.25");
        assertThat(row.rowMax()).isEqualByComparingTo("10");
        assertThat(ScoringEvaluation.evaluate(doc, withRule).blocking()).isFalse();
    }

    /** Bands are closed ranges at the display precision: [0; 4,99] then [5; 10]. */
    @Test
    void bandsAreCheckedForOverlapAndAssignedOnTheConfiguredBasis() {
        ScoringSettings settings = new ScoringSettings(2, "HALF_UP", List.of(
                new ScoringSettings.Band(dec("0"), dec("4.99"), "Chưa đạt"),
                new ScoringSettings.Band(dec("5"), dec("10"), "Đạt")), "ROUNDED");
        assertThat(settings.bandOf(dec("4.99"))).isEqualTo("Chưa đạt");
        assertThat(settings.bandOf(dec("5"))).isEqualTo("Đạt");
        ExamScoringSheet overlap = new ExamScoringSheet(null, ScoringRule.whole(BigDecimal.ONE), List.of(), List.of(),
                new ScoringSettings(2, "HALF_UP", List.of(new ScoringSettings.Band(dec("0"), dec("6"), "A"),
                        new ScoringSettings.Band(dec("5"), dec("10"), "B")), "RAW"));
        assertThat(ScoringEvaluation.evaluate(doc("{\"id\":\"b1\",\"questionType\":\"SINGLE_CHOICE\","
                + "\"questionCount\":1}"), overlap).sheetIssues()).extracting(ScoringEvaluation.Issue::code)
                .contains("SCORING_BAND_OVERLAP");
    }
}
