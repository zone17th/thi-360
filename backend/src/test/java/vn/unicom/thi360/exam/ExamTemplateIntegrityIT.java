package vn.unicom.thi360.exam;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.unicom.thi360.AbstractIntegrationTest;

class ExamTemplateIntegrityIT extends AbstractIntegrationTest {
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ObjectMapper mapper;

    @Test
    void exactlyOneDefaultForEachTemplateKey() {
        var invalid = jdbc.queryForList("""
                select kind_code, scope, part_code, subject_code, build_mode,
                       count(*) filter (where is_default) as defaults
                from exam.exam_template
                group by kind_code, scope, part_code, subject_code, build_mode
                having count(*) filter (where is_default) <> 1
                """);
        assertThat(jdbc.queryForObject("select count(*) from exam.exam_template", Integer.class))
                .isPositive();
        assertThat(invalid).as("template keys without exactly one default").isEmpty();
    }

    @Test
    void allTemplateTagsExistAndRemovedTaskTypeIsAbsent() throws Exception {
        Set<String> tags = new HashSet<>(jdbc.queryForList("""
                select i.code from catalog.catalog_item i
                join catalog.catalog_group g on g.id = i.group_id
                where g.code = 'QUESTION_TAG'
                """, String.class));
        assertThat(tags).as("seeded question tags").isNotEmpty();
        var templates = jdbc.queryForList("select code, structure::text as document from exam.exam_template");
        assertThat(templates).isNotEmpty();
        for (var template : templates) {
            inspect(mapper.readTree((String) template.get("document")), (String) template.get("code"), tags);
        }
    }

    @Test
    void partAndSectionIdsArePresentAndUniqueWithinEachTemplate() throws Exception {
        var templates = jdbc.queryForList("select code, structure::text as document from exam.exam_template");
        assertThat(templates).isNotEmpty();
        for (var template : templates) {
            String code = (String) template.get("code");
            JsonNode document = mapper.readTree((String) template.get("document"));
            assertThat(document.path("parts").isArray()).as("%s parts", code).isTrue();
            assertIds(document, code, new HashSet<>());
        }
    }

    /** UNI-1759 (redo 08/12) + UNI-1760/1761: row-list templates of every exam kind and SP2E/SPT/THPTQG/H-SCA carry no default row conditions. */
    @Test
    void allRowTemplatesCarryNoDefaultConditions() {
        Integer conditioned = jdbc.queryForObject("""
                select count(*) from exam.exam_template t
                cross join lateral jsonb_array_elements(t.structure->'parts') part
                cross join lateral (
                    select s from jsonb_array_elements(coalesce(part->'sections', '[]'::jsonb)) s
                    union all select s from jsonb_array_elements(coalesce(part->'subjectPool', '[]'::jsonb)) s
                    union all select s from jsonb_array_elements(coalesce(part->'options', '[]'::jsonb)) o,
                        jsonb_array_elements(coalesce(o->'sections', '[]'::jsonb)) s) section(s)
                cross join lateral jsonb_array_elements(coalesce(section.s->'blocks', '[]'::jsonb)) block
                where t.build_mode = 'STANDARD'
                  and (
                      (t.kind_code in ('HSA', 'QDA', 'BCA') and section.s->>'subjectCode' in ('VAN', 'ANH'))
                      or t.kind_code in ('SP2E', 'SPT', 'THPTQG', 'HSCA', 'VSAT')
                  )
                  and (
                       (jsonb_typeof(block->'tagCodes') = 'array' and jsonb_array_length(block->'tagCodes') > 0)
                       or (block ? 'matrix' and jsonb_typeof(block->'matrix') <> 'null')
                       or (block ? 'knowledgeScope' and jsonb_typeof(block->'knowledgeScope') <> 'null')
                       or (jsonb_typeof(block->'topicQuotas') = 'array' and jsonb_array_length(block->'topicQuotas') > 0)
                       or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(block->'slots') = 'array'
                                  then block->'slots' else '[]'::jsonb end) slot
                                  where (jsonb_typeof(slot->'tagCodes') = 'array' and jsonb_array_length(slot->'tagCodes') > 0)
                                     or (slot ? 'knowledgeScope' and jsonb_typeof(slot->'knowledgeScope') <> 'null')))
                """, Integer.class);
        assertThat(conditioned).as("default conditions on ROWS template blocks across all kinds").isZero();
        Integer matrixUntouched = jdbc.queryForObject("""
                select count(*) from exam.exam_template t,
                    jsonb_array_elements(t.structure->'parts') part,
                    jsonb_array_elements(coalesce(part->'sections', '[]'::jsonb)) section,
                    jsonb_array_elements(coalesce(section->'blocks', '[]'::jsonb)) block
                where t.kind_code = 'BCA' and section->>'subjectCode' = 'SU'
                  and jsonb_array_length(coalesce(block->'tagCodes', '[]'::jsonb)) > 0
                """, Integer.class);
        assertThat(matrixUntouched).as("matrix form BCA:SU keeps its set-source tag").isPositive();
    }

    private void assertIds(JsonNode node, String code, Set<String> ids) {
        if (node.isObject()) {
            node.fields().forEachRemaining(field -> {
                if (Set.of("parts", "sections", "subjectPool").contains(field.getKey())
                        && field.getValue().isArray()) {
                    for (JsonNode child : field.getValue()) {
                        assertThat(child.path("id").isTextual()).as("%s %s id", code, field.getKey()).isTrue();
                        String id = child.path("id").asText();
                        assertThat(id).as("%s %s id", code, field.getKey()).isNotBlank();
                        assertThat(ids.add(id)).as("%s duplicate part/section id %s", code, id).isTrue();
                    }
                }
                assertIds(field.getValue(), code, ids);
            });
        } else if (node.isArray()) {
            node.forEach(child -> assertIds(child, code, ids));
        }
    }

    private void inspect(JsonNode node, String code, Set<String> tags) {
        if (node.isObject()) {
            assertThat(node.has("taskTypeCode")).as("%s contains removed taskTypeCode", code).isFalse();
            JsonNode referenced = node.get("tagCodes");
            if (referenced != null && !referenced.isNull()) {
                assertThat(referenced.isArray()).as("%s tagCodes", code).isTrue();
                referenced.forEach(tag -> assertThat(tags).as("%s tag %s", code, tag.asText())
                        .contains(tag.asText()));
            }
            node.elements().forEachRemaining(child -> inspect(child, code, tags));
        } else if (node.isArray()) {
            node.forEach(child -> inspect(child, code, tags));
        }
    }
}
