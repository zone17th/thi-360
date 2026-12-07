package vn.unicom.thi360.reporting.query;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.identity.spi.OperationsAccess.*;
import vn.unicom.thi360.identity.spi.Permission;
import vn.unicom.thi360.shared.api.ForbiddenException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ReportNetDisclosureIT extends ReportComponentFixture {
    @Test void retainedAggregateReconcilesButOrderViewDoesNotGrantCashPages() throws Exception {
        var sale=collect(120000,DAY);
        var refund=refund(sale,50000,DAY.plusSeconds(1));
        var m1=apply(MetricGroup.COMMERCE,true);
        var id=UUID.fromString(m1.required("snapshotId").asText());
        assertEquals(70000,measure(m1,"net"));
        var first=read(id.toString(),"/details?metric=net&size=1").andReturn().getResponse();
        if (first.getStatus()==200) {
            var head=json.readTree(first.getContentAsByteArray());
            var tail=getPage(id.toString(),"net",head.required("nextCursor").asText());
            var firstAmount=head.at("/items/0/vnd").longValue();var lastAmount=tail.at("/items/0/vnd").longValue();
            fail("Order-only caller received net detail amounts "+firstAmount+" and "+lastAmount+
                 " (sum "+(firstAmount+lastAmount)+"); authorized retained aggregate "+measure(m1,"net"));
        }
        assertEquals(403,first.getStatus());
        reverse(refund,50000,DAY.plusSeconds(2));
        var m2=apply(MetricGroup.COMMERCE,true);
        assertEquals(120000,measure(m2,"net"));
        assertEquals(m1,body(read(id.toString(),"").andExpect(status().isOk())));
        for (var saved:java.util.List.of(id.toString(),m2.required("snapshotId").asText())) {
            for (var suffix:java.util.List.of("/details?metric=net","/details?metric=refund","/details?metric=net&cursor="+UUID.randomUUID())) {
                var denied=body(read(saved,suffix).andExpect(status().isForbidden()));
                for(var key:java.util.List.of("items","nextCursor","total","vnd","confirmedAt","kind","orderId","paymentId","refundId"))
                    assertFalse(denied.has(key),key);
                for(var hidden:java.util.List.of(sale.order(),sale.payment(),refund.refund())) assertFalse(denied.toString().contains(hidden.toString()));
            }
        }
        var groups=Set.of(MetricGroup.COMMERCE);
        var totals=new ExportGrant(owner,groups,ReportDetail.TOTALS,1);
        when(access.authorizeExport(owner,groups,ReportDetail.TOTALS)).thenReturn(totals);
        assertEquals(70000L,reports.exportSummary(reports.prepareExport(id,ReportDetail.TOTALS,null)).totals().get("net").value());
        assertThrows(ForbiddenException.class,()->reports.prepareExport(id,ReportDetail.ORDER_DETAILS,"net"));
        doThrow(new ForbiddenException()).when(access).requirePermission(owner,Permission.ORDER_VIEW);
        read(id.toString(),"/details?metric=net").andExpect(status().isForbidden());
        assertEquals(m1,body(read(id.toString(),"").andExpect(status().isOk())));
    }
}
