package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;

import java.util.*;
import java.util.concurrent.*;

class EvidenceAdmissionIT extends EvidenceHttpFixture {
    @Test
    void downloadRepresentationMatchesSelectedFileWithoutTextEncoding() throws Exception {
        var session = login(false, ANDROID);
        for (var sample :
                Map.of(
                                "image/png",
                                EvidenceSamples.png(1024),
                                "image/jpeg",
                                EvidenceSamples.jpeg(),
                                "application/pdf",
                                EvidenceSamples.pdf())
                        .entrySet()) {
            byte[] original = sample.getValue();
            String type = sample.getKey(), intent = key();
            UUID id = accepted(upload(session, ANDROID, intent, key(), type, original));
            bind(session, ANDROID, intent, "raw fixture", id);
            var bytes =
                    mockMvc.perform(session.authorize(get(file(id))).accept(type))
                            .andExpect(status().isOk())
                            .andExpect(content().contentType(type))
                            .andExpect(content().bytes(original))
                            .andReturn()
                            .getResponse()
                            .getContentAsByteArray();
            if (type.startsWith("image/"))
                assertThat(javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(bytes)))
                        .isNotNull();
            else
                assertThat(new String(bytes, java.nio.charset.StandardCharsets.US_ASCII))
                        .startsWith("%PDF-1.4")
                        .endsWith("%%EOF\n");
            mockMvc.perform(session.authorize(head(file(id))))
                    .andExpect(status().isOk())
                    .andExpect(header().longValue("Content-Length", original.length))
                    .andExpect(content().bytes(new byte[0]));
        }
    }

    @Test
    void bothVerifiedNativeChannelsFollowTheirOwnReleaseAndWritesAreObservable() throws Exception {
        var android = login(false, ANDROID);
        var ios = login(false, IOS);
        var unknown = login(false, null);
        var nativeAtWeb = login(true, ANDROID);
        for (var enabled : List.of(ANDROID, IOS)) {
            releases(enabled);
            var admitted = enabled == ANDROID ? android : ios;
            var closed = enabled == ANDROID ? ios : android;
            var closedProof = enabled == ANDROID ? IOS : ANDROID;
            String intent = key();
            var file = accepted(upload(admitted, enabled, intent, key(), "image/png", PNG));
            assertThat(exists(file)).isTrue();
            bind(admitted, enabled, intent, "admitted", file);
            long rows = jdbc.queryForObject("SELECT count(*) FROM support.evidence", Long.class);
            int keys = bucket.listObjectsV2(b -> b.bucket(BUCKET)).keyCount();
            for (var denied :
                    List.of(
                            Map.entry(closed, closedProof),
                            Map.entry(unknown, enabled),
                            Map.entry(admitted, closedProof),
                            Map.entry(nativeAtWeb, WEB))) {
                upload(denied.getKey(), denied.getValue(), key(), key(), "image/png", PNG)
                        .andExpect(status().isForbidden());
            }
            assertThat(jdbc.queryForObject("SELECT count(*) FROM support.evidence", Long.class))
                    .isEqualTo(rows);
            assertThat(bucket.listObjectsV2(b -> b.bucket(BUCKET)).keyCount()).isEqualTo(keys);
        }
    }

    @Test
    void concurrentPutsEnforceThreeAndReplayBindsOnlyOriginalBytes() throws Exception {
        var s = login(false, ANDROID);
        String intent = key();
        byte[] bytes = EvidenceSamples.png(10 * 1024 * 1024);
        var start = new CyclicBarrier(4);
        var ids = new ArrayList<UUID>();
        String replay = null;
        try (var pool = Executors.newFixedThreadPool(4)) {
            var requests =
                    new ArrayList<Future<org.springframework.mock.web.MockHttpServletResponse>>();
            for (int i = 0; i < 4; i++) {
                String fileKey = Integer.toString(i);
                requests.add(
                        pool.submit(
                                () -> {
                                    start.await(10, TimeUnit.SECONDS);
                                    return upload(s, ANDROID, intent, fileKey, "image/png", bytes)
                                            .andReturn()
                                            .getResponse();
                                }));
            }
            for (int i = 0; i < 4; i++) {
                var response = requests.get(i).get(45, TimeUnit.SECONDS);
                if (response.getStatus() == 409) continue;
                assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(200);
                replay = Integer.toString(i);
                ids.add(
                        UUID.fromString(
                                mapper.readTree(response.getContentAsByteArray())
                                        .required("fileId")
                                        .asText()));
            }
        }
        assertThat(ids).hasSize(3);
        assertThat(accepted(upload(s, ANDROID, intent, replay, "image/png", bytes)))
                .isEqualTo(ids.getLast());
        upload(s, ANDROID, intent, replay, "image/png", PNG).andExpect(status().isConflict());
        bind(s, ANDROID, intent, "three files", ids.toArray(UUID[]::new));
        for (UUID id : ids) {
            assertThat(exists(id)).isTrue();
            mockMvc.perform(s.authorize(head(file(id))))
                    .andExpect(status().isOk())
                    .andExpect(header().longValue("Content-Length", bytes.length));
        }
    }

    @Test
    void rejectsSizeAndTypeAndNeverServesPendingOrRejectedBytes() throws Exception {
        var s = login(false, ANDROID);
        String intent = key();
        upload(s, ANDROID, intent, key(), "image/png", Arrays.copyOf(PNG, 10485761))
                .andExpect(status().is4xxClientError());
        upload(s, ANDROID, intent, key(), "image/jpeg", PNG).andExpect(status().is4xxClientError());
        for (int value : new int[] {98, 99}) {
            byte[] input = Arrays.copyOf(PNG, PNG.length + 1);
            input[PNG.length] = (byte) value;
            var result =
                    upload(s, ANDROID, intent, key(), "image/png", input)
                            .andExpect(status().isOk())
                            .andExpect(
                                    jsonPath("$.state").value(value == 98 ? "PENDING" : "REJECTED"))
                            .andReturn()
                            .getResponse();
            UUID id =
                    UUID.fromString(
                            mapper.readTree(result.getContentAsString())
                                    .required("fileId")
                                    .asText());
            mockMvc.perform(s.authorize(get(file(id)))).andExpect(status().isNotFound());
        }
        bind(s, ANDROID, key(), "text only");
    }
}
