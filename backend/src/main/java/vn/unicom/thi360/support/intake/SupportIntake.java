package vn.unicom.thi360.support.intake;

import jakarta.validation.constraints.*;

import vn.unicom.thi360.support.intake.port.SupportFileAccess.VisibleFile;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class SupportIntake {
    private SupportIntake() {}

    public enum Category {
        ORDER,
        ATTEMPT,
        RESULT,
        AI,
        OTHER
    }

    public enum State {
        NEW,
        IN_PROGRESS,
        RESOLVED
    }

    public enum Author {
        LEARNER,
        STAFF
    }

    public enum Lookup {
        RECORDED,
        NOT_RECORDED
    }

    public enum MessageKind {
        INITIAL,
        SUPPLEMENT,
        REPLY,
        NOTE,
        CONCLUSION
    }

    public record SourceRef(@NotNull Category kind, @NotNull UUID id) {}

    public record CreateTicket(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,128}") String requestKey,
            @NotNull Category category,
            @NotBlank @Size(max = 8000) String description,
            @Size(max = 80) String appVersion,
            @jakarta.validation.Valid SourceRef source,
            UUID relatedTicketId,
            @Size(max = 3) List<@NotNull UUID> fileIds) {}

    public record AddMessage(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,128}") String messageKey,
            @NotBlank @Size(max = 8000) String text,
            @Size(max = 3) List<@NotNull UUID> fileIds) {}

    public record StaffMessage(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,128}") String messageKey,
            @NotNull @PositiveOrZero Long expectedVersion,
            @NotBlank @Size(max = 8000) String text,
            @Size(max = 3) List<@NotNull UUID> fileIds) {}

    public record TicketReceipt(
            @NotNull Lookup result,
            @NotNull String requestKey,
            UUID ticketId,
            Instant receivedAt) {}

    public record MessageReceipt(
            @NotNull Lookup result,
            @NotNull String messageKey,
            @NotNull UUID ticketId,
            UUID messageId,
            Instant receivedAt,
            @NotNull List<UUID> fileIds) {}

    public record TicketView(
            @NotNull UUID ticketId,
            @NotNull Category category,
            @NotNull State state,
            @NotNull Instant receivedAt,
            UUID relatedTicketId,
            SourceRef source) {}

    public record DeskTicket(TicketView ticket, UUID queueId, UUID ownerId, long version) {}

    public record PublicMessage(
            @NotNull UUID messageId,
            @NotNull Author author,
            @NotNull Instant receivedAt,
            @NotNull String text,
            @NotNull List<VisibleFile> files) {}

    public record DeskMessage(
            UUID messageId,
            MessageKind kind,
            Instant receivedAt,
            String text,
            List<VisibleFile> files) {}

    public record Page<T>(@NotNull List<T> items, String nextCursor) {}
}
