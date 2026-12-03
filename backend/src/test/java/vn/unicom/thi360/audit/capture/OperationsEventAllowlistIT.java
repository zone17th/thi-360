package vn.unicom.thi360.audit.capture;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.audit.spi.AuditEvent;
import vn.unicom.thi360.audit.spi.AuditRecorder;
import vn.unicom.thi360.shared.outbox.OutboxRelay;

class OperationsEventAllowlistIT extends AbstractIntegrationTest {
    @Autowired AuditRecorder recorder;
    @Autowired TransactionTemplate tx;
    @Autowired JdbcTemplate jdbc;
    @Autowired OutboxRelay relay;

    @Test
    void publicationOnlySerializesApprovedEvidence() {
        String id = UUID.randomUUID().toString();
        String marker = "synthetic-private-content-" + UUID.randomUUID();
        tx.executeWithoutResult(s -> recorder.record(AuditEvent.builder("EXAM", "EXAM.PUBLISH")
                .target("exam", id, marker).reason(marker)
                .after(Map.of("version", 3, "diagnostic", Map.of("detail", marker))).build()));
        var outbox = jdbc.queryForObject("""
                SELECT payload::text FROM shared.outbox_event WHERE topic='audit' AND payload->>'targetId'=?
                """, String.class, id);
        assertThat(outbox).doesNotContain(marker).contains("version");
        relay.relayBatch();
        var stored = jdbc.queryForObject("""
                SELECT to_jsonb(e)::text FROM audit.audit_event e WHERE target_id=?
                """, String.class, id);
        assertThat(stored).doesNotContain(marker).contains("version");
        assertThat(jdbc.queryForObject("""
                SELECT to_jsonb(t)::text FROM audit.operation_transition t WHERE target_id=?
                """, String.class, UUID.fromString(id))).doesNotContain(marker);
    }
}
