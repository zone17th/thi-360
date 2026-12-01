package vn.unicom.thi360.exam.domain.solver;

import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.G10;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.G11;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.NB;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.SA;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.SC;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.TH;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.answerQuotas;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.cand;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.dim;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.group;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.path;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.section;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.set;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.source;
import static vn.unicom.thi360.exam.domain.solver.SolverTestFixtures.unit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import vn.unicom.thi360.exam.baseline.BaselineAdapter;
import vn.unicom.thi360.exam.baseline.BaselineCorpus;
import vn.unicom.thi360.exam.baseline.BaselineGroup;

/** The picks of the solver for a fixed pool and seed, without a database. */
class SolverSeedStabilityTest {
    private static final long[] SEEDS = {1, 7, 42, 2026, 987654321};

    static Stream<Arguments> cases() {
        List<PathCandidate> singles = new ArrayList<>();
        for (int i = 0; i < 24; i++) {
            singles.add(cand("q" + i, i % 3 == 0 ? SA : SC, i % 2 == 0 ? G10 : G11, i % 4 < 2 ? NB : TH));
        }
        List<PathCandidate> sets = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            CountingUnit[] units = new CountingUnit[3 + i % 3];
            for (int u = 0; u < units.length; u++) {
                units[u] = unit("s" + i + "c" + u, SC, G10, u == 0 ? NB : TH);
            }
            sets.add(set("s" + i, units));
        }
        return Stream.of(
                Arguments.of("single-group", path(section("TOAN", 8, group("g1", 8))), source(singles)),
                Arguments.of("answer-quotas", path(section("TOAN", 8,
                        BaselineAdapter.answerQuotasOnly(answerQuotas(dim(SC, 5), dim(SA, 3))), group("g1", 8))), source(singles)),
                Arguments.of("flexible-set", path(section("LY", 16, BaselineAdapter.flexibleSets("g1", 16))),
                        source(Map.of("g1", sets))),
                Arguments.of("fixed-sets", path(section("LY", 12, BaselineAdapter.fixedSets("g1", 3, 4))),
                        source(Map.of("g1", sets))),
                Arguments.of("no-source", path(section("TOAN", 30, group("g1", 30))), source(singles)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void everySeedPicksTheSameQuestions(String id, SolvePath path, CandidateSource source) {
        ArrayNode results = new ObjectMapper().createArrayNode();
        results.add(BaselineAdapter.solve(path, source, null));
        for (long seed : SEEDS) {
            results.add(BaselineAdapter.solve(path, source, seed));
        }
        BaselineCorpus.get().verify(BaselineGroup.SOLVER, id, results);
    }
}
