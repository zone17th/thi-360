package vn.unicom.thi360.identity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

import java.util.UUID;

class EvidenceVerifiedChannelAdmissionIT extends IntakeSessionFixture {
    @Test
    void closedVerifiedChannelRefusesUploadBeforeRecordingAnIntent() throws Exception {
        var session = login(false, IOS);
        releases(ANDROID);
        String path = "/api/v1/me/support/uploads/" + UUID.randomUUID() + "/" + UUID.randomUUID();
        var req =
                session.authorize(put(path)).contentType("image/png").content(new byte[] {1, 2, 3});
        req.header(
                HEADER, IOS.proof(account.getId(), session.sid(), "PUT", path, challenges.issue()));
        mockMvc.perform(req).andExpect(status().isForbidden());
    }
}
