package vn.unicom.thi360.exam.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.exam.api.ExamOverviewRequest;
import vn.unicom.thi360.exam.domain.DisplaySegment;
import vn.unicom.thi360.exam.domain.ExamPart;
import vn.unicom.thi360.exam.domain.ExamSection;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.ExamStructureValidator;

class ExamOverviewTest {
    @Test
    void equivalentDecimalScalesDoNotRequireOverviewConfirmation() {
        var baseline = new ExamStructureDocument(List.of(part(new BigDecimal("4"))));
        var current = new ExamStructureDocument(List.of(part(new BigDecimal("4.00"))));
        assertThat(ExamOverview.changes(current, baseline)).isEmpty();
    }

    @Test
    void unresolvedPartIsNotTreatedAsUneditedOrSilentlyKept() {
        var baseline = new ExamStructureDocument(List.of(part(new BigDecimal("4"))));
        var unknown = new ExamPart("regenerated", null, "Part", null, 10, null, null, null,
                new BigDecimal("4"), List.of(), List.of());
        var changes = ExamOverview.changes(new ExamStructureDocument(List.of(unknown)), baseline);
        assertThat(changes).isNotEmpty();
        assertThatThrownBy(() -> ExamOverview.presentIn(baseline, changes))
                .isInstanceOf(vn.unicom.thi360.shared.api.BusinessRuleException.class);
    }

    @Test
    void editingSectionCountInMultiSectionFixedPartRollsUpPartCount() {
        ExamSection viet = new ExamSection("s-viet", "VIETNAMESE", 30, null, null, null, null, List.of());
        ExamSection eng = new ExamSection("s-eng", "ANH", 30, null, null, null, null, List.of());
        ExamPart lang = new ExamPart("p-lang", 1, "Sử dụng ngôn ngữ", null, 60, 60, 60, null,
                new BigDecimal("600"), List.of(viet, eng), List.of(), List.of(), null, List.of());
        var doc = new ExamStructureDocument(List.of(lang));

        var shrunk = ExamOverview.apply(doc, List.of(new ExamOverviewRequest.Row("p-lang", "s-viet", null, "VIETNAMESE", 20, null, null)));
        assertThat(shrunk.parts().getFirst().questionCount()).isEqualTo(50);
        assertThat(shrunk.parts().getFirst().questionCountRequired()).isEqualTo(50);
        assertThat(shrunk.parts().getFirst().sections().get(0).questionCount()).isEqualTo(20);
        assertThat(shrunk.parts().getFirst().sections().get(1).questionCount()).isEqualTo(30);

        var grown = ExamOverview.apply(doc, List.of(new ExamOverviewRequest.Row("p-lang", "s-viet", null, "VIETNAMESE", 35, null, null)));
        assertThat(grown.parts().getFirst().questionCount()).isEqualTo(65);
        assertThat(grown.parts().getFirst().questionCountOnPaper()).isEqualTo(65);
        assertThat(grown.parts().getFirst().questionCountRequired()).isEqualTo(65);
    }

    @Test
    void changingMaxPointsAwayFromDisplaySegmentsDropsStaleSegmentsAndValidates() {
        List<DisplaySegment> segments = List.of(
                new DisplaySegment("P1", "Phần I", 1, 9, 36, new BigDecimal("54")),
                new DisplaySegment("P2", "Phần II", 10, 25, 31, new BigDecimal("96")));
        ExamSection anh = new ExamSection("s-anh", "ANH", 25, null, null, null, null, List.of());
        ExamPart part = new ExamPart("p-anh", 1, "Tiếng Anh", 60, 25, 25, 25, null,
                new BigDecimal("150"), List.of(anh), List.of(), List.of(), null, segments);
        var doc = new ExamStructureDocument(List.of(part));
        ExamStructureValidator.validate(doc);

        var durationOnly = ExamOverview.apply(doc, List.of(new ExamOverviewRequest.Row("p-anh", null, null, null, null, 45, null)));
        assertThat(durationOnly.parts().getFirst().displaySegments()).isEqualTo(segments);

        var rePointed = ExamOverview.apply(doc, List.of(new ExamOverviewRequest.Row("p-anh", null, null, null, null, null, new BigDecimal("100"))));
        assertThat(rePointed.parts().getFirst().maxPoints()).isEqualByComparingTo("100");
        assertThat(rePointed.parts().getFirst().displaySegments()).isEmpty();
        ExamStructureValidator.validate(rePointed);
    }

    private ExamPart part(BigDecimal points) {
        return new ExamPart("part", 1, "Part", null, 10, null, null, null, points, List.of(), List.of());
    }
}
