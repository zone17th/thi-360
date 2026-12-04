package vn.unicom.thi360.support.evidence;

import jakarta.annotation.PreDestroy;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import vn.unicom.thi360.shared.storage.*;

import java.util.UUID;

@Component
@ConditionalOnProperty(name = "thi360.support.evidence.bucket")
class EvidenceObjects {
    private final S3ObjectStorage storage;

    EvidenceObjects(S3Properties s3, @Value("${thi360.support.evidence.bucket}") String bucket) {
        if (bucket.isBlank() || bucket.equals(s3.bucket()))
            throw new IllegalArgumentException("Dedicated evidence bucket required");
        storage =
                new S3ObjectStorage(
                        new S3Properties(
                                s3.mode(),
                                s3.endpoint(),
                                bucket,
                                s3.accessKey(),
                                s3.secretKey(),
                                s3.region(),
                                false,
                                s3.poolMax(),
                                s3.poolAcquireTimeout()),
                        null);
    }

    ObjectStorage store() {
        return storage;
    }

    static String key(UUID id) {
        return "support/" + id;
    }

    @PreDestroy
    void close() {
        storage.close();
    }
}
