package vn.unicom.thi360.commerce.bundle.infrastructure;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.unicom.thi360.commerce.bundle.application.BundleCoverCleanup;

/** Worker schedule of {@link BundleCoverCleanup}: once a day. */
@Component
@Profile("worker")
@ConditionalOnProperty(name = "thi360.commerce.scheduling.enabled", havingValue = "true", matchIfMissing = true)
class BundleCoverCleanupJob {
    private final BundleCoverCleanup cleanup;

    BundleCoverCleanupJob(BundleCoverCleanup cleanup) {
        this.cleanup = cleanup;
    }

    @Scheduled(fixedDelayString = "${thi360.commerce.bundle-cover-cleanup.interval:PT24H}",
            initialDelayString = "${thi360.commerce.bundle-cover-cleanup.interval:PT24H}")
    void sweep() {
        cleanup.run();
    }
}
