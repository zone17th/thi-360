package vn.unicom.thi360.identity;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import vn.unicom.thi360.mobilecontract.MobileFixtureCertifier;

import java.util.Map;
import java.util.Set;

class SupportMobileFixtureIT extends SupportHttpFixture {
    @Test
    void nineLearnerOperationsMatchIndexedMobileFixtures() throws Exception {
        var s = login(false, ANDROID);
        var certifier = new MobileFixtureCertifier(mapper);
        var created =
                send(
                        s,
                        ANDROID,
                        TICKETS,
                        Map.of(
                                "requestKey",
                                "mobile-ticket",
                                "category",
                                "OTHER",
                                "description",
                                "Mobile contract"));
        certify(certifier, "createSupportTicket", created);
        String ticket = ok(created).required("ticketId").asText(), detail = TICKETS + "/" + ticket;
        certify(certifier, "listMySupportTickets", read(s, TICKETS));
        certify(certifier, "getMySupportTicket", read(s, detail));
        certify(certifier, "listMySupportReceipts", read(s, ROOT + "/receipts"));
        certify(certifier, "getMySupportReceipt", read(s, ROOT + "/receipts/mobile-ticket"));
        certify(certifier, "listMySupportMessages", read(s, detail + "/messages"));
        certify(
                certifier,
                "addMySupportMessage",
                send(
                        s,
                        ANDROID,
                        detail + "/messages",
                        Map.of("messageKey", "mobile-message", "text", "Supplement")));
        certify(
                certifier,
                "getMySupportMessageReceipt",
                read(s, detail + "/receipts/mobile-message"));
        certify(certifier, "listMySupportSources", read(s, ROOT + "/sources?kind=OTHER"));
    }

    private void certify(MobileFixtureCertifier c, String operation, ResultActions result)
            throws Exception {
        c.certify(
                "api/support-" + operation + "-200.json",
                200,
                result.andReturn(),
                Set.of("ticketId", "messageId", "receivedAt"));
    }
}
