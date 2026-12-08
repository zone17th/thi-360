package vn.unicom.thi360.commerce.bundle.infrastructure;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Daily sweep of bundle cover images that are no longer referenced by any bundle working copy, published version or
 * storefront row (mirrors {@code thi360.exam.cover-cleanup}).
 */
@ConfigurationProperties(prefix = "thi360.commerce.bundle-cover-cleanup")
public record BundleCoverCleanupProperties(
        @DefaultValue("P7D") Duration orphanAge,
        @DefaultValue("PT24H") Duration interval,
        @DefaultValue("100") int batchSize,
        @DefaultValue("PT1H") Duration deleteLease) {
    public BundleCoverCleanupProperties {
        if (orphanAge.isNegative() || interval.isZero() || interval.isNegative() || batchSize < 1
                || deleteLease.isZero() || deleteLease.isNegative()) {
            throw new IllegalArgumentException("invalid bundle cover cleanup settings");
        }
    }
}
