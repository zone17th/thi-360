package vn.unicom.thi360.commerce.bundle.application;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.unicom.thi360.commerce.bundle.infrastructure.BundleCoverCleanupProperties;
import vn.unicom.thi360.shared.storage.ObjectStorage;

/**
 * Removes bundle cover images no longer referenced by any bundle working copy, published bundle version, or
 * storefront product row (mirrors {@code ExamCoverCleanup}).
 */
@Service
public class BundleCoverCleanup {
    private static final Logger log = LoggerFactory.getLogger("thi360.job");
    private static final String UNUSED = "NOT EXISTS (SELECT 1 FROM commerce.bundle b WHERE b.cover_asset_id = a.id) "
            + "AND NOT EXISTS (SELECT 1 FROM commerce.bundle_version v WHERE v.snapshot->>'coverAssetId' = a.id::text) "
            + "AND NOT EXISTS (SELECT 1 FROM commerce.storefront_product sp WHERE sp.cover_asset_id = a.id)";
    private static final String CLAIMABLE = "(c.delete_claimed_until IS NULL OR c.delete_claimed_until <= ?) AND ("
            + "c.delete_requested_at IS NOT NULL OR (c.orphaned_at <= ? "
            + "AND NOT EXISTS (SELECT 1 FROM commerce.bundle b WHERE b.cover_asset_id = c.id) "
            + "AND NOT EXISTS (SELECT 1 FROM commerce.bundle_version v WHERE v.snapshot->>'coverAssetId' = c.id::text) "
            + "AND NOT EXISTS (SELECT 1 FROM commerce.storefront_product sp WHERE sp.cover_asset_id = c.id)))";

    private final JdbcTemplate jdbc;
    private final ObjectStorage storage;
    private final BundleCoverCleanupProperties properties;
    private final Clock clock;
    private final TransactionTemplate transaction;

    public BundleCoverCleanup(
            JdbcTemplate jdbc,
            ObjectStorage storage,
            BundleCoverCleanupProperties properties,
            Clock clock,
            PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.storage = storage;
        this.properties = properties;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    private record Claimed(UUID id, String objectKey) { }

    /** One sweep; returns how many bundle covers it deleted (row and object). */
    public int run() {
        Instant now = Instant.now(clock);
        Timestamp stamp = Timestamp.from(now);
        Timestamp cutoff = Timestamp.from(now.minus(properties.orphanAge()));
        Timestamp lease = Timestamp.from(now.plus(properties.deleteLease()));
        List<Claimed> claimed = transaction.execute(status -> {
            jdbc.update("UPDATE commerce.bundle_cover_asset a SET orphaned_at = ? "
                    + "WHERE a.orphaned_at IS NULL AND a.delete_requested_at IS NULL AND " + UNUSED, stamp);
            jdbc.update("UPDATE commerce.bundle_cover_asset a SET orphaned_at = NULL "
                    + "WHERE a.orphaned_at IS NOT NULL AND a.delete_requested_at IS NULL AND NOT (" + UNUSED + ")");
            return jdbc.query(
                    "UPDATE commerce.bundle_cover_asset a SET delete_requested_at = COALESCE(a.delete_requested_at, ?), "
                            + "delete_claimed_until = ? WHERE a.id IN (SELECT c.id FROM commerce.bundle_cover_asset c WHERE "
                            + CLAIMABLE
                            + " ORDER BY COALESCE(c.delete_requested_at, c.orphaned_at) LIMIT ? FOR UPDATE SKIP LOCKED) "
                            + "RETURNING a.id, a.object_key",
                    (rs, n) -> new Claimed(rs.getObject(1, UUID.class), rs.getString(2)),
                    stamp, lease, stamp, cutoff, properties.batchSize());
        });
        if (claimed == null) return 0;
        int deleted = 0;
        for (Claimed cover : claimed) {
            try {
                storage.delete(cover.objectKey());
            } catch (RuntimeException e) {
                log.atWarn().setCause(e).addKeyValue("objectKey", cover.objectKey())
                        .log("Could not delete a bundle cover object, retried by the next sweep");
                release(cover);
                continue;
            }
            jdbc.update("DELETE FROM commerce.bundle_cover_asset WHERE id = ? AND delete_requested_at IS NOT NULL",
                    cover.id());
            deleted++;
        }
        if (deleted > 0) log.atInfo().addKeyValue("deleted", deleted).log("Bundle cover cleanup");
        return deleted;
    }

    private void release(Claimed cover) {
        try {
            jdbc.update("UPDATE commerce.bundle_cover_asset SET delete_claimed_until = NULL WHERE id = ?", cover.id());
        } catch (RuntimeException e) {
            log.atWarn().setCause(e).addKeyValue("objectKey", cover.objectKey())
                    .log("Could not release a bundle cover claim");
        }
    }
}
