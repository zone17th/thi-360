package vn.unicom.thi360.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.identity.spi.OperationsAccess.MetricGroup;
import vn.unicom.thi360.identity.spi.OperationsAccess.ReportDetail;
import vn.unicom.thi360.shared.api.ForbiddenException;

class OpsReportAuthorizationIT extends OperationsAccessFixture {
    @Test
    void neitherBitAloneAndNoUnassignedGroupOrFinancialDetails() throws Exception {
        String totals = "/export?group=COMMERCE&detail=TOTALS";
        for (String only : new String[]{"REPORT.VIEW", "REPORT.EXPORT"}) {
            Actor single = actor(only);
            group(single, "METRIC", "COMMERCE");
            request(single, totals).andExpect(status().isForbidden());
        }
        Actor both = actor("REPORT.VIEW", "REPORT.EXPORT");
        request(both, totals).andExpect(status().isForbidden());
        group(both, "METRIC", "COMMERCE");
        assertThat(access.reportGroups(both.session())).containsExactly(MetricGroup.COMMERCE);
        assertThatThrownBy(() -> access.authorizeExport(both.session(),
                Set.of(MetricGroup.COMMERCE, MetricGroup.AI), ReportDetail.TOTALS))
                .isInstanceOf(ForbiddenException.class);
        request(both, totals).andExpect(status().isOk());
        request(both, "/export?group=AI&detail=TOTALS").andExpect(status().isForbidden());
        String details = "/export?group=COMMERCE&detail=ORDER_DETAILS";
        request(both, details).andExpect(status().isForbidden());
        grant(both.role(), "ORDER.VIEW");
        request(both, details).andExpect(status().isOk());
    }
}
