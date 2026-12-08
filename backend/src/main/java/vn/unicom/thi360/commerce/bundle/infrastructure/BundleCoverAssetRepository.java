package vn.unicom.thi360.commerce.bundle.infrastructure;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.unicom.thi360.commerce.bundle.domain.BundleCoverAsset;

public interface BundleCoverAssetRepository extends JpaRepository<BundleCoverAsset, UUID> {

    /**
     * Locks an unattached cover row (not yet owned by any bundle and not claimed for deletion) so attaching it on
     * bundle creation serializes with cleanup and concurrent requests.
     */
    @Query(value = "SELECT a.id FROM commerce.bundle_cover_asset a WHERE a.id = :id AND a.bundle_id IS NULL "
            + "AND a.delete_requested_at IS NULL FOR UPDATE", nativeQuery = true)
    Optional<UUID> lockAttachableForCreate(@Param("id") UUID id);

    /**
     * Locks a cover row that is either unattached or already belongs to {@code bundleId}, and not claimed for deletion.
     */
    @Query(value = "SELECT a.id FROM commerce.bundle_cover_asset a WHERE a.id = :id "
            + "AND (a.bundle_id IS NULL OR a.bundle_id = :bundleId) "
            + "AND a.delete_requested_at IS NULL FOR UPDATE", nativeQuery = true)
    Optional<UUID> lockAttachableForUpdate(@Param("id") UUID id, @Param("bundleId") UUID bundleId);

    /** Binds the cover to {@code bundleId} and clears any orphan marker now that it is in use. */
    @Modifying
    @Query(value = "UPDATE commerce.bundle_cover_asset SET bundle_id = :bundleId, orphaned_at = NULL WHERE id = :id",
            nativeQuery = true)
    int attachToBundle(@Param("id") UUID id, @Param("bundleId") UUID bundleId);
}
