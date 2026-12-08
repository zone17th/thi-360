package vn.unicom.thi360.exam;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DelegatingDataSource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.exam.tsa.TsaSourceFixture;
import vn.unicom.thi360.exam.tsa.TsaStructureFixtures;
import vn.unicom.thi360.identity.spi.Permissions;

/**
 * UNI-3043: a TSA FULL exam made from its template on the whole MAPID tree (6.515 nodes), as on the demo. No SQL
 * statement of a structure read, a latest-check read or a check reads the catalog once per node (base: one statement
 * read the whole group again for every item, tens of millions of rows), and the two reads read no question (no solver
 * run). Rows are counted per statement: the planner may answer every small lookup with a scan of the whole table, so
 * the total of a call follows the plan, while a statement of linear cost stays within a few passes of the table.
 */
@Import(ExamCheckReadCostIT.StatementReads.class)
class ExamCheckReadCostIT extends AbstractIntegrationTest {
    private static final UUID KNOWLEDGE = UUID.fromString("00000000-0000-7000-8100-000000000009");

    /**
     * Keeps the most rows of catalog.catalog_item one statement read, counted on the statement's own connection, and
     * how many times each statement text that reads that table ran.
     */
    @TestConfiguration
    static class StatementReads {
        private static final Pattern CATALOG_ITEM = Pattern.compile("catalog\\.catalog_item\\b");
        static volatile boolean measuring;
        static final AtomicLong MOST = new AtomicLong();
        static final Map<String, Integer> CATALOG_STATEMENTS = new ConcurrentHashMap<>();

        @Bean
        static BeanPostProcessor statementReads() {
            return new BeanPostProcessor() {
                @Override
                public Object postProcessAfterInitialization(Object bean, String name) {
                    if (!(bean instanceof DataSource dataSource)) return bean;
                    return new DelegatingDataSource(dataSource) {
                        @Override
                        public Connection getConnection() throws SQLException {
                            Connection real = super.getConnection();
                            return proxy(Connection.class, (method, args) -> {
                                Object value = method.invoke(real, args);
                                if (method.getName().equals("prepareStatement")) {
                                    return measured(PreparedStatement.class, (PreparedStatement) value, real,
                                            (String) args[0]);
                                }
                                return method.getName().equals("createStatement")
                                        ? measured(Statement.class, (Statement) value, real, null) : value;
                            });
                        }
                    };
                }
            };
        }

        private static <T extends Statement> T measured(Class<T> type, T statement, Connection connection, String prepared) {
            return proxy(type, (method, args) -> {
                if (!measuring || !method.getName().startsWith("execute")) return method.invoke(statement, args);
                String sql = prepared != null ? prepared
                        : args != null && args.length > 0 && args[0] instanceof String text ? text : "";
                if (CATALOG_ITEM.matcher(sql).find()) CATALOG_STATEMENTS.merge(sql, 1, Integer::sum);
                long before = rowsRead(connection);
                Object value = method.invoke(statement, args);
                MOST.accumulateAndGet(rowsRead(connection) - before, Math::max);
                return value;
            });
        }

        private static long rowsRead(Connection connection) throws SQLException {
            try (Statement statement = connection.createStatement();
                    ResultSet rows = statement.executeQuery(rowsReadSql("catalog.catalog_item"))) {
                rows.next();
                return rows.getLong(1);
            }
        }

        private interface Call {
            Object invoke(Method method, Object[] args) throws Exception;
        }

        private static <T> T proxy(Class<T> type, Call call) {
            return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, (self, method, args) -> {
                try {
                    return call.invoke(method, args);
                } catch (InvocationTargetException e) {
                    throw e.getCause();
                }
            }));
        }
    }

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ObjectMapper mapper;
    @Autowired private jakarta.persistence.EntityManager entityManager;

    @Test
    @Transactional
    void noStatementReadsTheCatalogOncePerNode() throws Exception {
        String base = "/api/v1/admin/exams/" + tsaFullOnWholeTree();
        long table = jdbc.queryForObject("SELECT count(*) FROM catalog.catalog_item", Long.class);

        long[] structure = reads(get(base + "/structure"), Permissions.EXAM_VIEW);
        long[] check = reads(post(base + "/check").contentType(MediaType.APPLICATION_JSON).content("{}"),
                Permissions.EXAM_MODIFY);
        long[] latest = reads(get(base + "/check"), Permissions.EXAM_VIEW);

        assertThat(structure[0]).as("GET structure, one statement; catalog of %d rows", table).isLessThan(50 * table);
        assertThat(latest[0]).as("GET check, one statement; catalog of %d rows", table).isLessThan(50 * table);
        assertThat(check[0]).as("POST check, one statement; catalog of %d rows", table).isLessThan(50 * table);
        assertThat(structure[1]).as("GET structure reads no question").isZero();
        assertThat(latest[1]).as("GET check reads no question").isZero();
        assertThat(check[1]).as("POST check reads the question source").isPositive();
    }

    /**
     * UNI-3047: each phase of the check (evaluation, then the completion transaction) reads the catalog once: one listing
     * per group it needs, one read per item. Base re-read it for every path, unit and rule that asked (166 statements
     * here, the KNOWLEDGE listing 56 times; on the demo data ~500 times and an item by id ~200 times per check). Two
     * phases, each bounded by the same per-group/per-item reads plus the section-state lookups of the completion.
     */
    @Test
    @Transactional
    void aCheckReadsTheCatalogOncePerPhase() throws Exception {
        String base = "/api/v1/admin/exams/" + tsaFullOnWholeTree();

        reads(post(base + "/check").contentType(MediaType.APPLICATION_JSON).content("{}"), Permissions.EXAM_MODIFY);

        Map<String, Integer> statements = Map.copyOf(StatementReads.CATALOG_STATEMENTS);
        assertThat(statements.values().stream().mapToInt(Integer::intValue).sum())
                .as("statements reading catalog.catalog_item during POST check: %s", statements)
                .isBetween(1, 60);
    }

    /** The demo-sized bank (24.000 questions) on top: both reads stay under 2 s and the check under 15 s (spec mục 9). */
    @Test
    @Tag("perf")
    @Transactional
    void structureAndCheckStayFastOnDemoSizedData() throws Exception {
        String base = "/api/v1/admin/exams/" + tsaFullOnWholeTree();
        List<UUID> roots = jdbc.queryForList("SELECT id FROM questionbank.question WHERE parent_id IS NULL"
                + " AND deleted_at IS NULL AND code LIKE 'SEED-TSA-%'", UUID.class);
        new TsaSourceFixture(jdbc, mapper, "READCOST").cloneQuestions(roots, 40);

        long structure = p50(get(base + "/structure"), Permissions.EXAM_VIEW);
        long started = System.nanoTime();
        call(post(base + "/check").contentType(MediaType.APPLICATION_JSON).content("{}"), Permissions.EXAM_MODIFY);
        long check = (System.nanoTime() - started) / 1_000_000;
        long latest = p50(get(base + "/check"), Permissions.EXAM_VIEW);
        System.out.println("PERF exam-read structure p50 ms=" + structure + " check ms=" + check + " latest p50 ms=" + latest);

        assertThat(structure).isLessThan(2_000L);
        assertThat(latest).isLessThan(2_000L);
        assertThat(check).isLessThan(15_000L);
    }

    private long p50(MockHttpServletRequestBuilder request, String permission) throws Exception {
        call(request, permission);
        long[] ms = new long[5];
        for (int i = 0; i < ms.length; i++) {
            long started = System.nanoTime();
            call(request, permission);
            ms[i] = (System.nanoTime() - started) / 1_000_000;
        }
        Arrays.sort(ms);
        return ms[ms.length / 2];
    }

    /** {most rows of the catalog one statement read, rows of questions read} during the call. */
    private long[] reads(MockHttpServletRequestBuilder request, String permission) throws Exception {
        long questions = jdbc.queryForObject(rowsReadSql("questionbank.question"), Long.class);
        StatementReads.MOST.set(0);
        StatementReads.CATALOG_STATEMENTS.clear();
        StatementReads.measuring = true;
        try {
            call(request, permission);
        } finally {
            StatementReads.measuring = false;
        }
        return new long[] {StatementReads.MOST.get(),
                jdbc.queryForObject(rowsReadSql("questionbank.question"), Long.class) - questions};
    }

    /** Rows of the table this transaction has read: table scans plus index entries. */
    private static String rowsReadSql(String table) {
        return """
                SELECT pg_stat_get_xact_tuples_returned(c.oid) + coalesce((SELECT sum(pg_stat_get_xact_tuples_returned(i.indexrelid))
                    FROM pg_index i WHERE i.indrelid = c.oid), 0)
                FROM pg_class c WHERE c.oid = '%s'::regclass""".formatted(table);
    }

    private void call(MockHttpServletRequestBuilder request, String permission) throws Exception {
        entityManager.flush();
        entityManager.clear();
        mockMvc.perform(request.with(asUser(permission))).andExpect(status().isOk());
    }

    private UUID tsaFullOnWholeTree() throws Exception {
        jdbc.update("UPDATE catalog.catalog_item SET code = 'OLD-' || code, code_normalized = 'old-' || code_normalized"
                + " WHERE group_id = ?", KNOWLEDGE);
        assertThat(loadTree()).isEqualTo(6515);
        var create = mapper.createObjectNode().put("kind", "TSA").put("scope", "FULL").put("buildMode", "STANDARD")
                .put("name", "TSA đầy đủ").put("code", "TSA-RC-" + UUID.randomUUID().toString().substring(0, 8))
                .put("durationMinutes", 150);
        JsonNode exam = mapper.readTree(mockMvc.perform(post("/api/v1/admin/exams")
                        .with(asUser(Permissions.EXAM_MODIFY)).header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content(create.toString()))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(exam.path("templateCode").asText()).isEqualTo("TSA_FULL");
        return UUID.fromString(exam.path("id").asText());
    }

    private int loadTree() throws Exception {
        Map<String, String[]> rows = new LinkedHashMap<>();
        try (var reader = new BufferedReader(new InputStreamReader(
                getClass().getResourceAsStream("/templates/tsa-mapid-nodes.csv"), StandardCharsets.UTF_8))) {
            assertThat(reader.readLine()).isEqualTo("code,name,parent_code");
            for (String line; (line = reader.readLine()) != null;) {
                int first = line.indexOf(',');
                int last = line.lastIndexOf(',');
                rows.put(line.substring(0, first), new String[] {line.substring(first + 1, last), line.substring(last + 1)});
            }
        }
        Map<String, UUID> ids = new HashMap<>();
        rows.keySet().forEach(code -> ids.put(code, UUID.randomUUID()));
        Map<String, UUID> subjects = new HashMap<>();
        jdbc.query("SELECT code, id FROM catalog.catalog_item WHERE group_id = ?",
                rs -> { subjects.put(rs.getString(1), rs.getObject(2, UUID.class)); }, TsaStructureFixtures.SUBJECT_GROUP);
        int value = jdbc.queryForObject("SELECT coalesce(max(value), 0) FROM catalog.catalog_item WHERE group_id = ?",
                Integer.class, KNOWLEDGE);
        List<Object[]> items = new ArrayList<>();
        List<Object[]> refs = new ArrayList<>();
        for (String code : rows.keySet()) {
            List<String> chain = new ArrayList<>();
            for (String at = code; !at.isEmpty(); at = rows.get(at)[1]) chain.addFirst(at);
            StringBuilder path = new StringBuilder("/");
            chain.forEach(step -> path.append(ids.get(step)).append('/'));
            String parent = rows.get(code)[1];
            items.add(new Object[] {ids.get(code), KNOWLEDGE, code, code.toLowerCase(), ++value, rows.get(code)[0],
                    parent.isEmpty() ? null : ids.get(parent), chain.size(), path.toString()});
            if (parent.isEmpty()) {
                // Root codes name their subject ("LY10-3994"); Toán roots are "2D1", "1H8".
                var prefixed = Pattern.compile("^([A-Z]+)1[0-2]-\\d+$").matcher(code);
                UUID subject = subjects.get(prefixed.matches() ? prefixed.group(1)
                        : code.matches("[012][DH]\\d+") ? "TOAN" : null);
                if (subject != null) refs.add(new Object[] {ids.get(code), subject});
            }
        }
        items.sort(java.util.Comparator.comparingInt(row -> (int) row[7]));
        jdbc.batchUpdate("""
                INSERT INTO catalog.catalog_item (id, group_id, code, code_normalized, value, name_vi, display_order,
                    status, is_system, parent_id, depth, path) VALUES (?, ?, ?, ?, ?, ?, 0, 1, false, ?, ?, ?)
                """, items);
        jdbc.batchUpdate("INSERT INTO catalog.catalog_item_ref (item_id, ref_item_id) VALUES (?, ?)", refs);
        return items.size();
    }
}
