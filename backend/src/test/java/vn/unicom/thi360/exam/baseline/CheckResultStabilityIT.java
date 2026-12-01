package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/** Content and order of the issues of a check, and the Literature chains, as the product answers them. */
class CheckResultStabilityIT extends AbstractBaselineIT {

    @ParameterizedTest(name = "{0}")
    @MethodSource("structures")
    void aFrozenStructureChecksTheSame(BaselineCorpus.Case each) throws Exception {
        String base = saveStructure(each);
        ObjectNode actual = mapper.createObjectNode();
        actual.set("result", check(base));
        actual.set("units", unitFingerprints(base));
        verify(BaselineGroup.CHECK, each.id(), actual);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("templates")
    void anExamOfTheTemplateChecksTheSame(BaselineCorpus.Case each) throws Exception {
        verify(BaselineGroup.CHECK, each.id(), check(createFromTemplate(each)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("literature")
    void aLiteratureExamWithAnOmittedRowChecksTheSame(BaselineCorpus.Case each) throws Exception {
        String base = LiteratureEdits.omitLastRow(this, each);
        ObjectNode actual = mapper.createObjectNode();
        actual.set("result", check(base));
        actual.set("overview", overview(base));
        verify(BaselineGroup.CHECK, each.id() + "-omitted", actual);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("literature")
    void aLiteratureExamWithItsRemainderRowOmittedChecksTheSame(BaselineCorpus.Case each) throws Exception {
        LiteratureEdits.Remainder edit = LiteratureEdits.omitRemainderRow(this, each);
        String base = edit.base();
        ObjectNode actual = mapper.createObjectNode();
        actual.set("result", check(base));
        actual.set("overview", overview(base));
        actual.set("saved", edit.saved());
        verify(BaselineGroup.CHECK, each.id() + "-remainder-omitted", actual);
    }

    @ParameterizedTest(name = "{0} {1}")
    @MethodSource("chains")
    void aLiteratureChainChecksTheSame(String kind, int number) throws Exception {
        verify(BaselineGroup.CHECK, LiteratureChains.caseId(kind, number), LiteratureChains.run(this, kind, number, false));
    }
}
