package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import vn.unicom.thi360.attempt.domain.ItemOutcome;
import vn.unicom.thi360.attempt.domain.PartState;
import vn.unicom.thi360.attempt.domain.grading.ScoreAggregator;
import vn.unicom.thi360.exam.application.ExamCheckFingerprint;
import vn.unicom.thi360.exam.domain.ExamStructureCodec;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.ExamStructureValidator;
import vn.unicom.thi360.exam.domain.solver.CandidateSource;
import vn.unicom.thi360.exam.domain.solver.GroupQuota;
import vn.unicom.thi360.exam.domain.solver.PaperSolver;
import vn.unicom.thi360.exam.domain.solver.PathResult;
import vn.unicom.thi360.exam.domain.solver.SolveMode;
import vn.unicom.thi360.exam.domain.solver.SolvePath;
import vn.unicom.thi360.exam.domain.solver.SubjectQuota;
import vn.unicom.thi360.exam.spi.PaperSolverPort;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * The only class of the baseline that calls product code by its Java signature. When a signature changes, change this
 * class and nothing else; the recorded values stay.
 */
public final class BaselineAdapter {
    private static final long PINNED_REVISION = 1L;

    private BaselineAdapter() {
    }

    /** Catalog and kind profile revisions are pinned: they count edits of other data and would hide the structure. */
    static String fingerprint(ObjectMapper mapper, JsonNode parts, JsonNode quotas, JsonNode exam) {
        ExamStructureCodec codec = new ExamStructureCodec(mapper);
        ExamStructureDocument document = new ExamStructureDocument(codec.read(parts).parts(), codec.readQuotas(quotas));
        ExamCheckFingerprint.Config config = new ExamCheckFingerprint.Config(uuid(exam, "kind_item_id"),
                text(exam, "scope"), text(exam, "part_code"), null, uuid(exam, "subject_item_id"), text(exam, "template_code"),
                integer(exam, "structure_year"), integer(exam, "matrix_year"), exam.path("years_confirmed").asBoolean(),
                text(exam, "timing"), integer(exam, "duration_minutes"), decimal(exam, "max_score"),
                decimal(exam, "reference_max"), text(exam, "practice_scoring"));
        return new ExamCheckFingerprint(mapper).calculate(codec.write(document), config, PINNED_REVISION, PINNED_REVISION);
    }

    /** Runs the product validator with an own topic quota limit. */
    static void validate(ObjectMapper mapper, JsonNode parts, int maxTopicQuotas) {
        ExamStructureValidator.validate(new ExamStructureCodec(mapper).read(parts), maxTopicQuotas);
    }

    /** The hash of {@code ExamService}, for a structure whose generated ids were replaced by their order of appearance. */
    static String structureHash(ObjectMapper mapper, JsonNode parts, JsonNode quotas) throws Exception {
        ExamStructureCodec codec = new ExamStructureCodec(mapper);
        ExamStructureDocument document = new ExamStructureDocument(codec.read(parts).parts(), codec.readQuotas(quotas));
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(codec.writeString(document).getBytes(StandardCharsets.UTF_8)));
    }

    /** The structure and its exam quotas as the codec writes them. */
    static JsonNode written(ObjectMapper mapper, JsonNode parts, JsonNode quotas) {
        ExamStructureCodec codec = new ExamStructureCodec(mapper);
        return codec.write(new ExamStructureDocument(codec.read(parts).parts(), codec.readQuotas(quotas)));
    }

    public static SubjectQuota answerQuotasOnly(SubjectQuota.AnswerQuotas quotas) {
        return new SubjectQuota(quotas, null);
    }

    public static GroupQuota flexibleSets(String id, int questions) {
        return new GroupQuota(id, GroupQuota.GroupKind.FLEXIBLE_SET, questions, null, null, null, null, null, List.of(),
                List.of(), null, null);
    }

    public static GroupQuota fixedSets(String id, int sets, int questionsPerSet) {
        return new GroupQuota(id, GroupQuota.GroupKind.SET, null, null, sets, questionsPerSet, null, null, List.of(),
                List.of(), null, null);
    }

    static JsonNode generate(ObjectMapper mapper, PaperSolverPort port, UUID examId, int version, JsonNode structure,
            long seed) {
        List<String> parts = new ArrayList<>();
        structure.path("parts").forEach(part -> parts.add(part.path("id").asText()));
        List<PaperSolverPort.Selection> selections = new ArrayList<>();
        structure.path("selections").forEach(each -> selections.add(new PaperSolverPort.Selection(
                each.path("partCode").asText(), texts(each.path("optionCodes")), texts(each.path("subjectCodes")))));
        return mapper.valueToTree(port.generate(examId, version, parts, selections, seed, Set.of()));
    }

    /** The LINEAR scale over the items of a graded paper; the RAW sum is in the graded response itself. */
    static JsonNode linearScore(ObjectMapper mapper, String kind, BigDecimal referenceMax, JsonNode graded) {
        UUID part = UUID.fromString("ba5e0000-0000-7000-8000-0000000000ff");
        List<ScoreAggregator.ItemInput> items = new ArrayList<>();
        for (JsonNode item : graded.path("items")) {
            items.add(new ScoreAggregator.ItemInput(UUID.fromString(item.path("questionId").asText()), part, null, null, null,
                    null, QuestionType.valueOf(item.path("type").asText()), 1, true, item.path("maxPoints").decimalValue(),
                    item.path("earnedPoints").decimalValue(), ItemOutcome.valueOf(item.path("outcome").asText()), Map.of()));
        }
        ScoreAggregator.PartInput only = new ScoreAggregator.PartInput(part, "ALL", "All", 1, PartState.CLOSED, null,
                items.size());
        return mapper.valueToTree(ScoreAggregator.aggregate(new ScoreAggregator.Input(kind, "LINEAR", referenceMax,
                List.of(only), items, List.of())).toResultJson());
    }

    /** {@code seed} null checks; a seed generates. */
    public static JsonNode solve(SolvePath path, CandidateSource source, Long seed) {
        PathResult result = new PaperSolver().solvePath(path, source,
                seed == null ? SolveMode.check() : SolveMode.generate(seed));
        ObjectNode out = new ObjectMapper().createObjectNode().put("status", String.valueOf(result.status()))
                .put("reason", result.reason() == null ? null : result.reason().name())
                .put("subject", result.subjectCode()).put("group", result.groupId());
        ArrayNode picks = out.putArray("picks");
        result.witness().forEach(subject -> subject.groups().forEach(group -> {
            ObjectNode each = picks.addObject().put("subject", subject.subjectCode()).put("group", group.groupId())
                    .put("resolved", subject.resolvedCount());
            ArrayNode questions = each.putArray("questions");
            group.picks().forEach(pick -> questions.add(pick.questionId()));
        }));
        return out;
    }

    private static List<String> texts(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(value -> values.add(value.asText()));
        return values;
    }

    private static String text(JsonNode node, String field) {
        return node.path(field).asText(null);
    }

    private static UUID uuid(JsonNode node, String field) {
        return node.hasNonNull(field) ? UUID.fromString(node.path(field).asText()) : null;
    }

    private static Integer integer(JsonNode node, String field) {
        return node.hasNonNull(field) ? Integer.valueOf(node.path(field).asInt()) : null;
    }

    private static BigDecimal decimal(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.path(field).decimalValue().stripTrailingZeros() : null;
    }
}
