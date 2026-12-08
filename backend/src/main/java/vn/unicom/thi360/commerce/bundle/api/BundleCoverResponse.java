package vn.unicom.thi360.commerce.bundle.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

@Schema(name = "BundleCoverUpload")
public record BundleCoverResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID assetId,
        @Schema(description = "Opens the uploaded cover; the cover is attached when creating or updating the bundle",
                requiredMode = Schema.RequiredMode.REQUIRED) String url) {
}
