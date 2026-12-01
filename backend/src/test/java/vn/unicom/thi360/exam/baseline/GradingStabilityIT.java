package vn.unicom.thi360.exam.baseline;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.MediaType;
import vn.unicom.thi360.identity.spi.Permissions;

/** The score of the fixed answer set on the paper of each seed. */
class GradingStabilityIT extends AbstractBaselineIT {
    /** Not the points of any frozen paper, so that the conversion itself shows in the recorded score. */
    private static final java.math.BigDecimal LINEAR_REFERENCE = new java.math.BigDecimal("1200");

    @ParameterizedTest(name = "{0}")
    @MethodSource("structures")
    void theFixedAnswersScoreTheSame(BaselineCorpus.Case each) throws Exception {
        JsonNode file = corpus(each.structureFile());
        String base = saveStructure(each);
        ObjectNode answers = answers(each.kind());
        ArrayNode seeds = mapper.createArrayNode();
        for (long seed : each.seeds()) {
            JsonNode preview = json(post(base + "/preview").with(asUser(Permissions.EXAM_VIEW))
                    .contentType(MediaType.APPLICATION_JSON).content(previewBody(mapper, file, seed)), 200);
            ObjectNode body = mapper.createObjectNode();
            body.set("answers", onPaper(answers, preview.path("paper").toString()));
            JsonNode graded = json(post(base + "/preview/" + preview.path("previewId").asText() + "/grade")
                    .with(asUser(Permissions.EXAM_VIEW)).contentType(MediaType.APPLICATION_JSON).content(body.toString()), 200);
            ObjectNode row = seeds.addObject().put("seed", seed);
            row.set("graded", graded);
            row.set("linear", BaselineAdapter.linearScore(mapper, each.kind(), LINEAR_REFERENCE, graded));
        }
        verify(BaselineGroup.GRADING, each.id(), seeds);
    }

    /** The answers of the frozen set, by question id. */
    private ObjectNode answers(String kind) {
        ObjectNode answers = mapper.createObjectNode();
        for (JsonNode rule : corpus("answers/" + kind + ".json").path("rules")) {
            String id = jdbc.queryForObject("SELECT id::text FROM questionbank.question WHERE code = ?", String.class,
                    rule.path("question").asText());
            answers.set(id, rule.path("answer"));
        }
        return answers;
    }

    /** Only the questions of the paper: an answer to another question is refused. */
    private ObjectNode onPaper(ObjectNode answers, String paper) {
        ObjectNode out = mapper.createObjectNode();
        answers.fieldNames().forEachRemaining(id -> {
            if (paper.contains(id)) {
                out.set(id, answers.path(id));
            }
        });
        return out;
    }
}
