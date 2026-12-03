package vn.unicom.thi360.audit.capture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.support.TransactionTemplate;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.audit.spi.AuditEvent;
import vn.unicom.thi360.audit.application.AuditArchiveJob;
import vn.unicom.thi360.audit.infrastructure.AuditPartitionManager;
import vn.unicom.thi360.audit.infrastructure.AuditProperties;
import org.springframework.transaction.PlatformTransactionManager;
import vn.unicom.thi360.audit.spi.AuditRecorder;
import vn.unicom.thi360.shared.outbox.OutboxRelay;

class OperationsEventDurabilityIT extends AbstractIntegrationTest {
    @Autowired AuditRecorder recorder;
    @Autowired TransactionTemplate tx;
    @Autowired JdbcTemplate jdbc;
    @Autowired OutboxRelay relay;
    @Autowired AuditPartitionManager partitions;
    @Autowired PlatformTransactionManager txManager;

    @Test
    void concurrentPublicationsOfOneExamVersionLeaveOneAuditId() {
        String examId = UUID.randomUUID().toString();
        var published = AuditEvent.success("EXAM", "EXAM.PUBLISH", "exam", examId, null, Map.of("version", 7));
        Runnable publish = () -> tx.executeWithoutResult(s -> recorder.record(published));
        CompletableFuture.allOf(CompletableFuture.runAsync(publish), CompletableFuture.runAsync(publish)).join();
        relay.relayBatch();
        assertThat(jdbc.queryForList("""
                SELECT id FROM audit.audit_event WHERE target_id=? AND action='EXAM.PUBLISH'
                """, UUID.class, examId)).hasSize(1);
    }

    @Test
    void unsuccessfulSourceTransactionLeavesNeitherClaimNorDelivery() {
        String id = UUID.randomUUID().toString();
        var event = AuditEvent.success("EXAM", "EXAM.PUBLISH", "exam", id, null, Map.of("version", 1));
        tx.executeWithoutResult(status -> {
            recorder.record(event);
            status.setRollbackOnly();
        });
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit.operation_transition WHERE target_id=?",
                Long.class, UUID.fromString(id))).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM shared.outbox_event WHERE payload->>'targetId'=?",
                Long.class, id)).isZero();
    }

    @Test
    void correctionReferencesOriginalAndRejectsUnknownOriginalWithoutPublishing() {
        UUID target = UUID.randomUUID();
        tx.executeWithoutResult(s -> recorder.record(AuditEvent.success("EXAM", "EXAM.PUBLISH", "exam",
                target.toString(), null, Map.of("version", 1))));
        UUID original = jdbc.queryForObject("SELECT event_id FROM audit.operation_transition WHERE target_id=?",
                UUID.class, target);
        var correction = AuditEvent.builder("EXAM", "EXAM.CORRECTION").target("exam", target.toString(), null)
                .transition(UUID.randomUUID()).corrects(original).build();
        tx.executeWithoutResult(s -> recorder.record(correction));
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> recorder.record(
                AuditEvent.builder("EXAM", "EXAM.CORRECTION").target("exam", target.toString(), null)
                        .transition(UUID.randomUUID()).corrects(UUID.randomUUID()).build())))
                .isInstanceOf(DataAccessException.class);
        assertThat(jdbc.queryForList("""
                SELECT corrects_event_id FROM audit.operation_transition WHERE target_id=?
                AND corrects_event_id IS NOT NULL
                """, UUID.class, target)).containsExactly(original);
        relay.relayBatch();
        assertThat(jdbc.queryForObject("SELECT action FROM audit.audit_event WHERE id=?", String.class, original))
                .isEqualTo("EXAM.PUBLISH");
    }

    @Test
    void redeliveryAfterArchiveKeepsTheOriginalColdRecordAndDoesNotReopenTheQuarter() {
        Instant at = Instant.parse("2019-03-31T23:59:59Z");
        UUID event = UUID.randomUUID(), delivery = UUID.randomUUID(), target = UUID.randomUUID();
        tx.executeWithoutResult(s -> {
            partitions.assumeMaintenanceRoleForTransaction();
            partitions.ensureQuarterPartitionFor(at);
            partitions.resetRole();
            jdbc.update("""
                    INSERT INTO shared.outbox_event(id,topic,payload,created_at)
                    VALUES (?,'audit',jsonb_build_object('id',CAST(? AS text),'occurredAt',CAST(? AS text),
                        'module','EXAM','action','EXAM.PUBLISH','targetType','exam','targetId',CAST(? AS text),
                        'after',jsonb_build_object('version',7)),?)
                    """, delivery, event, at.toString(), target, java.sql.Timestamp.from(at));
        });
        relay.relayBatch();
        assertThat(jdbc.queryForObject("SELECT id FROM audit.audit_event WHERE target_id=?", UUID.class,
                target.toString())).isEqualTo(event);
        var job = new AuditArchiveJob(partitions, new AuditProperties(8), recorder, txManager,
                Clock.fixed(Instant.parse("2021-07-01T00:00:00Z"), ZoneOffset.UTC));
        assertThat(job.run().archivedPartitions()).contains("audit_event_2019q1");
        jdbc.update("UPDATE shared.outbox_event SET processed_at=NULL WHERE id=?", delivery);
        relay.relayBatch();
        assertThat(partitions.isQuarterPartitionAttached(2019, 1)).isFalse();
        assertThat(jdbc.queryForList("""
                SELECT id FROM audit.audit_event_archive WHERE target_id=? AND after->>'version'='7'
                """, UUID.class, target.toString())).containsExactly(event);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit.audit_event WHERE id=?", Long.class, event)).isZero();
    }
}
