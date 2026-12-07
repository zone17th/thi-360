package vn.unicom.thi360.exam.application;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;

/**
 * The parts of a PART exam in a version config (UNI-3060). A config stores {@code partCodes} only when the exam has
 * more than one part, so every version published with one part keeps the exact config it had: its single part stays
 * in {@code partCode}.
 */
final class ExamPartCodes {

    private ExamPartCodes() {
    }

    /** SQL merged into a version config built from {@code exam.exam} aliased {@code alias}. */
    static String configSql(String alias) {
        return "(CASE WHEN cardinality(" + alias + ".part_codes) > 1 THEN jsonb_build_object('partCodes', to_jsonb("
                + alias + ".part_codes)) ELSE '{}'::jsonb END)";
    }

    static List<String> fromConfig(JsonNode config) {
        JsonNode many = config.path("partCodes");
        if (many.isArray() && !many.isEmpty()) {
            List<String> codes = new ArrayList<>();
            many.forEach(code -> codes.add(code.asText()));
            return List.copyOf(codes);
        }
        JsonNode one = config.path("partCode");
        return one.isNull() || one.isMissingNode() ? List.of() : List.of(one.asText());
    }
}
