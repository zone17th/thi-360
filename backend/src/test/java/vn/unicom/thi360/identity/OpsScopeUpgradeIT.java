package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.identity.application.PermissionCatalogSync;

class OpsScopeUpgradeIT extends AbstractIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired PermissionCatalogSync catalog;
    @Autowired EntityManager entityManager;

    @Test
    @Transactional
    void upgradeKeepsExistingGrantSetsAndRegistersFourUnassignedPermissions() {
        jdbc.update("DELETE FROM identity.role_permission WHERE permission_id IN "
                + "(SELECT id FROM identity.permission WHERE bit_index BETWEEN 27 AND 30)");
        jdbc.update("DELETE FROM identity.permission WHERE bit_index BETWEEN 27 AND 30");
        // Imported grants can be customized without updating the role's audit fields.
        jdbc.update("DELETE FROM identity.role_permission WHERE role_id IN "
                + "(SELECT id FROM identity.role WHERE code_normalized = 'system_admin')");
        jdbc.update("""
                DELETE FROM identity.role_permission WHERE role_id IN
                  (SELECT id FROM identity.role WHERE code_normalized = 'operations')
                AND permission_id IN (SELECT id FROM identity.permission WHERE code = 'ORDER.RECOVER')
                """);
        List<Map<String, Object>> oldGrants = grants();
        assertThat(oldGrants).isNotEmpty();
        List<Map<String, Object>> oldCatalog = legacyCatalog();

        catalog.sync();
        entityManager.flush();
        assertThat(grants()).as("existing grant rows after upgrade").containsExactlyElementsOf(oldGrants);
        assertThat(legacyCatalog()).containsExactlyElementsOf(oldCatalog);
        assertThat(jdbc.queryForList("""
                SELECT code FROM identity.permission WHERE bit_index BETWEEN 27 AND 30 ORDER BY bit_index
                """, String.class))
                .containsExactly("SUPPORT.VIEW", "SUPPORT.MODIFY", "REPORT.VIEW", "REPORT.EXPORT");

        catalog.sync();
        entityManager.flush();
        assertThat(grants()).as("existing grant rows after restart").containsExactlyElementsOf(oldGrants);
    }

    @Test
    @Transactional
    void freshDefaultsGrantNoOperationsPermissionsAndExplicitCustomGrantSurvivesRestart() {
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM identity.role_permission rp
                JOIN identity.role r ON r.id = rp.role_id
                JOIN identity.permission p ON p.id = rp.permission_id
                WHERE r.is_system AND p.bit_index BETWEEN 27 AND 30
                """, Integer.class)).isZero();
        UUID roleId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO identity.role (id, code, code_normalized, name, access)
                VALUES (?, 'OPS-ACCESS-REPORT', 'ops-access-report', 'Synthetic report reader', 1)
                """, roleId);
        assertThat(jdbc.update("""
                INSERT INTO identity.role_permission (role_id, permission_id)
                SELECT ?, id FROM identity.permission WHERE code = 'REPORT.VIEW'
                """, roleId)).isOne();
        List<Map<String, Object>> expectedGrants = grants();

        catalog.sync();
        entityManager.flush();
        assertThat(grants()).containsExactlyElementsOf(expectedGrants);
    }

    private List<Map<String, Object>> grants() {
        return jdbc.queryForList("""
                SELECT r.code AS role, p.code AS permission, rp.granted_at, rp.granted_by
                FROM identity.role_permission rp JOIN identity.role r ON r.id = rp.role_id
                JOIN identity.permission p ON p.id = rp.permission_id ORDER BY r.code, p.code
                """);
    }

    private List<Map<String, Object>> legacyCatalog() {
        return jdbc.queryForList("""
                SELECT id, code, bit_index FROM identity.permission WHERE bit_index < 27 ORDER BY bit_index
                """);
    }
}
