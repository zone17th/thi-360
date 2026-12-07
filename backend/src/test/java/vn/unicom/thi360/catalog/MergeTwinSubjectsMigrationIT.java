package vn.unicom.thi360.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.redis.testcontainers.RedisContainer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import vn.unicom.thi360.shared.security.TestSecurity;

/**
 * UNI-3066: V202612071700 merges TIN, GDKTPL, CNCN, CNNN into INFORMATICS, ECON_LAW, TECH_INDUSTRY, TECH_AGRICULTURE.
 * Flyway migrates up to the version before it, rows that point at the old subjects go in (ids, codes, JSON),
 * then the migration and the devdata seeds run as they do on a real upgrade.
 */
@SpringBootTest
@ActiveProfiles({"api", "worker", "test"})
@Import({MergeTwinSubjectsMigrationIT.PreparedRows.class, TestSecurity.class})
class MergeTwinSubjectsMigrationIT {

    private static final String MERGE_VERSION = "202612071700";
    private static final String MERGE_SCRIPT = "db/migration/catalog/V202612071700__merge_twin_subjects.sql";

    private static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));
    private static final RedisContainer REDIS = new RedisContainer(DockerImageName.parse("redis:7-alpine"));

    private static final String SUBJECT = "00000000-0000-7000-8100-000000000002";
    private static final String COMBINATION = "00000000-0000-7000-8100-000000000007";
    private static final String KNOWLEDGE = "00000000-0000-7000-8100-000000000009";
    private static final String THPTQG = "00000000-0000-7000-8400-000000000107";

    private static final String TIN = "00000000-0000-7000-8200-000000000209";
    private static final String GDKTPL = "00000000-0000-7000-8200-000000000210";
    private static final String CNCN = "00000000-0000-7000-8200-000000000211";
    private static final String CNNN = "00000000-0000-7000-8200-000000000212";
    private static final String INFORMATICS = "00000000-0000-7000-8400-000000000215";
    private static final String ECON_LAW = "00000000-0000-7000-8400-000000000214";
    private static final String TECH_INDUSTRY = "00000000-0000-7000-8400-000000000216";
    private static final String TECH_AGRICULTURE = "00000000-0000-7000-8400-000000000217";
    private static final String TOAN = "00000000-0000-7000-8200-000000000201";
    private static final String VAN = "00000000-0000-7000-8200-000000000202";

    private static final String ROOT_OLD = "33066000-0000-4000-8000-000000000001";
    private static final String ROOT_BOTH = "33066000-0000-4000-8000-000000000002";
    private static final String COMBO_ITEM = "33066000-0000-4000-8000-000000000003";
    private static final String COMBO_VERSION = "33066000-0000-4000-8000-000000000004";
    private static final String COMBO_ITEM_2 = "33066000-0000-4000-8000-000000000005";
    private static final String COMBO_VERSION_2 = "33066000-0000-4000-8000-000000000006";
    private static final String EXAM_ID = "33066000-0000-4000-8000-000000000007";
    private static final String QUESTION_ID = "33066000-0000-4000-8000-000000000008";
    private static final String PRODUCT_ID = "33066000-0000-4000-8000-000000000009";
    private static final String ATTEMPT_ID = "33066000-0000-4000-8000-00000000000a";

    static {
        DB.start();
        REDIS.start();
    }

    @DynamicPropertySource
    static void dataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", DB::getJdbcUrl);
        registry.add("spring.datasource.username", DB::getUsername);
        registry.add("spring.datasource.password", DB::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
    }

    @TestConfiguration
    static class PreparedRows {
        @Bean
        FlywayMigrationStrategy migrateAroundTheMerge() {
            return flyway -> {
                migrateUpToBeforeMerge(flyway);
                JdbcTemplate db = new JdbcTemplate(flyway.getConfiguration().getDataSource());
                db.execute("""
                    INSERT INTO catalog.catalog_item (id, group_id, code, code_normalized, value, name_vi,
                                                      display_order, status, is_system, depth, path) VALUES
                    ('%1$s', '%3$s', 'KN3066_A', 'kn3066_a', 30661, 'Gốc gắn TIN', 0, 1, false, 1, '/%1$s/'),
                    ('%2$s', '%3$s', 'KN3066_B', 'kn3066_b', 30662, 'Gốc gắn cả hai', 0, 1, false, 1, '/%2$s/'),
                    ('%4$s', '%6$s', 'TH3066_A', 'th3066_a', 30663, 'Tổ hợp có cả hai', 0, 1, false, 1, '/%4$s/'),
                    ('%5$s', '%6$s', 'TH3066_B', 'th3066_b', 30664, 'Tổ hợp GDKTPL', 0, 1, false, 1, '/%5$s/')
                    """.formatted(ROOT_OLD, ROOT_BOTH, KNOWLEDGE, COMBO_ITEM, COMBO_ITEM_2, COMBINATION));
                db.execute("""
                    INSERT INTO catalog.catalog_item_ref (item_id, ref_item_id) VALUES
                    ('%s', '%s'), ('%s', '%s'), ('%s', '%s')
                    """.formatted(ROOT_OLD, TIN, ROOT_BOTH, TIN, ROOT_BOTH, INFORMATICS));
                db.execute("""
                    INSERT INTO catalog.combination_version (id, item_id, version_no, exam_item_id, is_current) VALUES
                    ('%s', '%s', 1, '%s', true), ('%s', '%s', 1, '%s', true)
                    """.formatted(COMBO_VERSION, COMBO_ITEM, THPTQG, COMBO_VERSION_2, COMBO_ITEM_2, THPTQG));
                db.execute("""
                    INSERT INTO catalog.combination_subject (combination_version_id, subject_item_id, position) VALUES
                    ('%1$s', '%3$s', 0), ('%1$s', '%4$s', 1), ('%1$s', '%5$s', 2),
                    ('%2$s', '%6$s', 0), ('%2$s', '%7$s', 1)
                    """.formatted(COMBO_VERSION, COMBO_VERSION_2, TOAN, TIN, INFORMATICS, GDKTPL, VAN));
                db.execute("""
                    INSERT INTO exam.exam (id, code, code_normalized, name, kind_item_id, scope, subject_item_id, timing)
                    VALUES ('%s', 'UNI3066-TIN', 'uni3066-tin', 'Bài Tin cũ', '%s', 'SUBJECT', '%s', 'SHARED')
                    """.formatted(EXAM_ID, THPTQG, TIN));
                db.update("INSERT INTO exam.exam_structure (exam_id, parts) VALUES (?::uuid, ?::jsonb)", EXAM_ID, """
                    [{"id": "p1", "name": "TIN", "sections": [
                        {"id": "s1", "subjectCode": "TIN", "subjectItemId": "%s"},
                        {"id": "s2", "subjectCode": "CNCN"}],
                      "chooseSubjects": ["TIN", "INFORMATICS", "VAN"]}]
                    """.formatted(TIN));
                db.execute("""
                    INSERT INTO exam.exam_block_ref (id, exam_id, block_id, part_id, subject_item_id)
                    VALUES ('33066000-0000-4000-8000-0000000000b1', '%s', 'b1', 'p1', '%s')
                    """.formatted(EXAM_ID, TIN));
                db.execute("""
                    INSERT INTO exam.exam_template (code, kind_code, scope, subject_code, timing, structure)
                    VALUES ('UNI3066-CNCN', 'THPTQG', 'SUBJECT', 'CNCN', 'SHARED', '{"subjectCode": "CNCN"}')
                    """);
                db.execute("""
                    INSERT INTO questionbank.question (id, code, type, subject_item_id)
                    VALUES ('%s', 'UNI3066-Q1', 'SINGLE_CHOICE', '%s')
                    """.formatted(QUESTION_ID, TIN));
                db.update("INSERT INTO questionbank.question_version (question_id, version_no, snapshot)"
                        + " VALUES (?::uuid, 1, ?::jsonb)", QUESTION_ID,
                        "{\"subjectItemId\": \"" + TIN + "\", \"body\": {\"text\": \"TIN\"}}");
                db.execute("""
                    INSERT INTO questionbank.question_source_revision (subject_item_id, revision) VALUES
                    ('%s', 5), ('%s', 3), ('%s', 2)
                    """.formatted(TIN, INFORMATICS, CNNN));
                db.update("""
                    INSERT INTO commerce.storefront_product (id, exam_id, code, code_normalized, version_no, sale_state,
                        name, search_text, kind_code, scope, scope_item_id, subject_item_ids, list_price_vnd,
                        attempts_granted, card, detail, projection_hash, published_at, updated_at)
                    VALUES (?::uuid, ?::uuid, 'UNI3066-TIN', 'uni3066-tin', 1, 'ON_SALE', 'Bài Tin cũ', 'bai tin cu',
                        'THPTQG', 'SUBJECT', ?::uuid, ARRAY[?::uuid, ?::uuid, ?::uuid], 0, 1,
                        ?::jsonb, '{}'::jsonb, 'h', now(), now())
                    """, PRODUCT_ID, EXAM_ID, TIN, TIN, INFORMATICS, VAN,
                        "{\"subjects\": [{\"code\": \"TIN\"}, {\"code\": \"INFORMATICS\"}], \"note\": \"TIN\"}");
                db.update("""
                    INSERT INTO attempt.attempt (id, user_id, exam_id, exam_version_no, entitlement_id, grant_id,
                        exam_name, exam_kind_code, scope, subject_item_id, timing, navigation_mode, seed,
                        generation_token, state, result_view, result)
                    VALUES (?::uuid, gen_random_uuid(), ?::uuid, 1, gen_random_uuid(), gen_random_uuid(),
                        'Bài Tin cũ', 'THPTQG', 'SUBJECT', ?::uuid, 'SHARED', 'FREE', 1, gen_random_uuid(),
                        'SCORED', 'SCORE', ?::jsonb)
                    """, ATTEMPT_ID, EXAM_ID, GDKTPL,
                        "{\"subjectBreakdowns\": {\"GDKTPL\": {\"score\": 1}}}");
                flyway.migrate();
            };
        }

        /** Every versioned migration that sorts before the merge, without the devdata seeds. */
        private static void migrateUpToBeforeMerge(Flyway flyway) {
            var base = Flyway.configure().configuration(flyway.getConfiguration()).locations("classpath:db/migration");
            MigrationVersion merge = MigrationVersion.fromVersion(MERGE_VERSION);
            MigrationVersion before = Arrays.stream(base.load().info().all())
                    .map(info -> info.getVersion())
                    .filter(Objects::nonNull)
                    .filter(version -> version.compareTo(merge) < 0)
                    .max(Comparator.naturalOrder())
                    .orElseThrow();
            base.target(before).load().migrate();
        }
    }

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void oldSubjectsAreGoneAndTheNewOnesStay() {
        assertThat(jdbc.queryForList(
                "SELECT code FROM catalog.catalog_item WHERE group_id = ?::uuid ORDER BY value", String.class, SUBJECT))
                .doesNotContain("TIN", "GDKTPL", "CNCN", "CNNN")
                .contains("INFORMATICS", "ECON_LAW", "TECH_INDUSTRY", "TECH_AGRICULTURE")
                .hasSize(14);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM catalog.catalog_item WHERE id IN (?::uuid, ?::uuid, ?::uuid, ?::uuid)",
                Integer.class, TIN, GDKTPL, CNCN, CNNN)).isZero();
    }

    @Test
    void knowledgeRootsFollowTheNewSubject() {
        assertThat(refs(ROOT_OLD)).containsExactly(INFORMATICS);
        assertThat(refs(ROOT_BOTH)).containsExactly(INFORMATICS);
    }

    @Test
    void combinationsKeepOneRowPerSubjectAndDensePositions() {
        assertThat(combination(COMBO_VERSION)).containsExactly(TOAN + "@0", INFORMATICS + "@1");
        assertThat(combination(COMBO_VERSION_2)).containsExactly(ECON_LAW + "@0", VAN + "@1");
    }

    @Test
    void examColumnsTemplateAndStructureJsonUseTheNewSubject() throws Exception {
        assertThat(jdbc.queryForObject("SELECT subject_item_id::text FROM exam.exam WHERE id = ?::uuid", String.class, EXAM_ID))
                .isEqualTo(INFORMATICS);
        assertThat(jdbc.queryForObject("SELECT subject_item_id::text FROM exam.exam_block_ref WHERE exam_id = ?::uuid",
                String.class, EXAM_ID)).isEqualTo(INFORMATICS);

        JsonNode part = json("SELECT parts::text FROM exam.exam_structure WHERE exam_id = ?::uuid", EXAM_ID).get(0);
        assertThat(part.path("name").asText()).as("not under a subject key").isEqualTo("TIN");
        assertThat(part.at("/sections/0/subjectCode").asText()).isEqualTo("INFORMATICS");
        assertThat(part.at("/sections/0/subjectItemId").asText()).isEqualTo(INFORMATICS);
        assertThat(part.at("/sections/1/subjectCode").asText()).isEqualTo("TECH_INDUSTRY");
        assertThat(objectMapper.convertValue(part.path("chooseSubjects"), List.class))
                .containsExactly("INFORMATICS", "VAN");

        assertThat(jdbc.queryForObject("SELECT subject_code FROM exam.exam_template WHERE code = 'UNI3066-CNCN'", String.class))
                .isEqualTo("TECH_INDUSTRY");
        assertThat(json("SELECT structure::text FROM exam.exam_template WHERE code = ?", "UNI3066-CNCN")
                .path("subjectCode").asText()).isEqualTo("TECH_INDUSTRY");
    }

    @Test
    void questionsSnapshotsAndSourceRevisionsMove() throws Exception {
        assertThat(jdbc.queryForObject("SELECT subject_item_id::text FROM questionbank.question WHERE id = ?::uuid",
                String.class, QUESTION_ID)).isEqualTo(INFORMATICS);
        JsonNode snapshot = json("SELECT snapshot::text FROM questionbank.question_version WHERE question_id = ?::uuid",
                QUESTION_ID);
        assertThat(snapshot.path("subjectItemId").asText()).isEqualTo(INFORMATICS);
        assertThat(snapshot.at("/body/text").asText()).isEqualTo("TIN");

        // Above both merged revisions (5 and 3 -> 6; 2 -> 3); devdata question seeds that run after the migration
        // may raise them further.
        assertThat(revision(INFORMATICS)).isGreaterThanOrEqualTo(6L);
        assertThat(revision(TECH_AGRICULTURE)).isGreaterThanOrEqualTo(3L);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM questionbank.question_source_revision"
                + " WHERE subject_item_id IN (?::uuid, ?::uuid, ?::uuid, ?::uuid)", Integer.class, TIN, GDKTPL, CNCN, CNNN))
                .isZero();
    }

    @Test
    void storefrontAndAttemptsMove() throws Exception {
        assertThat(jdbc.queryForObject("SELECT scope_item_id::text FROM commerce.storefront_product WHERE id = ?::uuid",
                String.class, PRODUCT_ID)).isEqualTo(INFORMATICS);
        assertThat(jdbc.queryForObject("SELECT array_to_string(subject_item_ids, ',') FROM commerce.storefront_product"
                + " WHERE id = ?::uuid", String.class, PRODUCT_ID)).isEqualTo(INFORMATICS + "," + VAN);
        JsonNode card = json("SELECT card::text FROM commerce.storefront_product WHERE id = ?::uuid", PRODUCT_ID);
        assertThat(card.at("/subjects/0/code").asText()).isEqualTo("INFORMATICS");
        assertThat(card.at("/subjects/1/code").asText()).isEqualTo("INFORMATICS");
        assertThat(card.path("note").asText()).isEqualTo("TIN");

        assertThat(jdbc.queryForObject("SELECT subject_item_id::text FROM attempt.attempt WHERE id = ?::uuid",
                String.class, ATTEMPT_ID)).isEqualTo(ECON_LAW);
        JsonNode result = json("SELECT result::text FROM attempt.attempt WHERE id = ?::uuid", ATTEMPT_ID);
        assertThat(result.path("subjectBreakdowns").has("ECON_LAW")).isTrue();
        assertThat(result.path("subjectBreakdowns").has("GDKTPL")).isFalse();
    }

    @Test
    void runningTheMigrationAgainChangesNothing() throws Exception {
        String before = fingerprint();
        try (var in = new ClassPathResource(MERGE_SCRIPT).getInputStream()) {
            jdbc.execute(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
        assertThat(fingerprint()).isEqualTo(before);
    }

    private List<String> refs(String itemId) {
        return jdbc.queryForList("SELECT ref_item_id::text FROM catalog.catalog_item_ref WHERE item_id = ?::uuid"
                + " ORDER BY ref_item_id", String.class, itemId);
    }

    private List<String> combination(String versionId) {
        return jdbc.queryForList("SELECT subject_item_id::text || '@' || position FROM catalog.combination_subject"
                + " WHERE combination_version_id = ?::uuid ORDER BY position", String.class, versionId);
    }

    private Long revision(String subjectId) {
        return jdbc.queryForObject("SELECT revision FROM questionbank.question_source_revision"
                + " WHERE subject_item_id = ?::uuid", Long.class, subjectId);
    }

    private JsonNode json(String sql, Object arg) throws Exception {
        return objectMapper.readTree(jdbc.queryForObject(sql, String.class, arg));
    }

    private String fingerprint() {
        return String.join("\n", jdbc.queryForList("""
                SELECT 'item|' || id || '|' || code FROM catalog.catalog_item WHERE group_id = '%s'
                UNION ALL SELECT 'ref|' || item_id || '|' || ref_item_id FROM catalog.catalog_item_ref
                UNION ALL SELECT 'comb|' || combination_version_id || '|' || subject_item_id || '|' || position
                    FROM catalog.combination_subject
                UNION ALL SELECT 'rev|' || subject_item_id || '|' || revision FROM questionbank.question_source_revision
                UNION ALL SELECT 'parts|' || exam_id || '|' || parts::text FROM exam.exam_structure
                UNION ALL SELECT 'card|' || id || '|' || card::text || '|' || array_to_string(subject_item_ids, ',')
                    FROM commerce.storefront_product
                ORDER BY 1
                """.formatted(SUBJECT), String.class));
    }
}
