package vn.unicom.thi360.exam;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.RequestBuilder;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.exam.application.DefaultExamChecker;
import vn.unicom.thi360.exam.application.ExamChecker;
import vn.unicom.thi360.identity.spi.Permissions;

/**
 * UNI-3047: a check reads the catalog once per phase, never across the commit between them. A MAPID node committed
 * after the evaluation and before the completion transaction must reach the section states POST check returns, as it
 * reaches GET structure (the first fix kept the evaluation's reads for the completion: POST said CHECKED, GET said
 * NEEDS_CHECK).
 */
@Import(ExamCheckCatalogCommitIT.CommitAfterEvaluation.class)
class ExamCheckCatalogCommitIT extends AbstractIntegrationTest {
    private static final UUID PHYSICS = UUID.fromString("00000000-0000-7000-8200-000000000204");

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ObjectMapper mapper;
    @Autowired private CatalogEdit edit;

    /** A child of {@code root}, committed once the check of {@code exam} has been evaluated. */
    static final class CatalogEdit {
        volatile UUID exam;
        volatile UUID root;
        final UUID child = UUID.randomUUID();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class CommitAfterEvaluation {
        @Bean
        CatalogEdit catalogEdit() {
            return new CatalogEdit();
        }

        @Bean
        @Primary
        ExamChecker committingAfterEvaluation(DefaultExamChecker checker, CatalogEdit edit, JdbcTemplate jdbc) {
            return (snapshot, deadline, budget, scope) -> {
                ExamChecker.Evaluation evaluation = checker.check(snapshot, deadline, budget, scope);
                if (snapshot.exam().getId().equals(edit.exam)) {
                    jdbc.update("""
                            INSERT INTO catalog.catalog_item (id, group_id, code, code_normalized, value, name_vi,
                                display_order, status, is_system, parent_id, depth, path)
                            SELECT ?, p.group_id, 'UNI3047-CHILD', 'uni3047-child',
                                (SELECT max(c.value) + 1 FROM catalog.catalog_item c WHERE c.group_id = p.group_id),
                                'Nút thêm giữa lúc kiểm', 0, 1, false, p.id, p.depth + 1, p.path || ? || '/'
                            FROM catalog.catalog_item p WHERE p.id = ?
                            """, edit.child, edit.child.toString(), edit.root);
                }
                return evaluation;
            };
        }
    }

    @Test
    void sectionStatesOfACheckSeeTheCatalogCommittedBeforeItsCompletion() throws Exception {
        edit.root = jdbc.queryForObject("""
                SELECT root.id FROM questionbank.question q
                JOIN questionbank.question_knowledge qk ON qk.question_id = q.id
                JOIN catalog.catalog_item k ON k.id = qk.knowledge_item_id
                JOIN catalog.catalog_item root ON root.group_id = k.group_id AND root.depth = 1
                    AND k.path LIKE root.path || '%'
                WHERE q.subject_item_id = ? AND q.parent_id IS NULL AND q.code LIKE 'SEED-%'
                    AND root.status = 1 ORDER BY q.code, root.id LIMIT 1
                """, UUID.class, PHYSICS);
        edit.exam = UUID.randomUUID();
        String url = "/api/v1/admin/exams/" + edit.exam;
        jdbc.update("INSERT INTO exam.exam (id,code,code_normalized,name,scope,timing,question_count,duration_minutes) "
                + "VALUES (?,?,?,'Catalog commit','FULL','SHARED',1,60)", edit.exam, edit.exam.toString(),
                edit.exam.toString());
        jdbc.update("INSERT INTO exam.exam_structure (exam_id,parts,structure_hash) VALUES (?,?::jsonb,'commit')",
                edit.exam, """
                {"parts":[{"id":"p","name":"Part","questionCount":1,"sections":[
                  {"id":"physics","subjectCode":"LY","questionCount":1,"mapidMode":"MATRIX",
                    "mapidRules":[{"id":"src","type":"SOURCE","groupId":"bp","nodeIds":["%s"]}],
                    "blocks":[{"id":"bp","questionType":"SINGLE_CHOICE","questionCount":1}]}]}]}
                """.formatted(edit.root));
        jdbc.update("INSERT INTO exam.exam_block_ref(id,exam_id,block_id,part_id,section_id,subject_item_id) "
                + "VALUES (?,?,?,?,?,?)", UUID.randomUUID(), edit.exam, "bp", "p", "physics", PHYSICS);
        try {
            JsonNode check = body(post(url + "/check").with(asUser(Permissions.EXAM_MODIFY)));
            JsonNode structure = body(get(url + "/structure").with(asUser(Permissions.EXAM_VIEW)));

            assertThat(jdbc.queryForObject("SELECT count(*) FROM catalog.catalog_item WHERE id = ?", Integer.class,
                    edit.child)).as("node committed during the check").isEqualTo(1);
            assertThat(check.path("status").asText()).isEqualTo("VALID");
            assertThat(structure.path("sectionStates").get(0).path("state").asText()).isEqualTo("NEEDS_CHECK");
            assertThat(check.path("sectionStates")).isEqualTo(structure.path("sectionStates"));
        } finally {
            jdbc.update("DELETE FROM exam.exam WHERE id = ?", edit.exam);
            jdbc.update("DELETE FROM catalog.catalog_item WHERE id = ?", edit.child);
        }
    }

    private JsonNode body(RequestBuilder request) throws Exception {
        return mapper.readTree(mockMvc.perform(request).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
    }
}
