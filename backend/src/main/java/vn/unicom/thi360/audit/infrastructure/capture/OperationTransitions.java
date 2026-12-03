package vn.unicom.thi360.audit.infrastructure.capture;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.unicom.thi360.audit.spi.AuditEvent;

@Repository
public class OperationTransitions {
    private final JdbcTemplate jdbc;

    public OperationTransitions(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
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
