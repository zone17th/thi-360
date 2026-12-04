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
        var owner = account;
        String intent = key(), marker = "synthetic-sensitive-" + key();
        UUID id = accepted(upload(s, ANDROID, intent, key(), "image/png", PNG));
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
        account = owner;
        UUID team =
                jdbc.queryForObject(
                        "SELECT queue_id FROM support.ticket WHERE id=?", UUID.class, ticket);
        UUID role = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO identity.role(id,code,code_normalized,name,access) VALUES(?,?,?,?,1)",
                role,
                role.toString(),
                role.toString(),
                "File fixture");
        jdbc.update(
                "INSERT INTO identity.user_role(user_id,role_id) VALUES(?,?)", owner.getId(), role);
        jdbc.update(
                "INSERT INTO identity.role_permission(role_id,permission_id) SELECT ?,id FROM"
                        + " identity.permission WHERE code IN ('SUPPORT.VIEW','SUPPORT.MODIFY')",
                role);
        jdbc.update(
                "INSERT INTO identity.ops_group_grant(realm,principal_id,kind,group_key)"
                        + " VALUES('APP',?,'QUEUE',?)",
                owner.getId(),
                team.toString());
        var staff = login(false, ANDROID);
        String desk = "/api/v1/admin/support/files/" + id + "/content";
        mockMvc.perform(staff.authorize(get(desk)))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PNG));
        jdbc.update(
                "DELETE FROM identity.ops_group_grant WHERE principal_id=? AND group_key=?",
                owner.getId(),
                team.toString());
        mockMvc.perform(staff.authorize(get(desk))).andExpect(status().isNotFound());
        jdbc.update(
                "INSERT INTO identity.ops_group_grant(realm,principal_id,kind,group_key)"
                        + " VALUES('APP',?,'QUEUE',?)",
                owner.getId(),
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
}
