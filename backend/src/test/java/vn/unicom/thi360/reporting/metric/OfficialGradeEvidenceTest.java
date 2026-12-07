package vn.unicom.thi360.reporting.metric;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.attempt.metricfeed.spi.IssuedAttemptEvidence;
import vn.unicom.thi360.attempt.spi.OfficialGradeSource;
import vn.unicom.thi360.attempt.spi.OfficialGradeSource.*;
import vn.unicom.thi360.reporting.metric.MetricEventConsumer.Dataset;

class OfficialGradeEvidenceTest {
    @Test
    void savedDecisionsKeepTrueZeroSeparateScalesAndOneOverallSamplePerIssuedQuestion() {
        var spi = mock(OfficialGradeSource.class);
        var issued = mock(IssuedAttemptEvidence.class);
        var reader = new OfficialGradeEvidence(spi,issued);
        Instant at = Instant.parse("2026-12-03T00:00:00Z"), later = at.plusSeconds(60);
        UUID attempt = UUID.randomUUID(), second = UUID.randomUUID(), unknown = UUID.randomUUID();
        UUID exam = UUID.randomUUID(), grant = UUID.randomUUID(), subject = UUID.randomUUID(), part = UUID.randomUUID();
        UUID map1 = UUID.randomUUID(), map2 = UUID.randomUUID();
        var item = new Item(UUID.randomUUID(),UUID.randomUUID(),1,part,"A","S","B",subject,Outcome.WRONG,
                BigDecimal.ZERO,BigDecimal.ONE,new Knowledge.Observed(List.of(map1,map2)));
        var zero = new Revision(UUID.randomUUID(),attempt,1,7,null,true,Kind.AUTOMATIC,null,at,exam,2,"FORM","FULL",
                null,subject,grant,"SCALED",BigDecimal.ZERO,BigDecimal.ZERO,BigDecimal.ONE,BigDecimal.TEN,
                "SUBMITTED",null,List.of(item));
        var correct = new Item(item.itemId(),item.questionId(),1,part,"A","S","B",subject,Outcome.CORRECT,
                BigDecimal.ONE,BigDecimal.ONE,item.knowledge());
        var corrected = new Revision(UUID.randomUUID(),attempt,2,12,zero.id(),false,Kind.CORRECTION,UUID.randomUUID(),
                later,exam,2,"FORM","FULL",null,subject,grant,"SCALED",BigDecimal.ONE,BigDecimal.TEN,BigDecimal.ONE,
                BigDecimal.TEN,"SUBMITTED",null,List.of(correct));
        var alternate = new Revision(UUID.randomUUID(),second,1,5,null,true,Kind.AUTOMATIC,null,at,exam,2,"FORM","FULL",
                null,subject,grant,"SCALED",BigDecimal.ZERO,BigDecimal.ZERO,BigDecimal.ONE,new BigDecimal("100"),
                "TIME_UP",null,List.of(item));
        for (var r : List.of(zero,corrected,alternate)) { witness(issued,r); when(spi.revision(r.id())).thenReturn(Optional.of(r)); }
        when(spi.at(attempt,at)).thenReturn(Optional.of(zero));
        when(spi.at(attempt,later)).thenReturn(Optional.of(corrected));
        for (var cutoff : List.of(at,later)) when(spi.at(second,cutoff)).thenReturn(Optional.of(alternate));
        var authorized = Set.of(attempt,second,unknown);
        var old = reader.pin(authorized,at);
        var newer = reader.pin(authorized,later);
        var first = reader.summarizeObserved(authorized,old,Dataset.OFFICIAL).orElseThrow();
        assertEquals(2,first.displayScores().size());
        assertTrue(first.displayScores().values().stream().allMatch(h -> h.equals(java.util.Map.of(BigDecimal.ZERO,1L))));
        assertEquals(1,first.unobservedDecisions());
        assertEquals(2,first.sampled().orElseThrow().questions());
        for (var group : List.of(map1,map2)) assertEquals(2,first.byIssuedMapid().get(group).attempts());
        var next = reader.summarizeObserved(authorized,newer,Dataset.OFFICIAL).orElseThrow().sampled().orElseThrow();
        assertEquals(java.util.Map.of(Outcome.CORRECT,1L,Outcome.WRONG,1L),next.outcomes());
        assertEquals(at,next.firstDecisionAt());
        assertEquals(later,next.lastDecisionAt());
        assertEquals(first,reader.summarizeObserved(authorized,old,Dataset.OFFICIAL).orElseThrow());
        assertTrue(reader.summarizeObserved(Set.of(attempt),old,Dataset.OFFICIAL).isEmpty());
        assertTrue(reader.summarizeObserved(authorized,old,Dataset.TEST).isEmpty());
        when(issued.issued(attempt)).thenReturn(Optional.empty());
        assertTrue(reader.summarizeObserved(authorized,old,Dataset.OFFICIAL).isEmpty());
        witness(issued,zero);
        when(spi.revision(zero.id())).thenReturn(Optional.empty());
        assertTrue(reader.summarizeObserved(authorized,old,Dataset.OFFICIAL).isEmpty());
    }
    @Test
    void zeroRemainsZeroAndReopenReadsOnlyThePinnedDecision() {
        var spi = mock(OfficialGradeSource.class);
        var issued = mock(IssuedAttemptEvidence.class);
        var reader = new OfficialGradeEvidence(spi,issued);
        Instant time = Instant.parse("2026-12-03T00:00:00Z");
        UUID attempt = UUID.randomUUID(), id = UUID.randomUUID(), exam = UUID.randomUUID(), q = UUID.randomUUID();
        UUID m1 = UUID.randomUUID(), m2 = UUID.randomUUID(), part = UUID.randomUUID(), subject = UUID.randomUUID();
        var known = new Item(UUID.randomUUID(),q,2,part,"P","S","B",subject,Outcome.WRONG,BigDecimal.ZERO,
                BigDecimal.ONE,new Knowledge.Observed(List.of(m1,m2)));
        var empty = new Item(UUID.randomUUID(),UUID.randomUUID(),1,part,"P","S","B",subject,Outcome.BLANK,
                BigDecimal.ZERO,BigDecimal.ONE,new Knowledge.Observed(List.of()));
        var unknown = new Item(UUID.randomUUID(),UUID.randomUUID(),1,part,"P","S","B",subject,null,null,
                BigDecimal.ONE,new Knowledge.Unobserved());
        var revision = new Revision(id,attempt,1,30,null,true,Kind.AUTOMATIC,null,time,exam,2,"SYN","FULL",
                null,subject,UUID.randomUUID(),"RAW",BigDecimal.ZERO,BigDecimal.ZERO,new BigDecimal("3.0"),
                BigDecimal.TEN,"SUBMITTED",null,List.of(known,empty,unknown));
        witness(issued,revision);
        when(spi.at(attempt,time)).thenReturn(Optional.of(revision));
        when(spi.revision(id)).thenReturn(Optional.of(revision));
        var pinned = reader.pin(attempt,time);
        var g = reader.read(attempt,pinned,time,Dataset.OFFICIAL).orElseThrow();
        assertEquals(0,g.display().signum());
        assertTrue(g.reportedScale().isPresent());
        assertEquals(3,g.questions().size());
        assertEquals(Set.of(m1,m2),g.questions().get(q).issuedMapids().orElseThrow());
        assertEquals(Set.of(),g.questions().get(empty.questionId()).issuedMapids().orElseThrow());
        assertTrue(g.questions().get(unknown.questionId()).issuedMapids().isEmpty());
        assertTrue(g.questions().get(unknown.questionId()).outcome().isEmpty());
        assertTrue(reader.read(attempt,pinned,time,Dataset.PREVIEW).orElseThrow().reportedScale().isEmpty());
        assertTrue(reader.read(attempt,pinned,time.minusNanos(1),Dataset.OFFICIAL).isEmpty());
        assertTrue(reader.read(UUID.randomUUID(),pinned,time,Dataset.OFFICIAL).isEmpty());
        assertTrue(reader.read(attempt,Optional.empty(),time,Dataset.OFFICIAL).isEmpty());
        verify(spi,times(1)).at(attempt,time);
    }
    private void witness(IssuedAttemptEvidence source, Revision r) {
        var items=r.items().stream().map(i -> new IssuedAttemptEvidence.Item(i.itemId(),i.questionId(),i.questionVersion(),
                Optional.of(new IssuedAttemptEvidence.Placement(i.partId(),i.partCode(),i.sectionId(),i.blockId())),
                i.knowledge() instanceof Knowledge.Observed k ? Optional.of(Set.copyOf(k.mapids())) : Optional.empty())).toList();
        when(source.issued(r.attemptId())).thenReturn(Optional.of(
                new IssuedAttemptEvidence.Issued(r.attemptId(),r.grantId(),r.examId(),r.examVersion(),items)));
    }
}
