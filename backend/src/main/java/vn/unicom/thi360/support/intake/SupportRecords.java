package vn.unicom.thi360.support.intake;

import static vn.unicom.thi360.support.intake.SupportIntake.*;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import vn.unicom.thi360.shared.api.NotFoundException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.*;

@Repository
class SupportRecords {
    private final JdbcClient db;

    SupportRecords(JdbcClient db) {
        this.db = db;
    }

    record Ticket(
            UUID id,
            UUID owner,
            UUID queue,
            String key,
            byte[] fingerprint,
            Category category,
            UUID source,
            UUID related,
            State state,
            long version,
            Instant received) {
        TicketReceipt receipt() {
            return new TicketReceipt(Lookup.RECORDED, key, id, received);
        }
    }

    record Message(
            UUID id,
            UUID ticket,
            UUID author,
            String key,
            byte[] fingerprint,
            MessageKind kind,
            String text,
            Instant received,
            boolean visible) {}

    private static final String MESSAGE =
            """
            SELECT m.*, (NOT m.hidden AND m.body IS NOT NULL AND :now <
                (CASE WHEN t.closed_at < m.received_at + interval '90 days' THEN t.closed_at
                      ELSE m.received_at END) + interval '90 days') AS visible
            FROM support.message m JOIN support.ticket t ON m.ticket_id=t.id
            """;

    static NotFoundException missing() {
        return new NotFoundException(null);
    }

    Ticket ticket(UUID id, UUID owner, boolean lock) {
        var q =
                db.sql(
                                "SELECT * FROM support.ticket WHERE id=:id"
                                        + (owner == null ? "" : " AND owner_id=:owner")
                                        + (lock ? " FOR UPDATE" : " FOR SHARE"))
                        .param("id", id);
        if (owner != null) q = q.param("owner", owner);
        return q.query(SupportRecords::ticketRow).optional().orElseThrow(SupportRecords::missing);
    }

    Optional<Ticket> byKey(UUID owner, String key) {
        return db.sql("SELECT * FROM support.ticket WHERE owner_id=:owner AND request_key=:key")
                .param("owner", owner)
                .param("key", key)
                .query(SupportRecords::ticketRow)
                .optional();
    }

    Optional<Message> sent(UUID ticket, UUID author, String key, Instant now) {
        return db.sql(
                        MESSAGE
                                + " WHERE m.ticket_id=:ticket AND m.author_id=:author AND"
                                + " m.message_key=:key")
                .param("ticket", ticket)
                .param("author", author)
                .param("key", key)
                .param("now", java.sql.Timestamp.from(now))
                .query(SupportRecords::messageRow)
                .optional();
    }

    List<Ticket> tickets(UUID owner, Set<UUID> queues, UUID cursor, int limit) {
        if (owner == null && queues.isEmpty()) return List.of();
        String scope = owner == null ? "queue_id IN (:queues)" : "owner_id=:owner";
        String sql = "SELECT * FROM support.ticket WHERE " + scope;
        if (cursor != null)
            sql +=
                    " AND (received_at,id) < (SELECT received_at,id FROM support.ticket WHERE"
                        + " id=:cursor AND "
                            + scope
                            + ")";
        var q =
                db.sql(sql + " ORDER BY received_at DESC,id DESC LIMIT :limit")
                        .param("limit", limit);
        q = owner == null ? q.param("queues", queues) : q.param("owner", owner);
        if (cursor != null) q = q.param("cursor", cursor);
        return q.query(SupportRecords::ticketRow).list();
    }

    List<Message> messages(UUID ticket, boolean desk, UUID cursor, int limit, Instant now) {
        String scope = "m.ticket_id=:ticket" + (desk ? "" : " AND m.kind<>'NOTE'");
        String sql = "SELECT * FROM (" + MESSAGE + " WHERE " + scope + ") v WHERE visible";
        if (cursor != null)
            sql +=
                    " AND (received_at,id) < (SELECT m.received_at,m.id FROM support.message m"
                        + " WHERE m.id=:cursor AND "
                            + scope
                            + ")";
        var q =
                db.sql(sql + " ORDER BY received_at DESC,id DESC LIMIT :limit")
                        .param("ticket", ticket)
                        .param("now", java.sql.Timestamp.from(now))
                        .param("limit", limit);
        if (cursor != null) q = q.param("cursor", cursor);
        return q.query(SupportRecords::messageRow).list();
    }

    List<UUID> files(UUID message) {
        return db.sql(
                        "SELECT file_id FROM support.message_file WHERE message_id=? ORDER BY"
                            + " file_id")
                .param(message)
                .query(UUID.class)
                .list();
    }

    private static Ticket ticketRow(ResultSet r, int i) throws SQLException {
        return new Ticket(
                uuid(r, "id"),
                uuid(r, "owner_id"),
                uuid(r, "queue_id"),
                r.getString("request_key"),
                r.getBytes("fingerprint"),
                Category.valueOf(r.getString("category")),
                uuid(r, "source_id"),
                uuid(r, "related_id"),
                State.valueOf(r.getString("state")),
                r.getLong("version"),
                r.getTimestamp("received_at").toInstant());
    }

    private static Message messageRow(ResultSet r, int i) throws SQLException {
        boolean visible = r.getBoolean("visible");
        return new Message(
                uuid(r, "id"),
                uuid(r, "ticket_id"),
                uuid(r, "author_id"),
                r.getString("message_key"),
                r.getBytes("fingerprint"),
                MessageKind.valueOf(r.getString("kind")),
                visible ? r.getString("body") : null,
                r.getTimestamp("received_at").toInstant(),
                visible);
    }

    private static UUID uuid(ResultSet r, String name) throws SQLException {
        return r.getObject(name, UUID.class);
    }
}
