package vn.unicom.thi360.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.catalog.spi.CatalogItemView;
import vn.unicom.thi360.catalog.spi.CatalogLookup;
import vn.unicom.thi360.catalog.spi.CatalogStatus;

/** UNI-3043: {@link CatalogLookup#listGroupItems} on a group the size of the MAPID tree. */
class CatalogGroupItemsIT extends AbstractIntegrationTest {
    private static final UUID KNOWLEDGE = UUID.fromString("00000000-0000-7000-8100-000000000009");

    @Autowired private CatalogLookup catalog;
    @Autowired private JdbcTemplate jdbc;

    /** An inactive item makes its whole subtree inactive, and no sibling or ancestor; the active list agrees. */
    @Test
    @Transactional
    void anInactiveItemMakesItsSubtreeInactive() {
        Tree tree = new Tree();
        UUID a = tree.add("U3043-A", null, true);
        UUID b = tree.add("U3043-B", a, false);
        UUID c = tree.add("U3043-C", b, true);
        tree.add("U3043-D", c, true);
        tree.add("U3043-E", a, true);
        tree.add("U3043-F", null, false);
        UUID g = tree.add("U3043-G", null, true);
        tree.add("U3043-H", g, false);
        tree.add("U3043-I", g, true);
        tree.insert();

        Map<String, CatalogItemView> items = catalog.listGroupItems("KNOWLEDGE").stream()
                .filter(item -> item.code().startsWith("U3043-"))
                .collect(Collectors.toMap(CatalogItemView::code, Function.identity()));
        Map<String, CatalogStatus> effective = new LinkedHashMap<>();
        items.keySet().stream().sorted().forEach(code -> effective.put(code, items.get(code).effectiveStatus()));
        assertThat(effective).containsExactly(
                Map.entry("U3043-A", CatalogStatus.ACTIVE), Map.entry("U3043-B", CatalogStatus.INACTIVE),
                Map.entry("U3043-C", CatalogStatus.INACTIVE), Map.entry("U3043-D", CatalogStatus.INACTIVE),
                Map.entry("U3043-E", CatalogStatus.ACTIVE), Map.entry("U3043-F", CatalogStatus.INACTIVE),
                Map.entry("U3043-G", CatalogStatus.ACTIVE), Map.entry("U3043-H", CatalogStatus.INACTIVE),
                Map.entry("U3043-I", CatalogStatus.ACTIVE));
        assertThat(items.get("U3043-C").status()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(catalog.listActiveGroupItems("KNOWLEDGE").stream().map(CatalogItemView::code)
                .filter(code -> code.startsWith("U3043-")))
                .containsExactlyInAnyOrder("U3043-A", "U3043-E", "U3043-G", "U3043-I");
    }

    /**
     * The demo MAPID tree has 6.515 nodes; reading the group once per item made every structure read and check take
     * seconds. The listing is one statement, and a statement of linear cost reads a few passes of the table whatever
     * plan the statistics pick; the bound leaves room for index entries of dead rows other tests left behind.
     */
    @Test
    @Transactional
    void readsAGroupOfThousandsOfItemsInLinearRows() {
        Tree tree = new Tree();
        for (int root = 0; root < 40; root++) {
            UUID r = tree.add("U3043-" + root, null, root != 7);
            for (int child = 0; child < 7; child++) {
                UUID c = tree.add("U3043-" + root + "-" + child, r, !(root == 3 && child == 2));
                for (int leaf = 0; leaf < 7; leaf++) tree.add("U3043-" + root + "-" + child + "-" + leaf, c, true);
            }
        }
        tree.insert();
        long table = jdbc.queryForObject("SELECT count(*) FROM catalog.catalog_item", Long.class);

        long before = rowsRead();
        List<CatalogItemView> items = catalog.listGroupItems("KNOWLEDGE");
        long read = rowsRead() - before;

        assertThat(items).hasSizeGreaterThanOrEqualTo(2_280);
        assertThat(items.stream().filter(item -> item.code().startsWith("U3043-7")
                && item.effectiveStatus() == CatalogStatus.ACTIVE)).isEmpty();
        assertThat(read).as("rows read for %d items, table of %d", items.size(), table).isLessThan(50 * table);
    }

    /**
     * UNI-3047: the active listing too stays linear whatever the plan. A correlated NOT EXISTS lets the planner probe
     * the whole group again for every item; forbidding the materialized inner side forces that plan here.
     */
    @Test
    @Transactional
    void readsTheActiveItemsOfThousandsInLinearRowsWithoutMaterializedPlans() {
        Tree tree = new Tree();
        for (int root = 0; root < 40; root++) {
            UUID r = tree.add("U3047-" + root, null, root != 7);
            for (int child = 0; child < 7; child++) {
                UUID c = tree.add("U3047-" + root + "-" + child, r, !(root == 3 && child == 2));
                for (int leaf = 0; leaf < 7; leaf++) tree.add("U3047-" + root + "-" + child + "-" + leaf, c, true);
            }
        }
        tree.insert();
        long table = jdbc.queryForObject("SELECT count(*) FROM catalog.catalog_item", Long.class);
        jdbc.execute("SET LOCAL enable_material = off");

        long before = rowsRead();
        List<CatalogItemView> items = catalog.listActiveGroupItems("KNOWLEDGE");
        long read = rowsRead() - before;

        // 2.280 items less the subtree of root 7 (57) and of child 3-2 (8).
        assertThat(items.stream().map(CatalogItemView::code).filter(code -> code.startsWith("U3047-")))
                .hasSize(2_215)
                .noneMatch(code -> code.startsWith("U3047-7") || code.startsWith("U3047-3-2"));
        assertThat(read).as("rows read for %d items, table of %d", items.size(), table).isLessThan(50 * table);
    }

    /** Rows of catalog.catalog_item this transaction has read: table scans plus index entries. */
    private long rowsRead() {
        return jdbc.queryForObject("""
                SELECT pg_stat_get_xact_tuples_returned(c.oid) + coalesce((SELECT sum(pg_stat_get_xact_tuples_returned(i.indexrelid))
                    FROM pg_index i WHERE i.indrelid = c.oid), 0)
                FROM pg_class c WHERE c.oid = 'catalog.catalog_item'::regclass
                """, Long.class);
    }

    private final class Tree {
        private final List<Object[]> rows = new ArrayList<>();
        private final Map<UUID, Object[]> byId = new LinkedHashMap<>();

        UUID add(String code, UUID parent, boolean active) {
            UUID id = UUID.randomUUID();
            Object[] parentRow = parent == null ? null : byId.get(parent);
            int depth = parentRow == null ? 1 : (int) parentRow[7] + 1;
            String path = (parentRow == null ? "/" : (String) parentRow[8]) + id + "/";
            Object[] row = {id, KNOWLEDGE, code, code.toLowerCase(), 0, code, parent, depth, path, active ? 1 : 2};
            rows.add(row);
            byId.put(id, row);
            return id;
        }

        void insert() {
            int value = jdbc.queryForObject("SELECT coalesce(max(value), 0) FROM catalog.catalog_item WHERE group_id = ?",
                    Integer.class, KNOWLEDGE);
            for (Object[] row : rows) row[4] = ++value;
            jdbc.batchUpdate("""
                    INSERT INTO catalog.catalog_item (id, group_id, code, code_normalized, value, name_vi, display_order,
                        status, is_system, parent_id, depth, path) VALUES (?, ?, ?, ?, ?, ?, 0, 1, false, ?, ?, ?)
                    """, rows.stream().map(row -> java.util.Arrays.copyOf(row, 9)).toList());
            for (Object[] row : rows) {
                if ((int) row[9] != 1) jdbc.update("UPDATE catalog.catalog_item SET status = 2 WHERE id = ?", row[0]);
            }
        }
    }
}
