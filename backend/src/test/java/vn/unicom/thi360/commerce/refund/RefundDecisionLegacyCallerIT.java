package vn.unicom.thi360.commerce.refund;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.catalog.spi.CatalogLookup;
import vn.unicom.thi360.commerce.order.domain.OrderState;
import vn.unicom.thi360.commerce.order.domain.PaymentMethod;
import vn.unicom.thi360.commerce.payment.domain.PaymentState;
import vn.unicom.thi360.commerce.payment.gateway.MockVnpayGateway;
import vn.unicom.thi360.commerce.promotion.infrastructure.PromotionRepository;
import vn.unicom.thi360.commerce.support.CommerceTestFixtures;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.shared.security.SecurityProperties;

class RefundDecisionLegacyCallerIT extends AbstractIntegrationTest {
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired CatalogLookup catalog;
    @Autowired PromotionRepository promotions;
    @Autowired SecurityProperties security;
    @MockitoBean(enforceOverride = true) MockVnpayGateway gateway;

    @Test
    void oldConfirmationWithoutAnApprovedDecisionLeavesThePaymentAvailable() throws Exception {
        var fixtures = new CommerceTestFixtures(db, json, catalog, promotions, testSecuritySupport);
        try {
            var buyer = fixtures.createLearner(true, "vi");
            var product = fixtures.insertOnSaleProduct("HSA", 200_000L, 2);
            var order = fixtures.insertStubOrder(buyer, product, OrderState.PAID, PaymentMethod.VNPAY,
                    200_000L, null, Instant.now());
            var payment = fixtures.insertStubPayment(order, 1, 200_000L, PaymentState.SUCCEEDED);
            var actor = asUser(UUID.randomUUID(), "refund-reviewer", Permissions.ORDER_VIEW, Permissions.ORDER_REFUND);
            var base = "/api/v1/admin/orders/{code}/payments/{payment}";

            // Older clients sent a checkbox and a reason. They had no decision ID.
            mockMvc.perform(post(base + "/refunds", order.code(), payment.id()).with(actor)
                            .header(HttpHeaders.ORIGIN, security.adminOrigins().getFirst())
                            .header("Idempotency-Key", UUID.randomUUID().toString())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"amountVnd":80000,"kind":"API","reason":"Điều chỉnh học phí","verifiedSystemError":true}
                                    """))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("REFUND_SYSTEM_ERROR_NOT_VERIFIED"));

            mockMvc.perform(get(base + "/refund-decisions", order.code(), payment.id()).with(actor))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.availableAmountVnd").value(200_000))
                    .andExpect(jsonPath("$.heldAmountVnd").value(0))
                    .andExpect(jsonPath("$.decisions").isEmpty());
            assertThat(db.queryForObject("SELECT count(*) FROM commerce.refund WHERE payment_id=?",
                    Long.class, payment.id())).isZero();
            verify(gateway, never()).refund(any());
        } finally {
            fixtures.cleanup();
        }
    }
}
