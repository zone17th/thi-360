package vn.unicom.thi360.exam.domain.scoring;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.LinkedHashMap;
import java.util.Map;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.spi.PublishedExamPort;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;

/**
 * Bản chụp biểu điểm trong {@code exam_version.config->'scoring'} (UNI-3061): biểu điểm như đã soạn, quy tắc hiệu
 * lực theo mã nhóm, nhãn nguồn theo mã nhóm và thiết lập làm tròn/band. Xem trước, sinh đề và chấm thật đọc cùng bản
 * chụp này.
 */
public final class ScoringSnapshot {

    private ScoringSnapshot() {
    }

    public static ObjectNode write(ObjectMapper mapper, ExamStructureDocument doc, ExamScoringSheet sheet) {
        ScoringEvaluation.Result result = ScoringEvaluation.evaluate(doc, sheet);
        Map<String, String> labels = new LinkedHashMap<>();
        for (ScoringEvaluation.Evaluated position : result.positions()) {
            if (position.basis() != null) labels.put(position.position().blockId(), position.basis().name());
        }
        ObjectNode node = mapper.createObjectNode();
        node.set("sheet", mapper.valueToTree(sheet));
        node.set("rules", mapper.valueToTree(result.rulesByBlock()));
        node.set("labels", mapper.valueToTree(labels));
        node.set("settings", mapper.valueToTree(sheet.settings()));
        return node;
    }

    public static PublishedExamPort.PublishedScoring read(ObjectMapper mapper, JsonNode scoring) {
        Map<String, ScoringRule> rules = new LinkedHashMap<>();
        JsonNode rulesNode = scoring.path("rules");
        rulesNode.fieldNames().forEachRemaining(blockId -> rules.put(blockId,
                mapper.convertValue(rulesNode.get(blockId), ScoringRule.class)));
        ScoringSettings settings = scoring.hasNonNull("settings")
                ? mapper.convertValue(scoring.get("settings"), ScoringSettings.class) : ScoringSettings.defaults();
        return new PublishedExamPort.PublishedScoring(rules, settings);
    }

    public static Map<String, String> labels(JsonNode scoring) {
        Map<String, String> labels = new LinkedHashMap<>();
        JsonNode node = scoring.path("labels");
        node.fieldNames().forEachRemaining(blockId -> labels.put(blockId, node.get(blockId).asText()));
        return labels;
    }
}
