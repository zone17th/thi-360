import java.net.URI;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
public class BucketCheck {
    public static void main(String[] args) {
        String name=System.getenv("THI360_SUPPORT_EVIDENCE_BUCKET");
        if(!name.matches("duo-[a-f0-9]{32}-evidence")) throw new IllegalArgumentException();
        try(var s=S3Client.builder().region(Region.US_EAST_1).forcePathStyle(true)
                .endpointOverride(URI.create("http://127.0.0.1:24107"))
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(
                    System.getenv("THI360_S3_ACCESS_KEY"),System.getenv("THI360_S3_SECRET_KEY")))).build()) {
            s.createBucket(b->b.bucket(name));
            s.headBucket(b->b.bucket(name));
            if(!s.listObjectsV2(b->b.bucket(name)).contents().isEmpty())throw new IllegalStateException("Nonempty evidence bucket");
        }
    }
}
