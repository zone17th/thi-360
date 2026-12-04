package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.net.URI;
import java.net.http.*;
import java.util.UUID;

class EvidenceReadRevocationIT extends EvidenceHttpFixture {
    @Value("${thi360.security.admin-origins[0]}")
    String adminOrigin;

    @Test
    void applicationReturnsBytesThenQuarantineRevokesTheSameLinkAndMessage() throws Exception {
        var s = login(false, ANDROID);
        String intent = key(), marker = "synthetic-sensitive-" + key();
        UUID id = accepted(upload(s, ANDROID, intent, key(), "image/png", PNG));
        UUID duplicate = accepted(upload(s, ANDROID, key(), key(), "image/png", PNG));
        UUID ticket = bind(s, ANDROID, intent, marker, id);
        UUID message =
                jdbc.queryForObject(
                        "SELECT id FROM support.message WHERE ticket_id=?", UUID.class, ticket);
        mockMvc.perform(s.authorize(get(file(id))))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PNG))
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
                .andExpect(content().bytes(PNG));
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
        var learner = login(false, ANDROID);
        var originalOwner = account;
        String intent = key();
        UUID id = accepted(upload(learner, ANDROID, intent, key(), "image/png", PNG));
        UUID ticket = bind(learner, ANDROID, intent, "hold fixture", id);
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
            jdbc.update(
                    "UPDATE identity.user_account SET deleted_at=now() WHERE id=?",
                    originalOwner.getId());
            events.publishEvent(
                    new vn.unicom.thi360.identity.spi.UserDeleted(
                            originalOwner.getId(),
                            originalOwner.getUsername(),
                            java.time.Instant.now(),
                            originalOwner.getId()));
        } else {
            jdbc.update(
                    "UPDATE support.evidence SET received_at=received_at-interval '90 days' WHERE"
                            + " id=?",
                    id);
        }
        cleanup.sweep();
        assertThat(exists(id)).isTrue();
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
        return login(true, null);
    }
}
