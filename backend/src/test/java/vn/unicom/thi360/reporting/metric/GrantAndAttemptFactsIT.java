// The real open/submit fixture is package-private in the attempt test suite.
package vn.unicom.thi360.attempt;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.unicom.thi360.attempt.api.SubmitAttemptRequest;
import vn.unicom.thi360.attempt.metricfeed.spi.IssuedAttemptEvidence;
import vn.unicom.thi360.commerce.entitlement.application.GrantLine;
import vn.unicom.thi360.commerce.entitlement.application.GrantOrderCommand;
import vn.unicom.thi360.commerce.metricfeed.spi.GrantUsageEvidence;
import vn.unicom.thi360.commerce.spi.EntitlementPort;
import vn.unicom.thi360.commerce.support.CommerceTestFixtures;

class GrantAndAttemptFactsIT extends AbstractAttemptDsIT {
    @Autowired GrantUsageEvidence commerce;
    @Autowired IssuedAttemptEvidence issued;
    @Autowired EntitlementPort port;

    @Autowired vn.unicom.thi360.reporting.metric.LearningActivityEvidence learning;
    @Autowired vn.unicom.thi360.reporting.ledger.CashLedger ledger;
    @Autowired vn.unicom.thi360.reporting.ledger.CashLedgerImporter importer;
    @Autowired vn.unicom.thi360.attempt.application.AttemptDeadlineWorker deadlines;

    private vn.unicom.thi360.reporting.metric.LearningActivityEvidence.Selection select(
            java.util.Set<UUID> grants, java.util.Set<UUID> attempts, java.time.Instant from, java.time.Instant until) {
        return new vn.unicom.thi360.reporting.metric.LearningActivityEvidence.Selection(
                vn.unicom.thi360.reporting.metric.MetricEventConsumer.Dataset.OFFICIAL,grants,attempts,from,until);
    }
    @Test
    void repeatedFulfillmentKeepsTwoGrantIdsAndTheirOwnAllowances() {
        var student = createStudent("metric-grant");
        var order = UUID.randomUUID();
        String code = "METRIC-" + order;
        var a = new GrantLine(UUID.randomUUID(), 2, 3, List.of(), Map.of(), "FULL");
        var b = new GrantLine(UUID.randomUUID(), 7, 1, List.of(), Map.of(), "FULL");
        CommerceTestFixtures.insertMinimalStubOrder(jdbc, order, student, a.examId(), code);
        UUID bundle=UUID.randomUUID();
        jdbc.update("INSERT INTO commerce.bundle(id,code,code_normalized,name,exam_kind_item_id,created_at,updated_at) VALUES(?,?,?,'Fixture',?,now(),now())",
                bundle,code,code.toLowerCase(java.util.Locale.ROOT),UUID.randomUUID());
        jdbc.update("UPDATE commerce.purchase_order SET product_type='BUNDLE',exam_id=NULL,exam_version_no=NULL,bundle_id=? WHERE id=?",bundle,order);
        for (var line:List.of(a,b)) jdbc.update("""
                INSERT INTO commerce.purchase_order_item(id,order_id,exam_id,exam_version_no,exam_code,exam_name,attempts_granted,result_view)
                VALUES (?,?,?,?,?,'Fixture',?,'SCORE')
                """,UUID.randomUUID(),order,line.examId(),line.examVersionNo(),line.examId().toString(),line.attempts());
        var command = new GrantOrderCommand(order, code, student, List.of(a, b));
        var zone=java.time.ZoneId.of("Asia/Ho_Chi_Minh");
        var day=java.time.LocalDate.parse("2025-10-15");
        var paid=day.atTime(12,0).atZone(zone).toInstant();
        jdbc.update("update commerce.purchase_order set paid_at=?,created_at=?,updated_at=? where id=?",
                java.sql.Timestamp.from(paid),java.sql.Timestamp.from(paid.minusSeconds(30)),java.sql.Timestamp.from(paid),order);
        jdbc.update("insert into commerce.order_history(id,order_id,from_state,to_state,actor,reason,at) values(?,?,'PENDING_PAYMENT','PAID','test','PAYMENT_SUCCEEDED',?)",
                UUID.randomUUID(),order,java.sql.Timestamp.from(paid));
        jdbc.update("""
                insert into commerce.payment(id,order_id,attempt_seq,txn_ref,vnp_create_date,vnp_expire_date,
                amount_vnd,state,is_duplicate,created_at,updated_at) values(?,?,1,?,'20251015120000','20251015121500',100000,'SUCCEEDED',false,?,?)
                """,UUID.randomUUID(),order,order.toString(),java.sql.Timestamp.from(paid),java.sql.Timestamp.from(paid));
        mutableClock.setAt(paid.plusSeconds(86400));
        var first = grantService.grantForOrder(command);
        var replay = grantService.grantForOrder(command);
        var facts = replay.lines().stream().map(line -> commerce.grant(line.grantId()).orElseThrow()).toList();
        assertThat(facts).extracting(GrantUsageEvidence.Grant::grantId)
                .containsExactlyInAnyOrderElementsOf(first.lines().stream().map(line -> line.grantId()).toList());
        assertThat(facts).extracting(GrantUsageEvidence.Grant::examId).containsExactlyInAnyOrder(a.examId(), b.examId());
        assertThat(facts).extracting(GrantUsageEvidence.Grant::allowedAttempts).containsExactlyInAnyOrder(3, 1);
        assertThat(facts).allSatisfy(f -> {
            assertThat(f.origin()).isEqualTo(GrantUsageEvidence.Origin.PURCHASE);
            assertThat(f.originId()).isEqualTo(order);
            assertThat(f.grantedAt()).isEqualTo(mutableClock.instant());
        });
        var grantIds=facts.stream().map(GrantUsageEvidence.Grant::grantId).collect(java.util.stream.Collectors.toSet());
        var midnight=day.atStartOfDay(zone).toInstant();
        var yesterday=learning.pin(select(grantIds,java.util.Set.of(),midnight,midnight.plusSeconds(86400))).orElseThrow();
        var today=learning.pin(select(grantIds,java.util.Set.of(),midnight.plusSeconds(86400),midnight.plusSeconds(172800))).orElseThrow();
        assertThat(yesterday.counts().grantsByOrigin()).isEmpty();
        assertThat(yesterday.counts().allowedAttempts()).isZero();
        assertThat(today.counts().grantsByOrigin()).containsExactlyEntriesOf(Map.of(GrantUsageEvidence.Origin.PURCHASE,2L));
        assertThat(today.counts().allowedAttempts()).isEqualTo(4);
        assertThat(today.counts().used()).isZero();
        importer.reconcile();
        var cut=ledger.pin();
        assertThat(ledger.read(cut,new vn.unicom.thi360.reporting.ledger.LedgerProjection.Window(day,day,null,null,null)).buyerIds()).contains(student);
        var tomorrow=day.plusDays(1);
        assertThat(ledger.read(cut,new vn.unicom.thi360.reporting.ledger.LedgerProjection.Window(tomorrow,tomorrow,null,null,null)).buyerIds()).doesNotContain(student);
    }

    @Test
    void issuedQuestionKeysComeFromTheAttemptAndUsageAppearsOnlyAfterCommit() throws Exception {
        var student = createStudent("metric-issued");
        var grant = grant(student, "DS-HSA-PART-MATH-MINI", 2, List.of());
        var open = startAndAwaitOpen(student, "metric", grant.entitlementId(), null);
        var id = open.getId();
        var keys = issued.issued(id).orElseThrow();
        assertThat(keys.grantId()).isEqualTo(grant.grantId());
        assertThat(keys.examId()).isEqualTo(grant.examId());
        assertThat(keys.examVersion()).isEqualTo(open.getExamVersionNo());
        assertThat(keys.items()).isNotEmpty().allSatisfy(item -> {
            var actual = attemptItemRepository.findById(item.attemptItemId()).orElseThrow();
            assertThat(item.questionId()).isEqualTo(actual.getQuestionId());
            assertThat(item.questionVersion()).isEqualTo(actual.getQuestionVersionNo());
            var part = attemptPartRepository.findById(actual.getPartId()).orElseThrow();
            assertThat(item.placement()).contains(new IssuedAttemptEvidence.Placement(actual.getPartId(),
                    part.getPartCode(), actual.getSectionId(), actual.getBlockId()));
        });
        assertThat(commerce.usedByAttempt(id)).isEmpty();
        var session = claimSession(student, id);
        var result = performSubmit(student, id, UUID.randomUUID().toString(), session, new SubmitAttemptRequest(List.of()));
        assertThat(result.getResponse().getStatus()).isBetween(200, 299);
        var used = commerce.usedByAttempt(id).orElseThrow();
        assertThat(used.grantId()).isEqualTo(grant.grantId());
        assertThat(used.attemptId()).isEqualTo(id);
        port.confirmUse(id);
        assertThat(commerce.usedByAttempt(id)).contains(used);
        assertThat(issued.issued(id)).contains(keys);
        var compensation=port.compensate(id,UUID.randomUUID(),"Fixture");
        var compensating=commerce.grant(compensation.grantId()).orElseThrow();
        assertThat(compensating.origin()).isEqualTo(GrantUsageEvidence.Origin.COMPENSATION);
        assertThat(compensating.originId()).isEqualTo(id);
        var when=mutableClock.instant();
        var both=learning.pin(select(java.util.Set.of(keys.grantId(),compensating.grantId()),java.util.Set.of(id),when.minusSeconds(1),when.plusSeconds(1))).orElseThrow();
        assertThat(both.counts().grantsByOrigin()).containsEntry(GrantUsageEvidence.Origin.COMPENSATION,1L);
        assertThat(both.counts().used()).isOne();
    }

    @Test
    void fullParentCountsOnceAndSavedOpenCutDoesNotGainACompletion() throws Exception {
        var student=createStudent("metric-full");
        var grant=grant(student,"DS-HSA-FULL-MINI",2,List.of());
        var id=startAndAwaitOpen(student,"metric-full",grant.entitlementId(),null).getId();
        assertThat(attemptPartRepository.findByAttemptIdOrderByOrdAsc(id)).hasSize(3);
        var now=mutableClock.instant();
        var sel=select(java.util.Set.of(grant.grantId()),java.util.Set.of(id),now.minusSeconds(5),now.plusSeconds(60));
        var before=learning.pin(sel).orElseThrow();
        assertThat(before.counts().opened()).isOne();
        assertThat(before.counts().completed()).contains(0L);
        var session=claimSession(student,id);
        var parts=attemptPartRepository.findByAttemptIdOrderByOrdAsc(id);
        for (int i=0;i<2;i++)
            assertThat(performFinishPart(student,id,parts.get(i).getId(),session,
                    new vn.unicom.thi360.attempt.api.FinishPartRequest(List.of())).getResponse().getStatus()).isEqualTo(200);
        var last=parts.get(2).getId();
        awaitPartState(last,vn.unicom.thi360.attempt.domain.PartState.AWAITING_CHOICE);
        assertThat(performChoice(student,id,last,UUID.randomUUID().toString(),session,
                new vn.unicom.thi360.attempt.api.AttemptChoiceController.ConfirmPartChoiceRequest(
                        "SCIENCE",List.of("LY","HOA","SINH"))).getResponse().getStatus()).isEqualTo(202);
        awaitPartState(last,vn.unicom.thi360.attempt.domain.PartState.OPEN);
        assertThat(performSubmit(student,id,UUID.randomUUID().toString(),session,new SubmitAttemptRequest(List.of()))
                .getResponse().getStatus()).isEqualTo(200);
        var after=learning.pin(sel).orElseThrow().counts();
        assertThat(after.opened()).isOne(); assertThat(after.completed()).contains(1L); assertThat(after.used()).isOne();
        assertThat(learning.read(sel,before).orElseThrow().completed()).contains(0L);
        assertThat(learning.read(select(sel.grantIds(),java.util.Set.of(),sel.from(),sel.until()),before)).isEmpty();
    }

    @Test
    void delayedTimeoutUsesEffectiveClosureAndSeparatesUseAndObservedFailures() throws Exception {
        var student=createStudent("metric-timeout");
        var g=grant(student,"DS-HSA-PART-MATH-MINI",2,List.of());
        var a=startAndAwaitOpen(student,"metric-timeout",g.entitlementId(),null);
        var deadline=attemptPartRepository.findByAttemptIdOrderByOrdAsc(a.getId()).getFirst().getDeadlineAt();
        mutableClock.setAt(deadline.plusSeconds(300));
        deadlines.sweepOverdue();
        var s=select(java.util.Set.of(g.grantId()),java.util.Set.of(a.getId()),deadline,deadline.plusSeconds(1));
        var atClose=learning.pin(s).orElseThrow().counts();
        assertThat(atClose.completed()).contains(1L); assertThat(atClose.used()).isZero();
        // Controlled historical event rows test grouping; the timeout itself is the real worker.
        for (var type:List.of("SAVE_REJECTED","SAVE_REJECTED","GRADING_FAILED"))
            jdbc.update("insert into attempt.attempt_event(id,attempt_id,type,at,data) values (?,?,?,?,'{}'::jsonb)",
                    UUID.randomUUID(),a.getId(),type,java.sql.Timestamp.from(mutableClock.instant()));
        var later=learning.pin(select(s.grantIds(),s.attemptIds(),deadline.plusSeconds(299),deadline.plusSeconds(301))).orElseThrow().counts();
        assertThat(later.completed()).contains(0L);
        assertThat(later.used()).isOne(); assertThat(later.saveFailures()).isOne(); assertThat(later.gradingFailures()).isOne();
    }
    @Autowired vn.unicom.thi360.attempt.application.AttemptLifecycleService lifecycle;

    @Test
    void preopenFailureAndFaultCloseNeverInflateCompletion() throws Exception {
        var student=createStudent("metric-fault");
        var grant=grant(student,"DS-HSA-PART-MATH-MINI",2,List.of());
        var open=startAndAwaitOpen(student,"metric-fault",grant.entitlementId(),null);
        var now=mutableClock.instant();
        lifecycle.closeAttempt(open.getId(),vn.unicom.thi360.attempt.domain.EndReason.FAULT_CLOSED,now);
        // A retained synthetic aborted parent has no start, items, close or usage.
        var aborted=UUID.randomUUID();
        jdbc.update("""
                insert into attempt.attempt(id,user_id,exam_id,exam_version_no,entitlement_id,grant_id,exam_name,
                exam_kind_code,scope,timing,navigation_mode,seed,generation_token,state,abort_reason,result_view)
                select ?,user_id,exam_id,exam_version_no,entitlement_id,grant_id,exam_name,exam_kind_code,scope,timing,
                navigation_mode,seed,?,'ABORTED','GENERATION_FAILED',result_view from attempt.attempt where id=?
                """,aborted,UUID.randomUUID(),open.getId());
        jdbc.update("insert into attempt.attempt_event(id,attempt_id,type,at,data) values(?,?,'GENERATION_FAILED',?,'{}'::jsonb)",
                UUID.randomUUID(),aborted,java.sql.Timestamp.from(now));
        var selection=select(java.util.Set.of(grant.grantId()),java.util.Set.of(open.getId(),aborted),now.minusSeconds(1),now.plusSeconds(1));
        var facts=learning.pin(selection).orElseThrow().counts();
        assertThat(facts.opened()).isOne();
        assertThat(facts.generationFailures()).isOne();
        assertThat(facts.faultClosures()).isOne();
        assertThat(facts.completed()).contains(0L);
    }

    @Test
    void retainedClassAssignmentKeepsItsOriginWithoutAnOrder() {
        UUID student=createStudent("metric-class"), cls=UUID.randomUUID(), assignment=UUID.randomUUID(),
                entitlement=UUID.randomUUID(), grant=UUID.randomUUID(), exam=UUID.randomUUID();
        var now=mutableClock.instant();
        jdbc.update("insert into commerce.entitlement(id,user_id,exam_id,source,source_ref,attempts_total) values(?,?,?,'CLASS',?,1)",
                entitlement,student,exam,cls);
        jdbc.update("""
                insert into commerce.class_exam_assignment(id,class_id,exam_id,exam_version_no,exam_code,exam_name,attempts_granted,result_view,assigned_by)
                values(?,?,?,1,'fixture','Fixture',1,'SCORE',?)
                """,assignment,cls,exam,UUID.randomUUID());
        jdbc.update("""
                insert into commerce.entitlement_grant(id,entitlement_id,exam_id,exam_version_no,kind,class_assignment_id,attempts,result_view,granted_at,granted_by)
                values(?,?,?,1,'CLASS',?,1,'SCORE',?,'SYSTEM')
                """,grant,entitlement,exam,assignment,java.sql.Timestamp.from(now));
        assertThat(commerce.grant(grant).orElseThrow().originId()).isEqualTo(assignment);
        var selection=select(java.util.Set.of(grant),java.util.Set.of(),now,now.plusSeconds(1));
        assertThat(learning.pin(selection).orElseThrow().counts().grantsByOrigin()).containsExactlyEntriesOf(Map.of(GrantUsageEvidence.Origin.CLASS,1L));
    }
}
