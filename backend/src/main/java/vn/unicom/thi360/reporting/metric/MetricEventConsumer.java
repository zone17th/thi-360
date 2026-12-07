package vn.unicom.thi360.reporting.metric;

import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.unicom.thi360.audit.spi.AuditEventView;
import vn.unicom.thi360.audit.spi.AuditOutcome;

/** Consumes committed audit SPI views. An audit/outbox delivery is not itself a ticket or a task. */
@Component
public final class MetricEventConsumer {
    public enum Feed { TICKET_RECEIVED, TICKET_RESOLVED, AI_TASK }
    public enum Dataset { OFFICIAL, PREVIEW, TEST }
    public enum Feature { EXPLANATION, PRACTICE, STRENGTH_WEAKNESS }
    public enum TaskState { REQUESTED, RUNNING, COMPLETED, FAILED }

    /** The event ID identifies a committed change even when the producer exposes no numeric revision. */
    public record Fact(Dataset dataset, long importOrder, UUID eventId, Instant occurredAt, Feed feed,
                       UUID businessId, UUID teamId, Integer taskVersion, Feature feature, TaskState state) {
        public Fact {
            Objects.requireNonNull(dataset);
            Objects.requireNonNull(eventId);
            Objects.requireNonNull(occurredAt);
            Objects.requireNonNull(feed);
            Objects.requireNonNull(businessId);
            if (importOrder < 1) throw new IllegalArgumentException("Invalid import order");
            if (feed == Feed.AI_TASK) {
                if (teamId != null || taskVersion == null || taskVersion < 1 || feature == null || state == null)
                    throw new IllegalArgumentException("Invalid task fact");
            } else if (teamId == null || taskVersion != null || feature != null || state != null) {
                throw new IllegalArgumentException("Invalid ticket fact");
            }
        }
    }

    /** Unrelated events are ignored. A malformed matching event fails its import, so the caller cannot
     * certify the batch as empty. Dataset and import order come from the importing source partition. */
    public Optional<Fact> consume(Dataset dataset, long importOrder, AuditEventView event) {
        String action = event.action();
        Map<String, Object> after = event.after() == null ? Map.of() : event.after();
        if ("support".equals(event.module()) && "TICKET".equals(event.targetType())
                && ("TICKET_RECEIVED".equals(action) || "TICKET_RESOLVED".equals(action))
                && event.outcome() == AuditOutcome.SUCCESS) {
            UUID ticket = uuid(event.targetId());
            if (!ticket.equals(uuid(after.get("ticketId")))) throw new IllegalArgumentException("Ticket ID mismatch");
            return Optional.of(new Fact(dataset, importOrder, event.id(), event.occurredAt(), Feed.valueOf(action),
                    ticket, uuid(after.get("teamId")), null, null, null));
        }
        if (!"ai".equals(event.module()) || !"AI_TASK".equals(event.targetType())) return Optional.empty();
        TaskState state = switch (action) {
            case "AI_TASK_REQUESTED" -> TaskState.REQUESTED;
            case "AI_TASK_RUNNING" -> TaskState.RUNNING;
            case "AI_TASK_COMPLETED" -> TaskState.COMPLETED;
            case "AI_TASK_FAILED" -> TaskState.FAILED;
            default -> null;
        };
        if (state == null) return Optional.empty();
        if (event.outcome() != (state == TaskState.FAILED ? AuditOutcome.FAILURE : AuditOutcome.SUCCESS)
                || !(after.get("version") instanceof Integer version)
                || !(after.get("feature") instanceof String feature))
            throw new IllegalArgumentException("Missing or inconsistent AI transition evidence");
        return Optional.of(new Fact(dataset, importOrder, event.id(), event.occurredAt(), Feed.AI_TASK,
                uuid(event.targetId()), null, version, Feature.valueOf(feature), state));
    }

    private static UUID uuid(Object value) {
        if (value instanceof UUID id) return id;
        if (value instanceof String text && text.length() == 36) {
            UUID parsed = UUID.fromString(text);
            if (parsed.toString().equals(text)) return parsed;
        }
        throw new IllegalArgumentException("Missing or invalid source ID");
    }
}
