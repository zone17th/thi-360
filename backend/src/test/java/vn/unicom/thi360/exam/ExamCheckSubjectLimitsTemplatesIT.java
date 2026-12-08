package vn.unicom.thi360.exam;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import vn.unicom.thi360.identity.spi.Permissions;

/**
 * CR-4 AC-6: every active standard template of HSA and QDA (FULL, PART, SUBJECT) loads into an exam that the two
 * R-12 rules accept. Sections sit in {@code sections}, {@code subjectPool} and {@code options[].sections}; the
 * review templates are not standard exams and are left out.
 */
class ExamCheckSubjectLimitsTemplatesIT extends AbstractSubjectLimitsIT {

    @Test
    void everyActiveStandardTemplateComplies() throws Exception {
        List<Map<String, Object>> templates = jdbc.queryForList("SELECT code, kind_code, scope, part_code, subject_code "
                + "FROM exam.exam_template WHERE kind_code IN ('HSA', 'QDA') AND active AND build_mode = 'STANDARD' "
                + "ORDER BY code");
        assertThat(templates).as("HSA and QDA standard templates").hasSizeGreaterThanOrEqualTo(18);
        List<String> failures = new ArrayList<>();
        boolean pool = false;
        boolean options = false;
        boolean sections = false;
        int scienceSections = 0;
        for (Map<String, Object> template : templates) {
            String code = (String) template.get("code");
            String base = create((String) template.get("kind_code"), (String) template.get("scope"),
                    (String) template.get("part_code"), (String) template.get("subject_code"), null);
            JsonNode before = structure(base);
            json(post(base + "/structure/template").with(asUser(Permissions.EXAM_MODIFY))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(mapper.createObjectNode().put("templateCode", code).put("confirmReplace", true)
                            .put("expectedRevision", before.path("revision").asLong()).toString()), 200);
            JsonNode loaded = structure(base);
            for (JsonNode part : loaded.path("parts")) {
                sections |= part.path("sections").size() > 0;
                pool |= part.path("subjectPool").size() > 0;
                for (JsonNode option : part.path("options")) options |= option.path("sections").size() > 0;
            }
            scienceSections += countScience(loaded);
            JsonNode result = check(base);
            List<String> limited = codes(result).stream().filter(c -> SET_CODE.equals(c) || SHORT_CODE.equals(c)).toList();
            if (!limited.isEmpty()) {
                failures.add(code + " -> " + issues(result).stream()
                        .filter(item -> limited.contains(item.path("code").asText()))
                        .map(item -> item.path("code").asText() + "@" + item.path("subjectCode").asText()).toList());
            }
        }
        assertThat(failures).as("templates that break the R-12 rules").isEmpty();
        assertThat(scienceSections).as("science sections the rules looked at").isPositive();
        assertThat(sections && pool && options).as("sections, subjectPool and options[].sections were all exercised").isTrue();
    }

    /**
     * UNI-1769: editing set counts or removing short-answer rows in {@code subjectPool} (QDA) or
     * {@code options[].sections} (HSA) no longer emits R-12 template limit errors.
     */
    @Test
    void subjectPoolAndOptionSectionsAllowEditingBeyondOldTemplateLimits() throws Exception {
        String qda = loadFullTemplate("QDA");
        JsonNode qdaBefore = structure(qda);
        ObjectNode qdaDoc = qdaBefore.deepCopy();
        ObjectNode pool = sectionIn(qdaDoc, "LY", "subjectPool");
        setShape(pool, 3, 3);
        save(qda, qdaBefore, qdaDoc);
        assertThat(codes(check(qda))).doesNotContain(SET_CODE, SHORT_CODE);

        String hsa = loadFullTemplate("HSA");
        JsonNode hsaBefore = structure(hsa);
        ObjectNode hsaDoc = hsaBefore.deepCopy();
        ObjectNode option = sectionIn(hsaDoc, "HOA", "options");
        dropShortAnswer(option);
        save(hsa, hsaBefore, hsaDoc);
        assertThat(codes(check(hsa))).doesNotContain(SET_CODE, SHORT_CODE);
    }

    /** A template's first standard FULL exam of the kind, loaded; returns its URL. */
    private String loadFullTemplate(String kind) throws Exception {
        String code = jdbc.queryForObject("SELECT code FROM exam.exam_template WHERE kind_code = ? AND scope = 'FULL' AND active "
                + "AND build_mode = 'STANDARD' ORDER BY code LIMIT 1", String.class, kind);
        String base = create(kind, "FULL", null, null, null);
        JsonNode before = structure(base);
        json(post(base + "/structure/template").with(asUser(Permissions.EXAM_MODIFY))
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.createObjectNode().put("templateCode", code).put("confirmReplace", true)
                        .put("expectedRevision", before.path("revision").asLong()).toString()), 200);
        return base;
    }

    /** The first section of the subject inside {@code parts[].<array>[]}, with an option's sections read as {@code options}. */
    private static ObjectNode sectionIn(JsonNode structure, String subjectCode, String array) {
        for (JsonNode part : structure.path("parts")) {
            if ("options".equals(array)) {
                for (JsonNode option : part.path("options")) {
                    for (JsonNode section : option.path("sections")) {
                        if (subjectCode.equals(section.path("subjectCode").asText())) return (ObjectNode) section;
                    }
                }
            } else {
                for (JsonNode section : part.path(array)) {
                    if (subjectCode.equals(section.path("subjectCode").asText())) return (ObjectNode) section;
                }
            }
        }
        throw new AssertionError("no " + subjectCode + " section in " + array);
    }

    private static int countScience(JsonNode node) {
        int count = 0;
        if (node.isObject()) {
            String subject = node.path("subjectCode").asText();
            if (node.has("blocks") && List.of("LY", "HOA", "SINH", "SU", "DIA").contains(subject)) count++;
            for (var it = node.elements(); it.hasNext();) count += countScience(it.next());
        } else if (node.isArray()) {
            for (JsonNode child : node) count += countScience(child);
        }
        return count;
    }
}
