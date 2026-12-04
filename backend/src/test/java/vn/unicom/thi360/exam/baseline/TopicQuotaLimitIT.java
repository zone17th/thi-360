package vn.unicom.thi360.exam.baseline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import vn.unicom.thi360.identity.spi.Permissions;

/** The limit of topic quotas is the one the running application was configured with. */
class TopicQuotaLimitIT {

    @Nested
    @TestPropertySource(properties = "thi360.exam.structure.max-topic-quotas=12")
    class RaisedToTwelve extends Quotas {
        @Test
        void twelveAreSavedAndThirteenAreRefused() throws Exception {
            accepts(12);
            refuses(13);
        }
    }

    /** The limit is left unset, so the value under test is the default of the application. */
    @Nested
    @TestPropertySource(properties = "spring.flyway.locations=classpath:db/migration")
    class DefaultOfEight extends Quotas {
        @Test
        void eightAreSavedAndNineAreRefused() throws Exception {
            accepts(8);
            refuses(9);
        }
    }

    abstract static class Quotas extends AbstractBaselineIT {
        private String base() throws Exception {
            return createFromTemplate(templates().filter(each -> "TOAN".equals(each.source().path("subjectCode").asText()))
                    .findFirst().orElseThrow());
        }

        void accepts(int quotas) throws Exception {
            String base = base();
            assertThat(send(base, quotas).getStatus()).isEqualTo(200);
            assertThat(structure(base).at("/parts/0/sections/0/topicQuotas")).hasSize(quotas);
        }

        void refuses(int quotas) throws Exception {
            String base = base();
            JsonNode before = structure(base);
            var response = send(base, quotas);
            JsonNode error = mapper.readTree(response.getContentAsString(StandardCharsets.UTF_8));
            assertThat(response.getStatus()).isEqualTo(422);
            assertThat(error.path("code").asText()).isEqualTo("EXAM_STRUCTURE_INVALID");
            assertThat(error.at("/fieldErrors/0/field").asText()).isEqualTo("topicQuotas");
            assertThat(structure(base)).isEqualTo(before);
        }

        private org.springframework.mock.web.MockHttpServletResponse send(String base, int quotas) throws Exception {
            JsonNode before = structure(base);
            ObjectNode edited = before.deepCopy();
            ArrayNode list = ((ObjectNode) edited.at("/parts/0/sections/0")).putArray("topicQuotas");
            for (int i = 0; i < quotas; i++) {
                ObjectNode quota = list.addObject().put("id", "quota-" + i).put("name", "Topic").put("count", 1)
                        .put("basis", "QUESTION").put("enforcement", "REQUIRED");
                quota.putArray("nodeIds");
            }
            ObjectNode body = mapper.createObjectNode().put("expectedRevision", before.path("revision").asLong());
            body.set("parts", edited.path("parts"));
            return mockMvc.perform(put(base + "/structure").with(asUser(Permissions.EXAM_MODIFY))
                    .contentType(MediaType.APPLICATION_JSON).content(body.toString())).andReturn().getResponse();
        }
    }
}
