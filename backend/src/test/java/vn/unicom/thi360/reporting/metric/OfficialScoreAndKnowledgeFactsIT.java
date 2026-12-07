package vn.unicom.thi360.attempt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import vn.unicom.thi360.attempt.api.*;
import vn.unicom.thi360.attempt.api.StartAttemptRequest.PreChoiceInput;
import vn.unicom.thi360.attempt.domain.AnswerValue;
import vn.unicom.thi360.attempt.spi.OfficialGradeSource;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.questionbank.spi.QuestionType;
import vn.unicom.thi360.reporting.metric.MetricEventConsumer.Dataset;
import vn.unicom.thi360.reporting.metric.OfficialGradeEvidence;
import vn.unicom.thi360.shared.outbox.OutboxRelay;

/** Drives issuance, submission and two essay decisions through EXAM; METRIC reads only the published SPI. */
class OfficialScoreAndKnowledgeFactsIT extends AbstractAttemptDsIT {
    @Autowired OfficialGradeEvidence metric;
    @Autowired OfficialGradeSource source;
    @Autowired OutboxRelay relay;

    @Test
    void savedZeroAndIssuedObservationsSurviveReopeningAndSecondOfficialDecision() throws Exception {
        UUID learner = createStudent("metric-grade"), first = createManager("metric-first"), second = createManager("metric-second");
        var grant = grant(learner,"DS-BCA-FULL-MINI",2,List.of());
        UUID id = startAndAwaitOpen(learner,UUID.randomUUID().toString(),grant.entitlementId(),new PreChoiceInput("CA2",null)).getId();
        var exact = Set.of(id);
        var absent = metric.pin(exact,mutableClock.instant());
        var session = claimSession(learner,id);
        var parts = attemptPartRepository.findByAttemptIdOrderByOrdAsc(id);
        var essay = attemptItemRepository.findByAttemptIdOrderByPartIdAscOrdAsc(id).stream()
                .filter(i -> i.getQuestionType() == QuestionType.ESSAY).findFirst().orElseThrow();
        var response = new FinalAnswerChange(essay.getId(),1L,new AnswerValue.Essay("<p>Metric fixture</p>",null));
        for (var part : parts) {
            var changes = part.getId().equals(essay.getPartId()) ? List.of(response) : List.<FinalAnswerChange>of();
            var sent = part.equals(parts.getLast())
                    ? performSubmit(learner,id,UUID.randomUUID().toString(),session,new SubmitAttemptRequest(changes))
                    : performFinishPart(learner,id,part.getId(),session,new FinishPartRequest(changes));
            assertThat(sent.getResponse().getStatus()).isEqualTo(200);
        }
        while (relay.relayBatch(500) > 0) { /* Drain the private fixture's committed events. */ }
        assertThat(metric.pin(exact,mutableClock.instant()).decisions().get(id)).isEmpty();
        command(first,essay.getId(),"claim",null);
        command(first,essay.getId(),"finalize",new FinalizeEssayRequest(null,null,BigDecimal.ZERO,"First"));
        var atFirst = mutableClock.instant();
        var m1 = metric.pin(exact,atFirst);
        var observed = metric.summarizeObserved(exact,m1,Dataset.OFFICIAL).orElseThrow();
        assertThat(observed.displayScores()).hasSize(1);
        assertThat(observed.displayScores().values().iterator().next()).containsOnlyKeys(BigDecimal.ZERO);
        assertThat(observed.unobservedDecisions()).isZero();
        var revision = source.at(id,atFirst).orElseThrow();
        var questionIds = revision.items().stream().map(OfficialGradeSource.Item::questionId).collect(Collectors.toSet());
        assertThat(questionIds).isNotEmpty();
        assertThat(observed.sampled().orElseThrow().questions()).isEqualTo(questionIds.size());
        assertThat(observed.sampled().orElseThrow().attempts()).isOne();
        assertThat(observed.unobservedItemMapids()).isZero();
        var issued = revision.items().stream()
                .flatMap(i -> ((OfficialGradeSource.Knowledge.Observed)i.knowledge()).mapids().stream())
                .collect(Collectors.toSet());
        assertThat(observed.byIssuedMapid().keySet()).isEqualTo(issued);

        mutableClock.advance(Duration.ofMinutes(2));
        command(second,essay.getId(),"reopen",new ReopenEssayRequest("Fixture second decision"));
        assertThat(metric.pin(exact,mutableClock.instant()).decisions()).isEqualTo(m1.decisions());
        mutableClock.advance(Duration.ofMinutes(1));
        var changed = command(second,essay.getId(),"finalize",new FinalizeEssayRequest(null,null,new BigDecimal("12.00"),"Second"));
        var expectedScore = new BigDecimal(changed.required("displayScore").asText()).stripTrailingZeros();
        assertThat(expectedScore).isPositive();
        var m2 = metric.pin(exact,mutableClock.instant());
        assertThat(m2.decisions()).isNotEqualTo(m1.decisions());
        var latest = metric.summarizeObserved(exact,m2,Dataset.OFFICIAL).orElseThrow();
        assertThat(latest.displayScores().values().iterator().next()).containsOnlyKeys(expectedScore);
        assertThat(metric.pin(exact,atFirst)).isEqualTo(m1);
        assertThat(metric.summarizeObserved(exact,m1,Dataset.OFFICIAL)).contains(observed);
        var earlier = metric.summarizeObserved(exact,absent,Dataset.OFFICIAL).orElseThrow();
        assertThat(earlier.unobservedDecisions()).isOne();
        assertThat(earlier.displayScores()).isEmpty();
        assertThat(metric.summarizeObserved(exact,m2,Dataset.PREVIEW)).isEmpty();
        assertThat(metric.summarizeObserved(Set.of(UUID.randomUUID()),m2,Dataset.OFFICIAL)).isEmpty();
    }

    private JsonNode command(UUID grader, UUID item, String action, Object body) throws Exception {
        var req = post("/api/v1/admin/grading/items/{id}/{action}",item,action)
                .with(asUser(grader,"grader",Permissions.GRADING_MODIFY));
        if (body != null) req.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsBytes(body));
        return json(mockMvc.perform(req).andExpect(status().isOk()).andReturn());
    }
}
