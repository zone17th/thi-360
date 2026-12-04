package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;

import vn.unicom.thi360.identity.spi.UserDeleted;
import vn.unicom.thi360.support.evidence.EvidenceRetention;

import java.sql.Timestamp;
import java.time.*;
import java.util.UUID;

class EvidenceRetentionIT extends EvidenceHttpFixture {
    @Autowired EvidenceRetention cleanup;
    @Autowired ApplicationEventPublisher events;

    @Test
    void originalDeadlinesDoNotRestartAtLateClosure() {
        Instant received = Instant.parse("2026-01-01T12:00:00Z");
        for (int days : new int[] {89, 90, 91}) {
            var closed = received.plus(Duration.ofDays(days));
            var expected =
                    days == 89
                            ? closed.plus(Duration.ofDays(90))
                            : received.plus(Duration.ofDays(90));
            var due =
                    jdbc.queryForObject(
                            "SELECT support.evidence_due(?,?,true)",
                            Timestamp.class,
                            Timestamp.from(received),
                            Timestamp.from(closed));
            assertThat(due.toInstant()).isEqualTo(expected);
        }
        assertThat(
                        jdbc.queryForObject(
                                        "SELECT support.evidence_due(?,NULL,false)",
                                        Timestamp.class,
                                        Timestamp.from(received))
                                .toInstant())
                .isEqualTo(received.plus(Duration.ofHours(24)));
    }

    @Test
    void expiredOrphanAndDeletedOwnerLeaveNoReadableContentOrStorageObject() throws Exception {
        var s = login(false, ANDROID);
        UUID orphan = accepted(upload(s, ANDROID, key(), key(), "image/png", PNG));
        String intent = key();
        UUID id = accepted(upload(s, ANDROID, intent, key(), "image/png", PNG));
        UUID ticket = bind(s, ANDROID, intent, "synthetic-description", id);
        cleanup.sweep();
        assertThat(exists(orphan)).isTrue();
        jdbc.update(
                "UPDATE support.evidence SET received_at=received_at-interval '24 hours' WHERE"
                        + " id=?",
                orphan);
        cleanup.sweep();
        assertThat(exists(orphan)).isFalse();
        assertThat(exists(id)).isTrue();
        jdbc.update(
                "UPDATE identity.user_account SET deleted_at=now() WHERE id=?", account.getId());
        mockMvc.perform(s.authorize(get(file(id)))).andExpect(status().is4xxClientError());
        var event =
                new UserDeleted(
                        account.getId(), account.getUsername(), Instant.now(), account.getId());
        events.publishEvent(event);
        events.publishEvent(event);
        assertThat(
                        jdbc.queryForObject(
                                "SELECT state FROM support.ticket WHERE id=?",
                                String.class,
                                ticket))
                .isEqualTo("RESOLVED");
        assertThat(
                        jdbc.queryForObject(
                                "SELECT body FROM support.message WHERE ticket_id=?",
                                String.class,
                                ticket))
                .isNull();
        cleanup.sweep();
        assertThat(exists(id)).isFalse();
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM support.evidence_erasure WHERE file_id=?",
                                Long.class,
                                id))
                .isZero();
    }
}
