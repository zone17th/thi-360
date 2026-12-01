package vn.unicom.thi360.exam.baseline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Sensitivity of the comparison: the pinned side stays, the actual side is falsified. */
class BaselineComparatorTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @FunctionalInterface
    private interface Assertion {
        void check(String caseId, JsonNode expected, JsonNode actual);
    }

    static Stream<Arguments> groups() {
        return Stream.of(
                Arguments.of(BaselineGroup.STRUCTURE, (Assertion) BaselineComparator::assertStructure,
                        "{\"structureHash\":\"aa\",\"parts\":[{\"questionCount\":\"n:50\"}]}", "/parts/0/questionCount"),
                Arguments.of(BaselineGroup.CHECK, (Assertion) BaselineComparator::assertCheck,
                        "{\"status\":\"INVALID\",\"issues\":[{\"code\":\"POINTS_TOTAL_MISMATCH\"}]}", "/issues/0/code"),
                Arguments.of(BaselineGroup.PAPER, (Assertion) BaselineComparator::assertPaper,
                        "{\"seed\":\"n:7\",\"questions\":[\"ba5e-1\",\"ba5e-2\"]}", "/questions/1"),
                Arguments.of(BaselineGroup.GRADING, (Assertion) BaselineComparator::assertGrading,
                        "{\"rawScore\":\"n:5.5\",\"items\":[{\"earnedPoints\":\"n:0.5\"}]}", "/items/0/earnedPoints"),
                Arguments.of(BaselineGroup.SOLVER, (Assertion) BaselineComparator::assertSolver,
                        "{\"status\":\"VALID\",\"picks\":[\"a\"]}", "/picks/0"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("groups")
    void aFalsifiedActualResultFailsItsOwnGroupWithExpectedAndActual(BaselineGroup group, Assertion assertion, String pinned,
            String place) throws Exception {
        JsonNode expected = MAPPER.readTree(pinned);
        JsonNode actual = expected.deepCopy();
        falsify(actual, place);
        assertThatThrownBy(() -> assertion.check("case-1", expected, actual)).isInstanceOf(AssertionError.class)
                .hasMessageContaining("baseline group " + group + ", case case-1: 1 difference(s)")
                .hasMessageContaining(place + ": expected " + expected.at(place) + ", actual \"falsified\"");
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("groups")
    void anEqualResultPasses(BaselineGroup group, Assertion assertion, String pinned, String place) throws Exception {
        JsonNode expected = MAPPER.readTree(pinned);
        assertThatCode(() -> assertion.check("case-1", expected, expected.deepCopy())).doesNotThrowAnyException();
    }

    @Test
    void reorderedIssuesAreReportedAsADifferentOrder() throws Exception {
        JsonNode expected = MAPPER.readTree("{\"issues\":[{\"code\":\"A\"},{\"code\":\"B\"}]}");
        ObjectNode actual = expected.deepCopy();
        ArrayNode issues = (ArrayNode) actual.path("issues");
        issues.add(issues.remove(0));
        assertThatThrownBy(() -> BaselineComparator.assertCheck("case-1", expected, actual))
                .isInstanceOf(AssertionError.class).hasMessageContaining("baseline group CHECK")
                .hasMessageContaining("/issues: different order, expected " + expected.path("issues")
                        + ", actual " + issues);
    }

    @Test
    void aMissingAndAnAddedFieldAreDifferences() throws Exception {
        JsonNode expected = MAPPER.readTree("{\"a\":\"1\"}");
        JsonNode actual = MAPPER.readTree("{\"b\":\"1\"}");
        assertThatThrownBy(() -> BaselineComparator.assertStructure("case-1", expected, actual))
                .hasMessageContaining("/a: expected \"1\", actual <absent>")
                .hasMessageContaining("/b: expected <absent>, actual \"1\"");
    }

    @Test
    void runtimeIdsKeyOrderAndNumberScaleDoNotMatterButArrayOrderDoes() throws Exception {
        String first = "{\"b\":1.50,\"a\":\"x:11111111-1111-4111-8111-111111111111\",\"at\":\"2026-01-01T00:00:00Z\","
                + "\"same\":\"11111111-1111-4111-8111-111111111111\"}";
        String second = "{\"same\":\"22222222-2222-4222-8222-222222222222\",\"at\":\"2026-01-01T07:00:00+07:00\","
                + "\"a\":\"x:22222222-2222-4222-8222-222222222222\",\"b\":1.5}";
        Set<String> dropped = Set.of("at");
        assertThat(BaselineJson.normalize(MAPPER.readTree(second), dropped))
                .isEqualTo(BaselineJson.normalize(MAPPER.readTree(first), dropped));
        assertThat(BaselineJson.normalize(MAPPER.readTree("[1,2]"), dropped))
                .isNotEqualTo(BaselineJson.normalize(MAPPER.readTree("[2,1]"), dropped));
    }

    @Test
    void twoDifferentRuntimeIdsStayDifferentAndCorpusIdsAreKept() throws Exception {
        JsonNode normalized = BaselineJson.normalize(MAPPER.readTree("[\"11111111-1111-4111-8111-111111111111\","
                + "\"22222222-2222-4222-8222-222222222222\",\"ba5e0000-0000-7000-8000-000000000001\"]"), Set.of());
        assertThat(normalized.toString())
                .isEqualTo("[\"uuid-1\",\"uuid-2\",\"ba5e0000-0000-7000-8000-000000000001\"]");
    }

    /** An issue key holds generated ids, which differ between runs; the rest of the key is compared. */
    @Test
    void anIssueKeyIsComparedWithoutItsGeneratedIds() throws Exception {
        Set<String> dropped = Set.of();
        JsonNode first = BaselineJson.normalize(MAPPER.readTree(
                "{\"issues\":[{\"key\":\"ans:11111111-1111-4111-8111-111111111111\"}]}"), dropped);
        JsonNode again = BaselineJson.normalize(MAPPER.readTree(
                "{\"issues\":[{\"key\":\"ans:22222222-2222-4222-8222-222222222222\"}]}"), dropped);
        JsonNode other = BaselineJson.normalize(MAPPER.readTree(
                "{\"issues\":[{\"key\":\"grp:22222222-2222-4222-8222-222222222222\"}]}"), dropped);
        assertThatCode(() -> BaselineComparator.assertCheck("case-1", first, again)).doesNotThrowAnyException();
        assertThatThrownBy(() -> BaselineComparator.assertCheck("case-1", first, other)).hasMessageContaining("/issues/0/key");
    }

    /** A field the product left out is written to a file as null, so it must compare as null. */
    @Test
    void aMissingNodeInsideAResultComparesAsTheNullItIsWrittenAs() throws Exception {
        ObjectNode actual = MAPPER.createObjectNode();
        actual.set("maxPoints", MAPPER.createObjectNode().path("absent"));
        JsonNode normalized = BaselineJson.normalize(actual, Set.of());
        JsonNode written = MAPPER.readTree(BaselineJson.write(normalized));
        assertThatCode(() -> BaselineComparator.assertStructure("case-1", written, normalized)).doesNotThrowAnyException();
    }

    private static void falsify(JsonNode document, String place) {
        int cut = place.lastIndexOf('/');
        JsonNode parent = document.at(place.substring(0, cut));
        String name = place.substring(cut + 1);
        if (parent.isArray()) {
            ((ArrayNode) parent).set(Integer.parseInt(name), "falsified");
        } else {
            ((ObjectNode) parent).put(name, "falsified");
        }
    }
}
