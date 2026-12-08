package vn.unicom.thi360.commerce.bundle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import vn.unicom.thi360.commerce.bundle.application.BundleCoverCleanup;
import vn.unicom.thi360.commerce.bundle.domain.BundleCoverAsset;
import vn.unicom.thi360.commerce.storefront.application.StorefrontProjector;
import vn.unicom.thi360.shared.storage.ObjectStorage;

/**
 * UNI-1786: Kiểm thử tích hợp ảnh bìa bộ đề — tải lên, gắn/gỡ/chặn gắn chéo bộ đề, công khai storefront,
 * và dọn ảnh bỏ dở ({@link BundleCoverCleanup}).
 */
class BundleCoverIT extends AbstractBundleIT {

    @Autowired
    private ObjectStorage storage;

    @Autowired
    private BundleCoverCleanup cleanup;

    private final List<UUID> trackedCoverIds = new ArrayList<>();
    private final List<UUID> coverBundleIds = new ArrayList<>();

    @AfterEach
    void cleanCovers() {
        for (UUID bundleId : coverBundleIds) {
            jdbc.update("UPDATE commerce.bundle SET cover_asset_id = NULL WHERE id = ?", bundleId);
        }
        coverBundleIds.clear();
        for (UUID assetId : trackedCoverIds) {
            storage.delete(BundleCoverAsset.KEY_PREFIX + assetId);
            jdbc.update("DELETE FROM commerce.bundle_cover_asset WHERE id = ?", assetId);
        }
        trackedCoverIds.clear();
    }

    @Test
    void uploadAttachPublishServePubliclyAndRejectCrossBundleOrClaimedCover() throws Exception {
        var auth = bundleAdmin();
        UUID hsaId = kindItem("HSA");
        BundleExamBuilder e1 = partExam("HSA", "TOAN");
        BundleExamBuilder e2 = subjectExam("HSA", "LY");
        serve(e1);
        serve(e2);

        // 1. Tải ảnh (kể cả tệp đổi đuôi — nhận theo chữ ký byte) và xem trước admin với header an toàn
        byte[] webp = new ClassPathResource("exam/cover-600x500.webp").getContentAsByteArray();
        UUID cover1 = uploadCover("renamed.bin", "application/octet-stream", webp, auth);
        var preview = mockMvc.perform(get(ADMIN_BASE + "/covers/" + cover1).with(auth))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse();
        assertThat(preview.getContentType()).isEqualTo("image/webp");
        assertThat(preview.getContentAsByteArray()).isEqualTo(webp);

        // Ảnh chưa công bố trên storefront -> endpoint công khai trả 404
        mockMvc.perform(get(STOREFRONT_BASE + "/covers/" + cover1).header("X-Forwarded-For", newClientIp()))
                .andExpect(status().isNotFound());

        // 2. Tạo bộ đề gắn cover1 -> bundle_id được gán, trả coverAssetId & coverUrl
        String code1 = "CVR-B1-" + shortToken();
        Map<String, Object> req1 = createPayload(code1, "Bộ đề Có Ảnh 1", hsaId, List.of(e1.examId, e2.examId));
        req1.put("coverAssetId", cover1);
        JsonNode created1 = createBundle(req1, auth);
        UUID bundle1Id = UUID.fromString(created1.path("id").asText());
        coverBundleIds.add(bundle1Id);
        assertThat(created1.path("coverAssetId").asText()).isEqualTo(cover1.toString());
        assertThat(created1.path("coverUrl").asText()).isEqualTo(ADMIN_BASE + "/covers/" + cover1);
        assertThat(jdbc.queryForObject("SELECT bundle_id FROM commerce.bundle_cover_asset WHERE id = ?",
                UUID.class, cover1)).isEqualTo(bundle1Id);

        // 3. Chặn gắn cover1 đã thuộc bộ đề khác khi tạo bộ đề mới (422 BUNDLE_COVER_NOT_FOUND)
        Map<String, Object> stealReq = createPayload("CVR-ST-" + shortToken(), "Bộ đề Gắn Chéo", hsaId,
                List.of(e1.examId, e2.examId));
        stealReq.put("coverAssetId", cover1);
        performCreate(stealReq, auth)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("BUNDLE_COVER_NOT_FOUND"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("coverAssetId"));

        // 4. Chặn gắn ảnh đã bị đánh dấu xóa (delete_requested_at IS NOT NULL)
        UUID claimedCover = uploadCover("claimed.png", "image/png", pngBytes(500, 500), auth);
        jdbc.update("UPDATE commerce.bundle_cover_asset SET delete_requested_at = now() WHERE id = ?", claimedCover);
        Map<String, Object> claimedReq = createPayload("CVR-CL-" + shortToken(), "Bộ đề Ảnh Đang Xóa", hsaId,
                List.of(e1.examId, e2.examId));
        claimedReq.put("coverAssetId", claimedCover);
        performCreate(claimedReq, auth)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("BUNDLE_COVER_NOT_FOUND"));

        // 5. Công bố bộ đề -> storefront trả coverUrl và phục vụ ảnh công khai 200
        long rev1 = created1.path("revision").asLong();
        performPublish(bundle1Id, rev1, auth).andExpect(status().isOk());
        String expectedPublicUrl = StorefrontProjector.COVER_URL_PREFIX + cover1;
        mockMvc.perform(get(STOREFRONT_BASE + "/products/" + code1).header("X-Forwarded-For", newClientIp()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coverUrl").value(expectedPublicUrl));
        var publicImg = mockMvc.perform(get(expectedPublicUrl).header("X-Forwarded-For", newClientIp()))
                .andExpect(status().isOk())
                .andReturn().getResponse();
        assertThat(publicImg.getContentType()).isEqualTo("image/webp");
        assertThat(publicImg.getContentAsByteArray()).isEqualTo(webp);

        // 6. Cập nhật bỏ ảnh (coverAssetId = null) -> chi tiết trả null
        JsonNode refreshed = mapper.readTree(mockMvc.perform(get(ADMIN_BASE + "/" + bundle1Id).with(auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        Map<String, Object> clearReq = createPayload(code1, "Bộ đề Đã Gỡ Ảnh", hsaId, List.of(e1.examId, e2.examId));
        clearReq.put("expectedRevision", refreshed.path("revision").asLong());
        performUpdate(bundle1Id, clearReq, auth)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coverAssetId").value(nullValue()))
                .andExpect(jsonPath("$.coverUrl").value(nullValue()));
    }

    @Test
    void cleanupDeletesExpiredAbandonedCoverAndPreservesReferencedCovers() throws Exception {
        var auth = bundleAdmin();
        UUID hsaId = kindItem("HSA");
        BundleExamBuilder e1 = partExam("HSA", "TOAN");
        BundleExamBuilder e2 = subjectExam("HSA", "LY");
        serve(e1);
        serve(e2);

        UUID freshAbandoned = uploadCover("fresh.png", "image/png", pngBytes(500, 500), auth);
        UUID expiredAbandoned = uploadCover("expired.png", "image/png", pngBytes(500, 500), auth);
        UUID publishedCover = uploadCover("published.png", "image/png", pngBytes(500, 500), auth);
        UUID workingCover = uploadCover("working.png", "image/png", pngBytes(500, 500), auth);

        // Tạo và công bố bộ đề với publishedCover, sau đó đổi bản nháp sang workingCover
        String code = "CVR-CLN-" + shortToken();
        Map<String, Object> req = createPayload(code, "Bộ đề Dọn Rác", hsaId, List.of(e1.examId, e2.examId));
        req.put("coverAssetId", publishedCover);
        JsonNode created = createBundle(req, auth);
        UUID bundleId = UUID.fromString(created.path("id").asText());
        coverBundleIds.add(bundleId);
        String pubJson = performPublish(bundleId, created.path("revision").asLong(), auth)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long revAfterPub = mapper.readTree(pubJson).path("revision").asLong();

        Map<String, Object> upd = createPayload(code, "Bộ đề Dọn Rác v2", hsaId, List.of(e1.examId, e2.examId));
        upd.put("expectedRevision", revAfterPub);
        upd.put("coverAssetId", workingCover);
        performUpdate(bundleId, upd, auth).andExpect(status().isOk());

        // Đặt orphaned_at > 7 ngày cho expiredAbandoned, publishedCover và workingCover
        Timestamp oldStamp = Timestamp.from(Instant.now().minus(Duration.ofDays(8)));
        jdbc.update("UPDATE commerce.bundle_cover_asset SET orphaned_at = ? WHERE id IN (?, ?, ?)",
                oldStamp, expiredAbandoned, publishedCover, workingCover);

        cleanup.run();

        // expiredAbandoned bị xóa cả dòng DB lẫn object storage
        assertThat(coverExists(expiredAbandoned)).isFalse();
        assertThat(storage.exists(BundleCoverAsset.KEY_PREFIX + expiredAbandoned)).isFalse();

        // freshAbandoned mới được đóng dấu orphaned_at lần đầu, chưa bị xóa
        assertThat(coverExists(freshAbandoned)).isTrue();
        assertThat(jdbc.queryForObject("SELECT orphaned_at FROM commerce.bundle_cover_asset WHERE id = ?",
                Timestamp.class, freshAbandoned)).isNotNull();

        // publishedCover (trong bundle_version + storefront_product) và workingCover (trong bundle) đều được giữ và xóa dấu orphaned_at
        assertThat(coverExists(publishedCover)).isTrue();
        assertThat(storage.exists(BundleCoverAsset.KEY_PREFIX + publishedCover)).isTrue();
        assertThat(jdbc.queryForObject("SELECT orphaned_at FROM commerce.bundle_cover_asset WHERE id = ?",
                Timestamp.class, publishedCover)).isNull();

        assertThat(coverExists(workingCover)).isTrue();
        assertThat(storage.exists(BundleCoverAsset.KEY_PREFIX + workingCover)).isTrue();
        assertThat(jdbc.queryForObject("SELECT orphaned_at FROM commerce.bundle_cover_asset WHERE id = ?",
                Timestamp.class, workingCover)).isNull();
    }

    private UUID uploadCover(
            String filename,
            String contentType,
            byte[] bytes,
            org.springframework.test.web.servlet.request.RequestPostProcessor auth) throws Exception {
        String body = mockMvc.perform(multipart(ADMIN_BASE + "/covers")
                        .file(new MockMultipartFile("file", filename, contentType, bytes))
                        .with(auth))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(mapper.readTree(body).path("assetId").asText());
        trackedCoverIds.add(id);
        return id;
    }

    private boolean coverExists(UUID id) {
        return jdbc.queryForObject("SELECT count(*) FROM commerce.bundle_cover_asset WHERE id = ?", Long.class, id) == 1;
    }

    private static byte[] pngBytes(int width, int height) throws IOException {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }
}
