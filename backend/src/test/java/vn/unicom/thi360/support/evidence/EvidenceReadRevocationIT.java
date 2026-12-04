package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.net.URI;
import java.net.http.*;
import java.util.UUID;

@org.junit.jupiter.api.extension.ExtendWith(
        org.springframework.boot.test.system.OutputCaptureExtension.class)
class EvidenceReadRevocationIT extends EvidenceHttpFixture {
    @Value("${thi360.security.admin-origins[0]}")
    String adminOrigin;

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.transaction.support.TransactionTemplate tx;

    @Test
    void readsWaitForBindingHoldReleaseQuarantineAndExpiryToCommit() throws Exception {
        var learner = login(false, ANDROID);
        String intent = key();
        UUID id = accepted(upload(learner, ANDROID, intent, key(), "image/png", PNG));
        UUID expired =
                accepted(
                        upload(
                                learner,
                                ANDROID,
                                intent,
                                key(),
                                "application/pdf",
                                EvidenceSamples.pdf()));
        var tid = new java.util.concurrent.atomic.AtomicReference<UUID>();
        java.util.concurrent.Callable<Integer> read =
                () ->
                        mockMvc.perform(learner.authorize(get(file(id))))
                                .andReturn()
                                .getResponse()
                                .getStatus();
        assertThat(read.call()).isEqualTo(404);
        readAfterCommit(
                () -> tid.set(bind(learner, ANDROID, intent, "serialize", id, expired)), read, 200);
        UUID ticket = tid.get(),
                message =
                        jdbc.queryForObject(
                                "SELECT id FROM support.message WHERE ticket_id=?",
                                UUID.class,
                                ticket);
        newAccount();
        var staff =
                deskLogin(
                        jdbc.queryForObject(
                                "SELECT queue_id FROM support.ticket WHERE id=?",
                                UUID.class,
                                ticket));
        UUID caseId = UUID.randomUUID();
        grant(account.getId(), "MANAGE_EVIDENCE_HOLD", caseId, ticket, id);
        String holds = "/api/v1/admin/support/files/" + id + "/holds";
        String command =
                mapper.writeValueAsString(
                        java.util.Map.of(
                                "caseId",
                                caseId,
                                "basis",
                                "DISPUTE",
                                "reviewAt",
                                java.time.Instant.now().plusSeconds(3600).toString()));
        readAfterCommit(
                () ->
                        mockMvc.perform(
                                        staff.authorize(post(holds))
                                                .header("Origin", adminOrigin)
                                                .contentType("application/json")
                                                .content(command))
                                .andExpect(status().isNoContent()),
                read,
                404);
        readAfterCommit(
                () ->
                        mockMvc.perform(
                                        staff.authorize(delete(holds + "/" + caseId))
                                                .header("Origin", adminOrigin))
                                .andExpect(status().isNoContent()),
                read,
                200);
        jdbc.update(
                "UPDATE support.evidence SET received_at=received_at-interval '91 days' WHERE id=?",
                expired);
        readAfterCommit(
                cleanup::sweep,
                () ->
                        mockMvc.perform(learner.authorize(get(file(expired))))
                                .andReturn()
                                .getResponse()
                                .getStatus(),
                404);
        assertThat(exists(expired)).isFalse();
        readAfterCommit(
                () ->
                        mockMvc.perform(
                                        staff.authorize(
                                                        post(
                                                                "/api/v1/admin/support/tickets/"
                                                                        + ticket
                                                                        + "/messages/"
                                                                        + message
                                                                        + "/quarantine"))
                                                .header("Origin", adminOrigin))
                                .andExpect(status().isNoContent()),
                read,
                404);
    }

    @FunctionalInterface
    private interface Change {
        void apply() throws Exception;
    }

    private void readAfterCommit(
            Change change, java.util.concurrent.Callable<Integer> read, int expected)
            throws Exception {
        try (var executor = java.util.concurrent.Executors.newSingleThreadExecutor()) {
            var pending =
                    tx.execute(
                            status -> {
                                int pid =
                                        jdbc.queryForObject(
                                                "SELECT pg_backend_pid()", Integer.class);
                                try {
                                    change.apply();
                                } catch (Exception e) {
                                    throw new IllegalStateException(e);
                                }
                                var result = executor.submit(read);
                                org.awaitility.Awaitility.await()
                                        .atMost(java.time.Duration.ofSeconds(10))
                                        .until(
                                                () ->
                                                        Boolean.TRUE.equals(
                                                                jdbc.queryForObject(
                                                                        "SELECT exists(SELECT 1"
                                                                            + " FROM"
                                                                            + " pg_stat_activity"
                                                                            + " WHERE"
                                                                            + " ?=ANY(pg_blocking_pids(pid)))",
                                                                        Boolean.class,
                                                                        pid)));
                                return result;
                            });
            assertThat(pending.get(10, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(expected);
        }
    }

    @Test
    void internalNoteAttachmentStaysVisibleOnlyToItsCurrentQueue() throws Exception {
        var learner = login(false, ANDROID);
        UUID ticket = bind(learner, ANDROID, key(), "ordinary ticket");
        UUID team =
                jdbc.queryForObject(
                        "SELECT queue_id FROM support.ticket WHERE id=?", UUID.class, ticket);
        newAccount();
        var staff = deskLogin(team);
        String intent = key(),
                note = "internal-" + key(),
                ticketPath = "/api/v1/admin/support/tickets/" + ticket;
        UUID fileId = accepted(upload(staff, WEB, intent, key(), "image/png", PNG));
        mockMvc.perform(
                        staff.authorize(post(ticketPath + "/notes"))
                                .header("Origin", adminOrigin)
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsBytes(
                                                java.util.Map.of(
                                                        "messageKey",
                                                        intent,
                                                        "text",
                                                        note,
                                                        "expectedVersion",
                                                        0,
                                                        "fileIds",
                                                        java.util.List.of(fileId)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fileIds[0]").value(fileId.toString()));
        mockMvc.perform(staff.authorize(get("/api/v1/admin/support/files/" + fileId + "/content")))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PNG));
        assertThat(
                        mockMvc.perform(staff.authorize(get(ticketPath + "/messages")))
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .contains(note, fileId.toString());
        for (var request :
                java.util.List.of(
                        get(file(fileId)),
                        head(file(fileId)),
                        get(file(fileId)).header("Range", "bytes=0-7")))
            mockMvc.perform(learner.authorize(request)).andExpect(status().isNotFound());
        for (String path :
                java.util.List.of(
                        BASE + "/tickets/" + ticket + "/messages",
                        BASE + "/tickets/" + ticket + "/receipts/" + intent))
            assertThat(
                            mockMvc.perform(learner.authorize(get(path)))
                                    .andExpect(status().isOk())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString())
                    .doesNotContain(note, fileId.toString());
    }

    @Test
    void applicationReturnsBytesThenQuarantineRevokesTheSameLinkAndMessage(
            org.springframework.boot.test.system.CapturedOutput logs) throws Exception {
        var s = login(false, ANDROID);
        String intent = key(), marker = "synthetic-sensitive-" + key();
        byte[] marked = EvidenceSamples.pngWithMarker(marker);
        UUID id = accepted(upload(s, ANDROID, intent, key(), "image/png", marked, marker + ".png"));
        UUID duplicate = accepted(upload(s, ANDROID, key(), key(), "image/png", marked));
        UUID ticket = bind(s, ANDROID, intent, marker, id);
        UUID message =
                jdbc.queryForObject(
                        "SELECT id FROM support.message WHERE ticket_id=?", UUID.class, ticket);
        mockMvc.perform(s.authorize(get(file(id))))
                .andExpect(status().isOk())
                .andExpect(content().bytes(marked))
                .andExpect(
                        header().string(
                                        "Cache-Control",
                                        org.hamcrest.Matchers.containsString("no-store")));
        var anonymous =
                HttpClient.newHttpClient()
                        .send(
                                HttpRequest.newBuilder(
                                                URI.create(
                                                        endpoint + "/" + BUCKET + "/support/" + id))
                                        .build(),
                                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(anonymous.statusCode()).isEqualTo(403);
        newAccount();
        var other = login(false, IOS);
        mockMvc.perform(other.authorize(get(file(id)))).andExpect(status().isNotFound());
        newAccount();
        UUID team =
                jdbc.queryForObject(
                        "SELECT queue_id FROM support.ticket WHERE id=?", UUID.class, ticket);
        var staff = deskLogin(team);
        String desk = "/api/v1/admin/support/files/" + id + "/content";
        mockMvc.perform(staff.authorize(get(desk)))
                .andExpect(status().isOk())
                .andExpect(content().bytes(marked));
        jdbc.update(
                "DELETE FROM identity.ops_group_grant WHERE principal_id=? AND group_key=?",
                account.getId(),
                team.toString());
        mockMvc.perform(staff.authorize(get(desk))).andExpect(status().isNotFound());
        jdbc.update(
                "INSERT INTO identity.ops_group_grant(realm,principal_id,kind,group_key)"
                        + " VALUES('APP',?,'QUEUE',?)",
                account.getId(),
                team.toString());
        mockMvc.perform(
                        staff.authorize(
                                        post(
                                                "/api/v1/admin/support/tickets/"
                                                        + ticket
                                                        + "/messages/"
                                                        + message
                                                        + "/quarantine"))
                                .header("Origin", adminOrigin))
                .andExpect(status().isNoContent());
        mockMvc.perform(staff.authorize(get(desk))).andExpect(status().isNotFound());
        mockMvc.perform(s.authorize(get(file(id))).header("Range", "bytes=0-3"))
                .andExpect(status().isNotFound());
        mockMvc.perform(s.authorize(head(file(id)))).andExpect(status().isNotFound());
        assertThat(
                        jdbc.queryForObject(
                                "SELECT state FROM support.evidence WHERE id=?",
                                String.class,
                                duplicate))
                .isEqualTo("QUARANTINED");
        cleanup.sweep();
        assertThat(exists(id)).isFalse();
        assertThat(exists(duplicate)).isFalse();
        mockMvc.perform(s.authorize(get(BASE + "/tickets/" + ticket + "/messages")))
                .andExpect(jsonPath("$.items").isEmpty());
        for (var route :
                java.util.List.of(
                        "/api/v1/admin/support/tickets/" + ticket + "/messages",
                        BASE + "/tickets/" + ticket + "/receipts/" + intent)) {
            var session = route.contains("/admin/") ? staff : s;
            assertThat(
                            mockMvc.perform(session.authorize(get(route)))
                                    .andExpect(status().isOk())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString())
                    .doesNotContain(marker, id.toString());
        }
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM support.evidence e WHERE"
                                    + " strpos(to_jsonb(e)::text,?)>0",
                                Long.class,
                                marker))
                .isZero();
        org.awaitility.Awaitility.await()
                .atMost(java.time.Duration.ofSeconds(20))
                .until(
                        () -> {
                            relay.relayBatch();
                            return jdbc.queryForObject(
                                            "SELECT count(*) FROM audit.audit_event WHERE"
                                                    + " action='FILE_QUARANTINED' AND target_id IN (?,?)",
                                            Long.class,
                                            id.toString(),
                                            duplicate.toString())
                                    == 2L;
                        });
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM audit.audit_event a WHERE"
                                    + " strpos(to_jsonb(a)::text,?)>0",
                                Long.class,
                                marker))
                .isZero();
        assertThat(logs.getAll()).doesNotContain(marker);
        assertThat(
                        jdbc.queryForObject(
                                "SELECT body FROM support.message WHERE id=?",
                                String.class,
                                message))
                .isNull();
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM shared.outbox_event WHERE"
                                        + " strpos(payload::text,?)>0",
                                Long.class,
                                marker))
                .isZero();
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
    void currentMandateIsRequiredAndReleaseErasesIfExpiredOrOwnerDeleted(boolean deleteOwner)
            throws Exception {
        var registrations = new SelfRegistrationSupport(mockMvc, jdbc, keycloak, redis, mapper);
        String username = "file." + SelfRegistrationSupport.suffix(),
                email = username + "@fixture.invalid";
        if (deleteOwner) {
            var registration = registrations.body(username, email);
            registration.put("password", PASSWORD);
            registrations
                    .register(registration, SelfRegistrationSupport.freshIp())
                    .andExpect(status().isCreated());
            account = accounts.findById(registrations.accountId(username)).orElseThrow();
        }
        var learner = login(false, ANDROID);
        var originalOwner = account;
        String intent = key();
        UUID id = accepted(upload(learner, ANDROID, intent, key(), "image/png", PNG));
        UUID ordinary =
                accepted(
                        upload(
                                learner,
                                ANDROID,
                                intent,
                                key(),
                                "application/pdf",
                                EvidenceSamples.pdf()));
        UUID ticket = bind(learner, ANDROID, intent, "hold fixture", id, ordinary);
        UUID team =
                jdbc.queryForObject(
                        "SELECT queue_id FROM support.ticket WHERE id=?", UUID.class, ticket);
        newAccount();
        var staff = deskLogin(team);
        UUID custodian = account.getId(), caseId = UUID.randomUUID();
        String holds = "/api/v1/admin/support/files/" + id + "/holds",
                sealed = holds + "/" + caseId + "/content";
        String command =
                mapper.writeValueAsString(
                        java.util.Map.of(
                                "caseId",
                                caseId,
                                "basis",
                                "DISPUTE",
                                "reviewAt",
                                java.time.Instant.now().plusSeconds(86400).toString()));
        var hold =
                staff.authorize(post(holds))
                        .header("Origin", adminOrigin)
                        .contentType("application/json")
                        .content(command);
        mockMvc.perform(hold).andExpect(status().isForbidden());
        mockMvc.perform(staff.authorize(delete(holds + "/" + caseId)).header("Origin", adminOrigin))
                .andExpect(status().isNotFound());
        grant(custodian, "MANAGE_EVIDENCE_HOLD", caseId, ticket, id);
        mockMvc.perform(hold).andExpect(status().isNoContent());
        newAccount();
        var unmandated = deskLogin(team);
        mockMvc.perform(
                        unmandated
                                .authorize(delete(holds + "/" + caseId))
                                .header("Origin", adminOrigin))
                .andExpect(status().isForbidden());
        mockMvc.perform(unmandated.authorize(get(sealed))).andExpect(status().isForbidden());
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM support.evidence_hold WHERE file_id=?",
                                Long.class,
                                id))
                .isOne();
        mockMvc.perform(learner.authorize(get(file(id)))).andExpect(status().isNotFound());
        mockMvc.perform(staff.authorize(get(sealed))).andExpect(status().isForbidden());
        UUID readGrant = grant(custodian, "READ_HELD_EVIDENCE", caseId, ticket, id);
        mockMvc.perform(staff.authorize(get(sealed)))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PNG));
        mockMvc.perform(staff.authorize(get(holds + "/" + UUID.randomUUID() + "/content")))
                .andExpect(status().isNotFound());
        jdbc.update(
                "UPDATE identity.ops_delegation SET"
                    + " version=2,revoked_at=now(),revoker_realm='MASTER',revoker_id=grantor_id,revocation_basis_id=?"
                    + " WHERE id=?",
                UUID.randomUUID(),
                readGrant);
        mockMvc.perform(staff.authorize(get(sealed))).andExpect(status().isForbidden());
        if (deleteOwner) {
            String desk = "/api/v1/admin/support/files/" + ordinary + "/content";
            mockMvc.perform(staff.authorize(get(desk)))
                    .andExpect(status().isOk())
                    .andExpect(content().bytes(EvidenceSamples.pdf()));
            vn.unicom.thi360.identity.spi.UserDeleted persisted;
            try (var gate = jdbc.getDataSource().getConnection()) {
                gate.setAutoCommit(false);
                try (var fence =
                        gate.prepareStatement(
                                "SELECT id FROM support.ticket WHERE id=? FOR UPDATE")) {
                    fence.setObject(1, ticket);
                    fence.executeQuery().close();
                }
                try {
                    mockMvc.perform(
                                    learner.authorize(post("/api/v1/me/account/deletion"))
                                            .contentType("application/json")
                                            .content(
                                                    mapper.writeValueAsBytes(
                                                            java.util.Map.of(
                                                                    "currentPassword", PASSWORD))))
                            .andExpect(status().isNoContent());
                    assertThat(
                                    jdbc.queryForObject(
                                            "SELECT state FROM support.ticket WHERE id=?",
                                            String.class,
                                            ticket))
                            .isEqualTo("NEW");
                    mockMvc.perform(staff.authorize(get(desk))).andExpect(status().isNotFound());
                    mockMvc.perform(learner.authorize(get(file(ordinary))))
                            .andExpect(status().isUnauthorized());
                    String payload =
                            jdbc.queryForObject(
                                    "SELECT payload::text FROM shared.outbox_event WHERE topic=?"
                                        + " AND payload->>'userId'=?",
                                    String.class,
                                    vn.unicom.thi360.identity.spi.UserDeleted.OUTBOX_TOPIC,
                                    originalOwner.getId().toString());
                    persisted =
                            mapper.readValue(
                                    payload, vn.unicom.thi360.identity.spi.UserDeleted.class);
                } finally {
                    gate.rollback();
                }
            }
            relay.relayBatch();
            events.publishEvent(persisted);
            events.publishEvent(persisted);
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
            var registeredAgain =
                    registrations
                            .register(
                                    registrations.body(username, email),
                                    SelfRegistrationSupport.freshIp())
                            .andExpect(status().isCreated())
                            .andReturn()
                            .getResponse();
            assertThat(registrations.accountId(username)).isNotEqualTo(originalOwner.getId());
            var fresh =
                    registeredAgain.getCookie(
                            vn.unicom.thi360.shared.security.AuthCookieService.ACCESS_TOKEN_COOKIE);
            mockMvc.perform(get(file(ordinary)).cookie(fresh)).andExpect(status().isNotFound());
            mockMvc.perform(get(BASE + "/tickets/" + ticket).cookie(fresh))
                    .andExpect(status().isNotFound());
        } else {
            jdbc.update(
                    "UPDATE support.evidence SET received_at=received_at-interval '90 days' WHERE"
                            + " id=?",
                    id);
        }
        cleanup.sweep();
        assertThat(exists(id)).isTrue();
        assertThat(exists(ordinary)).isEqualTo(!deleteOwner);
        mockMvc.perform(staff.authorize(delete(holds + "/" + caseId)).header("Origin", adminOrigin))
                .andExpect(status().isNoContent());
        mockMvc.perform(staff.authorize(get(sealed))).andExpect(status().isNotFound());
        cleanup.sweep();
        assertThat(exists(id)).isFalse();
    }

    @org.springframework.beans.factory.annotation.Autowired
    vn.unicom.thi360.support.evidence.EvidenceRetention cleanup;

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.context.ApplicationEventPublisher events;

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.data.redis.core.StringRedisTemplate redis;

    @org.springframework.beans.factory.annotation.Autowired
    vn.unicom.thi360.shared.outbox.OutboxRelay relay;

    private UUID grant(UUID custodian, String action, UUID caseId, UUID ticket, UUID file) {
        UUID grant = UUID.randomUUID();
        jdbc.update(
                """
INSERT INTO identity.ops_delegation(id,owner_realm,owner_id,action,case_id,source_id,source_revision,item_ids,
          valid_from,valid_until,grantor_realm,grantor_id,basis_id)
SELECT ?,'APP',?,?,?,?,version,ARRAY[id],now()-interval '1 minute',now()+interval '1 hour','MASTER',?,?
FROM support.evidence WHERE id=?
""",
                grant,
                custodian,
                action,
                caseId,
                ticket,
                UUID.randomUUID(),
                UUID.randomUUID(),
                file);
        return grant;
    }

    private Session deskLogin(UUID team) throws Exception {
        UUID role = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO identity.role(id,code,code_normalized,name,access) VALUES(?,?,?,?,1)",
                role,
                role.toString(),
                role.toString(),
                "File fixture");
        jdbc.update(
                "INSERT INTO identity.user_role(user_id,role_id) VALUES(?,?)",
                account.getId(),
                role);
        jdbc.update(
                "INSERT INTO identity.role_permission(role_id,permission_id) SELECT ?,id FROM"
                        + " identity.permission WHERE code IN ('SUPPORT.VIEW','SUPPORT.MODIFY')",
                role);
        jdbc.update(
                "INSERT INTO identity.ops_group_grant(realm,principal_id,kind,group_key)"
                        + " VALUES('APP',?,'QUEUE',?)",
                account.getId(),
                team.toString());
        return login(true, WEB);
    }
}
