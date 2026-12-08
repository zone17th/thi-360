package vn.unicom.thi360.commerce.bundle.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * One uploaded cover image of a bundle. The bytes live in the private object bucket under {@code objectKey}.
 * {@code bundleId} is {@code null} when uploaded from the create-bundle screen before the bundle row exists, and is
 * bound when the bundle is created or updated with this asset.
 */
@Entity
@Table(name = "bundle_cover_asset", schema = "commerce")
public class BundleCoverAsset {
    /** The key prefix of every bundle cover object in the private bucket. */
    public static final String KEY_PREFIX = "bundle-covers/";

    @Id
    private UUID id;

    @Column(name = "bundle_id")
    private UUID bundleId;

    @Column(name = "object_key", nullable = false)
    private String objectKey;

    @Column(name = "content_type", nullable = false)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(nullable = false)
    private int width;

    @Column(nullable = false)
    private int height;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "orphaned_at")
    private Instant orphanedAt;

    protected BundleCoverAsset() {
    }

    public BundleCoverAsset(
            UUID id,
            UUID bundleId,
            String objectKey,
            String contentType,
            long sizeBytes,
            int width,
            int height,
            Instant now,
            UUID createdBy) {
        this.id = id;
        this.bundleId = bundleId;
        this.objectKey = objectKey;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
        this.width = width;
        this.height = height;
        this.createdAt = now;
        this.createdBy = createdBy;
    }

    public UUID getId() { return id; }
    public UUID getBundleId() { return bundleId; }
    public String getObjectKey() { return objectKey; }
    public String getContentType() { return contentType; }
    public long getSizeBytes() { return sizeBytes; }
    public int getWidth() { return width; }
    public int getHeight() { return height; }
    public Instant getCreatedAt() { return createdAt; }
    public UUID getCreatedBy() { return createdBy; }
    public Instant getOrphanedAt() { return orphanedAt; }
}
