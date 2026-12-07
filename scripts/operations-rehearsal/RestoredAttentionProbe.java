package vn.unicom.thi360.rehearsal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Instant;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.unicom.thi360.commerce.admin.infrastructure.AdminOrderQueryRepository;

/** Call the reader in the mounted JAR. Both versions receive the same read-only account and threshold. */
public final class RestoredAttentionProbe {
    public static void main(String[] args) throws Exception {
        var ds = new DriverManagerDataSource("jdbc:postgresql://pg:5432/candidate_copy",
                "roll_api", System.getenv("ROLL_API_PASSWORD"));
        var jdbc = new NamedParameterJdbcTemplate(ds);
        var scope = jdbc.getJdbcTemplate().queryForObject(
                "select current_user || ':' || current_setting('transaction_read_only')", String.class);
        if (!"roll_api:on".equals(scope)) throw new IllegalStateException("Expected the read-only fixture role");
        var summary = new AdminOrderQueryRepository(jdbc).getAttentionSummary(Instant.parse(args[0]));
        System.out.println("ATTENTION " + new ObjectMapper().registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS).writeValueAsString(summary));
    }
}
