package vn.unicom.thi360.operations;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import vn.unicom.thi360.commerce.ledgerfeed.JdbcCommerceLedgerFeed;
import vn.unicom.thi360.commerce.ledgerfeed.spi.CommerceLedgerFeed.MoneyCursor;
import vn.unicom.thi360.AbstractIntegrationTest;
import vn.unicom.thi360.catalog.spi.CatalogLookup;
import vn.unicom.thi360.commerce.fulfillment.application.FulfillmentService;
import vn.unicom.thi360.commerce.order.domain.OrderState;
import vn.unicom.thi360.commerce.order.domain.PaymentMethod;
import vn.unicom.thi360.commerce.payment.domain.PaymentState;
import vn.unicom.thi360.commerce.promotion.infrastructure.PromotionRepository;
import vn.unicom.thi360.commerce.refund.VerifiedRefundClaimFixture;
import vn.unicom.thi360.commerce.spi.CashMovementDisplaySource;
import vn.unicom.thi360.commerce.support.CommerceTestFixtures;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.reporting.ledger.CashLedgerImporter;
import vn.unicom.thi360.reporting.ledger.LedgerSourceReader;
import vn.unicom.thi360.shared.security.SecurityProperties;

public class OperationsUpgradeReplayIT extends AbstractIntegrationTest {
    /** Installed by the private selection only; preserve producer IDs before the owner fixture tears down. */
    public static final class SourceRows implements org.junit.jupiter.api.extension.BeforeTestExecutionCallback,
            org.junit.jupiter.api.extension.AfterTestExecutionCallback {
        private static final Map<String,String> READS=Map.of(
            "independentApprovalPublishesOnlyIssuedVersionAndReplayRetainsOriginals",
            "select r.id,r.attempt_id,r.previous_id,r.revision_no,r.display_score,p.id publication,p.correction_id from attempt.official_grade_revision r left join attempt.score_publication p on p.id=r.correction_publication_id order by r.id",
            "simultaneousSubmissionsAndLostResponseProduceOneDurableTicket",
            "select t.id,t.owner_id,t.request_key,t.source_id,t.related_id,m.id message from support.ticket t join support.message m on m.ticket_id=t.id order by t.id,m.id",
            "directKeyRemainsIndependentOfCorrelationActorNameAndStorageTier",
            "select id,target_type,target_id,trace_id from audit.audit_event_archive order by id");
        private static List<Map<String,Object>> rows(org.junit.jupiter.api.extension.ExtensionContext ctx,String sql) {
            return org.springframework.test.context.junit.jupiter.SpringExtension.getApplicationContext(ctx)
                .getBean(JdbcTemplate.class).queryForList(sql);
        }
        private static org.junit.jupiter.api.extension.ExtensionContext.Store store(org.junit.jupiter.api.extension.ExtensionContext ctx) {
            return ctx.getStore(org.junit.jupiter.api.extension.ExtensionContext.Namespace.create(SourceRows.class,ctx.getUniqueId()));
        }
        @Override public void beforeTestExecution(org.junit.jupiter.api.extension.ExtensionContext ctx){
            if(System.getenv("ROLL_EVIDENCE_DIR")==null) return;
            var sql=READS.get(ctx.getRequiredTestMethod().getName());
            if(sql!=null) store(ctx).put("prior",rows(ctx,sql));
        }
        @Override public void afterTestExecution(org.junit.jupiter.api.extension.ExtensionContext ctx) throws IOException {
            if(System.getenv("ROLL_EVIDENCE_DIR")==null) return;
            String method=ctx.getRequiredTestMethod().getName(),sql=READS.get(method);
            if(sql==null) return;
            var change=new java.util.ArrayList<>(rows(ctx,sql));
            change.removeAll(store(ctx).get("prior",List.class));
            Files.writeString(Path.of(System.getenv("ROLL_EVIDENCE_DIR")).resolve(method+".json"),
                JSON.writeValueAsString(change),StandardOpenOption.CREATE_NEW);
            if(ctx.getExecutionException().isEmpty()) assertFalse(change.isEmpty(),"missing producer row IDs: "+method);
        }
    }
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String SECRET = UUID.randomUUID().toString();
    private static final String HISTORICAL_UNKNOWN = "10800000000040008000000000000006";
    private static Process wireProcess;
    private static Path ledger;
    private static String replayDatabase;

    @DynamicPropertySource
    static void isolatedRail(DynamicPropertyRegistry registry) throws Exception {
        replayDatabase = vn.unicom.thi360.support.PublishedExamSetSupport.createDatabase(POSTGRES,
                "roll_replay_" + UUID.randomUUID().toString().replace("-", ""));
        vn.unicom.thi360.support.PublishedExamSetSupport.pointAt(registry, replayDatabase);
        String requested = System.getenv("ROLL_EVIDENCE_DIR");
        Path dir = requested == null ? Files.createTempDirectory("roll-replay-") : Path.of(requested);
        ledger=dir.resolve("refund-wire.jsonl");
        var cmd=childCommand(dir,"psp",WireProcess.class,dir.toAbsolutePath().toString());
        cmd.environment().put("ROLL_WIRE_KEY",SECRET);
        wireProcess=cmd.start();
        Runtime.getRuntime().addShutdownHook(new Thread(()->{ if(wireProcess.isAlive()) wireProcess.destroyForcibly(); }));
        Path ready=dir.resolve("psp.ready");
        for(int i=0;i<400 && !Files.exists(ready) && wireProcess.isAlive();i++) Thread.sleep(50);
        assertTrue(wireProcess.isAlive() && Files.exists(ready),"wire receiver failed to bind");
        String endpoint="http://127.0.0.1:"+Integer.parseInt(Files.readString(ready))+"/refund";
        registry.add("thi360.vnpay.mode", () -> "SANDBOX");
        registry.add("thi360.vnpay.tmn-code", () -> "ROLL109");
        registry.add("thi360.vnpay.hash-secret", () -> SECRET);
        registry.add("thi360.vnpay.pay-url", () -> endpoint);
        registry.add("thi360.vnpay.api-url", () -> endpoint);
        registry.add("thi360.reporting.ledger.scheduling.enabled", () -> "false");
    }
    @AfterAll static void closeRail() throws InterruptedException {
        if(wireProcess!=null && wireProcess.isAlive()) wireProcess.destroyForcibly().waitFor();
    }
    public static final class WireProcess {
        public static void main(String[] args) throws Exception {
        Path dir=Path.of(args[0]),journal=Files.createFile(dir.resolve("refund-wire.jsonl"));
        var json=new ObjectMapper();
        String secret=java.util.Objects.requireNonNull(System.getenv("ROLL_WIRE_KEY"));
        var psp=HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        psp.createContext("/refund", exchange -> {
            try (exchange) {
                JsonNode body = json.readTree(exchange.getRequestBody());
                String signed = String.join("|", WireProcess.SIGNED.stream().map(k -> body.path("vnp_" + k).asText()).toList());
                Mac mac;
                try {
                    mac = Mac.getInstance("HmacSHA512");
                    mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
                } catch (java.security.GeneralSecurityException e) { throw new IOException(e); }
                String signature = HexFormat.of().formatHex(mac.doFinal(signed.getBytes(StandardCharsets.UTF_8)));
                boolean valid = "POST".equals(exchange.getRequestMethod()) && "refund".equals(body.path("vnp_Command").asText())
                        && "ROLL109".equals(body.path("vnp_TmnCode").asText())
                        && MessageDigest.isEqual(signature.getBytes(StandardCharsets.US_ASCII),
                            body.path("vnp_SecureHash").asText().toLowerCase(java.util.Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
                var row = Map.of("valid",valid,"requestId",body.path("vnp_RequestId").asText(),
                        "txnRef",body.path("vnp_TxnRef").asText(),"scaledAmount",body.path("vnp_Amount").asText());
                try (FileChannel file=FileChannel.open(journal, StandardOpenOption.WRITE, StandardOpenOption.APPEND)) {
                    ByteBuffer bytes=StandardCharsets.UTF_8.encode(json.writeValueAsString(row)+"\n");
                    while(bytes.hasRemaining()) file.write(bytes);
                    file.force(true);
                }
                // Drop the response *after* durable observation. Every received request is logged, even duplicates.
            }
        });
        psp.start();
        Files.move(Files.writeString(dir.resolve("psp.port"),Integer.toString(psp.getAddress().getPort()),StandardOpenOption.CREATE_NEW),
                dir.resolve("psp.ready"),java.nio.file.StandardCopyOption.ATOMIC_MOVE);
        new java.util.concurrent.CountDownLatch(1).await();
        }
        private static final List<String> SIGNED=List.of("RequestId","Version","Command","TmnCode","TransactionType",
                "TxnRef","Amount","TransactionNo","TransactionDate","CreateBy","CreateDate","IpAddr","OrderInfo");
    }

    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper mapper;
    @Autowired CatalogLookup catalog;
    @Autowired PromotionRepository promotions;
    @Autowired FulfillmentService fulfillment;
    @Autowired SecurityProperties security;

    public static final class ImportProcess {
        public static void main(String[] args) throws Exception {
            var ds=new DriverManagerDataSource(System.getenv("ROLL_DB"),System.getenv("ROLL_USER"),System.getenv("ROLL_PASSWORD"));
            var jdbc=new JdbcTemplate(ds);
            var feed=new JdbcCommerceLedgerFeed(jdbc);
            UUID order=UUID.fromString(args[1]);
            var reader=new LedgerSourceReader(feed) {
                @Override public List<MoneyInput> moneyAfter(MoneyCursor cursor,int size) {
                    if(args[0].equals("interrupt")) {
                        // This same transaction must already see the uncommitted order projection.
                        assertTrue(jdbc.queryForObject("select count(*) from reporting.cash_order_history where order_id=?",Long.class,order)>0);
                        Runtime.getRuntime().halt(75);
                    }
                    return super.moneyAfter(cursor,size);
                }
            };
            try(var context=new org.springframework.context.annotation.AnnotationConfigApplicationContext()){
                context.registerBean(JdbcClient.class,()->JdbcClient.create(jdbc));
                context.register(Class.forName("vn.unicom.thi360.commerce.refund.application.CashMovementDisplayReader"));
                context.refresh();
                new CashLedgerImporter(jdbc,new DataSourceTransactionManager(ds),reader,context.getBean(CashMovementDisplaySource.class)).reconcile();
            }
        }
    }
    private static ProcessBuilder childCommand(Path dir,String step,Class<?> main,String... arguments) throws IOException {
        String cp=System.getProperty("surefire.test.class.path",System.getProperty("java.class.path")).replace('\\','/');
        StringBuilder lines=new StringBuilder("-cp\n\""+cp+"\"\n"+main.getName()+"\n");
        for(String arg:arguments) lines.append('"').append(arg.replace('\\','/')).append("\"\n");
        Path args=Files.writeString(dir.resolve(step+".args"),lines,StandardOpenOption.CREATE_NEW);
        return new ProcessBuilder(Path.of(System.getProperty("java.home"),"bin","java").toString(),"@"+args)
            .redirectErrorStream(true).redirectOutput(dir.resolve(step+".log").toFile());
    }
    private void runImporter(String step,UUID order,int expected) throws Exception {
        var cmd=childCommand(ledger.getParent(),step,ImportProcess.class,step,order.toString());
        cmd.environment().put("ROLL_DB",replayDatabase);
        cmd.environment().put("ROLL_USER",POSTGRES.getUsername());
        cmd.environment().put("ROLL_PASSWORD",POSTGRES.getPassword());
        Process child=cmd.start();
        try {
            assertTrue(child.waitFor(60,java.util.concurrent.TimeUnit.SECONDS),"import JVM timeout");
            assertEquals(expected,child.exitValue(),step);
        } finally { if(child.isAlive()) child.destroyForcibly().waitFor(); }
    }
    private String cursor() {
        return db.queryForObject("select concat(money_xid,':',money_seq,':',watermark) from reporting.cash_checkpoint where singleton",String.class);
    }
    @Test void signedRefundLosesAckAndCashRestartPreservesSourceIds() throws Exception {
        var fixture = new CommerceTestFixtures(db,mapper,catalog,promotions,testSecuritySupport);
        var buyer = fixture.createLearner(true,"vi");
        var product = fixture.insertOnSaleProduct("HSA",200000,4);
        var order = fixture.insertStubOrder(buyer,product,OrderState.PAID,PaymentMethod.VNPAY,200000,null,Instant.now());
        var paid = fixture.insertStubPayment(order,1,200000,PaymentState.SUCCEEDED);
        db.update("update commerce.payment set vnp_transaction_no=?,pay_date='20261121100100' where id=?", "10900001",paid.id());
        assertTrue(fulfillment.fulfill(order.id()));
        var excess=fixture.insertStubPayment(order,2,200000,PaymentState.CREATED);
        db.update("update commerce.payment set is_duplicate=true,state='SUCCEEDED',vnp_transaction_no='10900002',pay_date='20261121100200' where id=?",excess.id());
        var actor=asUser(UUID.randomUUID(),"roll-operator",Permissions.ORDER_REFUND);
        String origin=security.adminOrigins().getFirst();
        var claims=new VerifiedRefundClaimFixture(db,mapper,mockMvc,origin);
        UUID decision=claims.excess(order.code(),excess.id(),80000,actor);
        String key=UUID.randomUUID().toString();
        var body=mapper.writeValueAsBytes(Map.of("amountVnd",80000,"kind","API","decisionId",decision,
                "reason","synthetic lost acknowledgement","verifiedSystemError",true));
        UUID refund=null;
        for(int i=0;i<3;i++){
            var response=mockMvc.perform(post("/api/v1/admin/orders/{code}/payments/{id}/refunds",order.code(),excess.id())
                    .with(actor).header("Origin",origin).header("Idempotency-Key",key).contentType(MediaType.APPLICATION_JSON)
                    .content(body)).andExpect(status().isCreated()).andReturn().getResponse();
            JsonNode result=mapper.readTree(response.getContentAsByteArray());
            UUID got=UUID.fromString(result.required("id").asText());
            if(i==0) refund=got; else assertEquals(refund,got);
            assertEquals("UNKNOWN",result.required("state").asText());
            var wire=Files.readAllLines(ledger);
            assertEquals(1,wire.size(),"the external receiver counts every submission");
            JsonNode observed=JSON.readTree(wire.getFirst());
            assertTrue(observed.required("valid").asBoolean());
            assertEquals(excess.txnRef(),observed.required("txnRef").asText());
            assertEquals("8000000",observed.required("scaledAmount").asText());
            var stored=db.queryForMap("select vnp_request_id,state,amount_vnd from commerce.refund where id=? and decision_id=? and payment_id=?",refund,decision,excess.id());
            assertNotEquals(HISTORICAL_UNKNOWN,stored.get("vnp_request_id"));
            assertEquals(stored.get("vnp_request_id"),observed.required("requestId").asText());
            assertEquals("UNKNOWN",stored.get("state"));
            assertEquals(80000L,stored.get("amount_vnd"));
            assertEquals(1L,db.queryForObject("select count(*) from commerce.refund where payment_id=?",Long.class,excess.id()));
        }
        String before=cursor();
        var source=db.queryForList("select id,payment_id,amount_vnd from commerce.money_transition where order_id=? order by id",order.id());
        assertEquals(2,source.size(),"an unacknowledged refund is not settled cash");
        assertEquals(400000L,source.stream().mapToLong(r->((Number)r.get("amount_vnd")).longValue()).sum());
        runImporter("interrupt",order.id(),75);
        assertEquals(before,cursor());
        assertEquals(0L,db.queryForObject("select count(*) from reporting.cash_movement where order_id=?",Long.class,order.id()));
        assertEquals(0L,db.queryForObject("select count(*) from reporting.cash_order_history where order_id=?",Long.class,order.id()));
        runImporter("restart",order.id(),0);
        String committed=cursor();
        assertNotEquals(before,committed);
        for(int i=0;i<2;i++){
            runImporter("replay"+i,order.id(),0);
            assertEquals(committed,cursor());
            assertEquals(source,db.queryForList("select transition_id as id,payment_id,amount_vnd from reporting.cash_movement where order_id=? order by transition_id",order.id()));
            assertEquals(1L,db.queryForObject("select count(*) from reporting.cash_movement where order_id=? and excess and payment_id=?",Long.class,order.id(),excess.id()));
        }
        Files.writeString(ledger.resolveSibling("commerce-replay.json"),mapper.writeValueAsString(Map.of(
            "orderId",order.id(),"paymentId",paid.id(),"excessPaymentId",excess.id(),"refundId",refund,"decisionId",decision,
            "sourceTransitions",source,"before",before,"committed",committed)),StandardOpenOption.CREATE_NEW);
    }
}
