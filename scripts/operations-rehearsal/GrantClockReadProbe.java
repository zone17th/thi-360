package vn.unicom.thi360.rehearsal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.unicom.thi360.commerce.order.supportref.PurchaseGrantClocks;

/** Use the candidate JAR's actual order reader. This fixture has no writer credential. */
public final class GrantClockReadProbe {
    public static void main(String[] args) throws Exception {
        if (args.length != 1 || !java.util.Set.of("source","candidate_copy").contains(args[0]))
            throw new IllegalArgumentException("Expected a rehearsal database");
        var source = new DriverManagerDataSource("jdbc:postgresql://pg:5432/"+args[0], "roll_api",
                System.getenv("ROLL_API_PASSWORD"));
        var db=JdbcClient.create(source);
        var json=new ObjectMapper().registerModule(new JavaTimeModule()).disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        var reader=new PurchaseGrantClocks(db,(rule,origin)->{throw new IllegalStateException("Unexpected clock recalculation");},
                json,Clock.fixed(Instant.parse("2028-02-01T00:00:00Z"),ZoneOffset.UTC));
        var cases=new LinkedHashMap<String,Object>();
        for(var label:java.util.List.of("ROLL-108","ROLL-CLOCK-KNOWN","ROLL-CLOCK-MISSING")) {
            var id=db.sql("select id from commerce.purchase_order where code=?").param(label).query(UUID.class).single();
            var owner=db.sql("select user_id from commerce.purchase_order where id=?").param(id).query(UUID.class).single();
            cases.put(label,reader.forOwner(owner,id).orElseThrow());
            if (reader.forOwner(UUID.randomUUID(),id).isPresent())
                throw new IllegalStateException("Unexpected owner");
        }
        System.out.println("FROZEN_GRANTS "+json.writeValueAsString(cases));
    }
}
