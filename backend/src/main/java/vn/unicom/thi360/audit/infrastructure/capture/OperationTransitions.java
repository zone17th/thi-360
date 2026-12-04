package vn.unicom.thi360.audit.infrastructure.capture;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.audit.application.capture.OperationsEvidence;
import vn.unicom.thi360.audit.spi.AuditEvent;
import vn.unicom.thi360.audit.spi.ConfirmedRefundEventLookup;

@Repository
public class OperationTransitions implements ConfirmedRefundEventLookup {
    private final JdbcTemplate jdbc;

    public OperationTransitions(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UUID> findEventId(UUID refundId, UUID confirmationTransitionId) {
        var confirmation = AuditEvent.Operation.REFUND_CONFIRMED.on(refundId, confirmationTransitionId).build();
        return jdbc.queryForList("""
                SELECT event_id FROM audit.operation_transition
                WHERE module = ? AND target_type = ? AND target_id = ? AND transition_key = ?
                """, UUID.class, confirmation.module(), confirmation.targetType(), refundId,
                OperationsEvidence.transition(confirmation)).stream().findFirst();
    }

    public boolean archived(UUID eventId, Instant occurredAt) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM audit.audit_event_archive WHERE id=? AND occurred_at=?)
                """, Boolean.class, eventId, Timestamp.from(occurredAt)));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean claim(AuditEvent event, String transition, UUID eventId, Instant occurredAt) {
        return jdbc.update("""
                INSERT INTO audit.operation_transition
                    (module, target_type, target_id, transition_key, event_id, occurred_at, corrects_event_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (module, target_type, target_id, transition_key) DO NOTHING
                """, event.module(), event.targetType(), UUID.fromString(event.targetId()), transition,
                eventId, Timestamp.from(occurredAt), event.correctsEventId()) == 1;
    }
}
