package vn.unicom.thi360.reporting.metric;

import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import vn.unicom.thi360.attempt.metricfeed.spi.AttemptLifecycleEvidence;
import vn.unicom.thi360.commerce.metricfeed.spi.GrantUsageEvidence;
import vn.unicom.thi360.reporting.metric.MetricEventConsumer.Dataset;

class LearningActivityEvidenceTest {
    @Test
    void missingCloseWitnessOrSourceCannotBecomeAConfirmedCompletion() {
        var commerce=mock(GrantUsageEvidence.class);
        var attempts=mock(AttemptLifecycleEvidence.class);
        var reader=new LearningActivityEvidence(commerce,attempts);
        var grant=UUID.randomUUID(); var attempt=UUID.randomUUID();
        var t=Instant.parse("2026-12-01T20:00:00Z");
        var s=new LearningActivityEvidence.Selection(Dataset.OFFICIAL,Set.of(grant),Set.of(attempt),t,t.plusSeconds(2));
        when(commerce.grant(grant)).thenReturn(Optional.of(new GrantUsageEvidence.Grant(grant,UUID.randomUUID(),UUID.randomUUID(),1,
                GrantUsageEvidence.Origin.CLASS,UUID.randomUUID(),t,1)));
        when(attempts.observed(attempt,s.from(),s.until())).thenReturn(Optional.of(
                new AttemptLifecycleEvidence.Activity(attempt,grant,t,t.plusSeconds(1),"TIME_UP",false,false,false,false)));
        var cut=reader.pin(s).orElseThrow();
        assertEquals(1,cut.counts().opened()); assertEquals(1,cut.counts().unwitnessedClosures());
        assertTrue(cut.counts().completed().isEmpty());
        for (var dataset:List.of(Dataset.PREVIEW,Dataset.TEST)) {
            var excluded=new LearningActivityEvidence.Selection(dataset,s.grantIds(),s.attemptIds(),s.from(),s.until());
            assertTrue(reader.pin(excluded).isEmpty()); assertTrue(reader.read(excluded,cut).isEmpty());
        }
        when(attempts.observed(attempt,s.from(),s.until())).thenReturn(Optional.empty());
        assertTrue(reader.pin(s).isEmpty());
    }
}
