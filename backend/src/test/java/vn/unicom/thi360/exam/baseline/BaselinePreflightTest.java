package vn.unicom.thi360.exam.baseline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class BaselinePreflightTest {
    @TempDir Path tree;

    @BeforeEach
    void files() throws Exception {
        Files.createDirectories(tree.resolve("sub"));
        Files.writeString(tree.resolve("a.json"), "{}\n");
        Files.writeString(tree.resolve("sub/b.json"), "[]\n");
    }

    @Test
    void theRightDigestPasses() {
        assertThatCode(() -> BaselinePreflight.requireCorpus(tree, BaselinePreflight.digest(tree))).doesNotThrowAnyException();
        assertThatCode(() -> BaselinePreflight.requireRecordable(tree, BaselinePreflight.digest(tree)))
                .doesNotThrowAnyException();
    }

    @Test
    void aWrongCorpusDigestStopsBeforeAnyComparison() throws Exception {
        String pinned = BaselinePreflight.digest(tree);
        Files.writeString(tree.resolve("sub/b.json"), "[1]\n");
        String actual = BaselinePreflight.digest(tree);
        assertThatThrownBy(() -> BaselinePreflight.requireCorpus(tree, pinned)).isInstanceOf(IllegalStateException.class)
                .hasMessage("baseline corpus changed: expected SHA-256 " + pinned + ", actual " + actual);
    }

    @Test
    void recordingOnAnotherProductTreeIsRefused() throws Exception {
        String productOfB = BaselinePreflight.digest(tree);
        Files.writeString(tree.resolve("New.java"), "class New {}\n");
        assertThatThrownBy(() -> BaselinePreflight.requireRecordable(tree, productOfB))
                .isInstanceOf(IllegalStateException.class).hasMessageStartingWith("baseline.record refused")
                .hasMessageContaining(productOfB);
    }

    @Test
    void renamingAFileChangesTheDigest() throws Exception {
        String before = BaselinePreflight.digest(tree);
        Files.move(tree.resolve("a.json"), tree.resolve("c.json"));
        assertThat(BaselinePreflight.digest(tree)).isNotEqualTo(before);
    }

    @Test
    void aKindWithoutACaseIsAnErrorOfTheCorpus() throws Exception {
        ObjectNode manifest = (ObjectNode) new ObjectMapper()
                .readTree(Path.of("src/test/resources/baseline/manifest.json").toFile());
        List<BaselineCorpus.Case> all = BaselineCorpus.cases(manifest);
        assertThatCode(() -> BaselineCorpus.requireEveryKind(all)).doesNotThrowAnyException();
        assertThat(all).extracting(BaselineCorpus.Case::kind).containsAll(BaselineCorpus.KINDS);
        ArrayNode cases = (ArrayNode) manifest.path("cases");
        for (int i = cases.size() - 1; i >= 0; i--) {
            if ("SPT".equals(cases.get(i).path("kind").asText())) {
                cases.remove(i);
            }
        }
        assertThatThrownBy(() -> BaselineCorpus.requireEveryKind(BaselineCorpus.cases(manifest)))
                .hasMessage("baseline has no case of kind SPT");
    }
}
