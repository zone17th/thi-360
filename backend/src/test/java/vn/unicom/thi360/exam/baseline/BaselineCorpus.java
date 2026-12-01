package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** The frozen cases of {@code src/test/resources/baseline}, and the one place that compares or records a result. */
public final class BaselineCorpus {
    public static final Set<String> KINDS =
            Set.of("HSA", "QDA", "BCA", "VACT", "SPT", "SP2E", "THPTQG", "HSCA", "VSAT");
    private static final int MIN_SEEDS = 5;
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final Path root;
    private final JsonNode manifest;
    private final Path recordTo;

    public record Case(String id, String kind, String templateCode, String structureFile, List<Long> seeds, JsonNode source) {
        /** A case is named by its id in reports and parameterized tests. */
        @Override
        public String toString() {
            return id;
        }
    }

    private BaselineCorpus(Path root, JsonNode manifest, Path recordTo) {
        this.root = root;
        this.manifest = manifest;
        this.recordTo = recordTo;
    }

    public static BaselineCorpus get() {
        return Holder.INSTANCE;
    }

    /** Opened on first use: the preflight tests read a corpus whose digest is not checked yet. */
    private static final class Holder {
        private static final BaselineCorpus INSTANCE = open();
    }

    private static BaselineCorpus open() {
        Path backend = Path.of("").toAbsolutePath();
        Path root = backend.resolve("src/test/resources/baseline");
        JsonNode manifest = json(root.resolve("manifest.json"));
        requireEveryKind(cases(manifest));
        if (Boolean.getBoolean("baseline.record")) {
            BaselinePreflight.requireRecordable(backend.resolve("src/main"), manifest.path("productSha256").asText());
            return new BaselineCorpus(root, manifest, backend.resolve("target/baseline-record/expected"));
        }
        BaselinePreflight.requireCorpus(root, BaselinePreflight.CORPUS_SHA256);
        return new BaselineCorpus(root, manifest, null);
    }

    static void requireEveryKind(List<Case> cases) {
        Set<String> ids = new HashSet<>();
        for (Case each : cases) {
            if (!ids.add(each.id()) || !KINDS.contains(each.kind())
                    || (each.templateCode() == null) == (each.structureFile() == null)
                    || each.structureFile() != null && each.seeds().size() < MIN_SEEDS) {
                throw new IllegalStateException("invalid baseline case " + each.id());
            }
        }
        for (String kind : KINDS) {
            if (cases.stream().noneMatch(each -> kind.equals(each.kind()) && each.structureFile() != null)
                    || cases.stream().noneMatch(each -> kind.equals(each.kind()) && each.templateCode() != null)) {
                throw new IllegalStateException("baseline has no case of kind " + kind);
            }
        }
    }

    static List<Case> cases(JsonNode manifest) {
        List<Case> cases = new ArrayList<>();
        for (JsonNode node : manifest.path("cases")) {
            List<Long> seeds = new ArrayList<>();
            node.path("seeds").forEach(seed -> seeds.add(seed.asLong()));
            cases.add(new Case(node.path("id").asText(), node.path("kind").asText(), node.path("templateCode").asText(null),
                    node.path("structureFile").asText(null), seeds, node));
        }
        return cases;
    }

    public List<Case> templates() {
        return cases(manifest).stream().filter(each -> each.templateCode() != null).toList();
    }

    public List<Case> structures() {
        return cases(manifest).stream().filter(each -> each.structureFile() != null).toList();
    }

    JsonNode read(String name) {
        return json(root.resolve(name));
    }

    Path file(String name) {
        return root.resolve(name);
    }

    public void verify(BaselineGroup group, String caseId, JsonNode raw) {
        Set<String> volatileFields = new HashSet<>();
        manifest.path("normalization").path(group.directory()).path("dropFields")
                .forEach(field -> volatileFields.add(field.asText()));
        JsonNode actual = BaselineJson.normalize(raw, volatileFields);
        String name = group.directory() + "/" + caseId + ".json";
        if (recordTo != null) {
            write(recordTo.resolve(name), BaselineJson.write(actual));
            return;
        }
        JsonNode expected = read("expected/" + name);
        switch (group) {
            case STRUCTURE -> BaselineComparator.assertStructure(caseId, expected, actual);
            case CHECK -> BaselineComparator.assertCheck(caseId, expected, actual);
            case PAPER -> BaselineComparator.assertPaper(caseId, expected, actual);
            case GRADING -> BaselineComparator.assertGrading(caseId, expected, actual);
            case SOLVER -> BaselineComparator.assertSolver(caseId, expected, actual);
        }
    }

    private static JsonNode json(Path file) {
        try {
            return MAPPER.readTree(file.toFile());
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read " + file, e);
        }
    }

    private static void write(Path file, String content) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, content);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
