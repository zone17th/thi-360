package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

/** Compares normalized documents and names the group, the place, the expected and the actual value. */
public final class BaselineComparator {
    private static final int SHOWN = 20;

    private BaselineComparator() {
    }

    public static void assertStructure(String caseId, JsonNode expected, JsonNode actual) {
        assertSame(BaselineGroup.STRUCTURE, caseId, expected, actual);
    }

    public static void assertCheck(String caseId, JsonNode expected, JsonNode actual) {
        assertSame(BaselineGroup.CHECK, caseId, expected, actual);
    }

    public static void assertPaper(String caseId, JsonNode expected, JsonNode actual) {
        assertSame(BaselineGroup.PAPER, caseId, expected, actual);
    }

    public static void assertGrading(String caseId, JsonNode expected, JsonNode actual) {
        assertSame(BaselineGroup.GRADING, caseId, expected, actual);
    }

    public static void assertSolver(String caseId, JsonNode expected, JsonNode actual) {
        assertSame(BaselineGroup.SOLVER, caseId, expected, actual);
    }

    private static void assertSame(BaselineGroup group, String caseId, JsonNode expected, JsonNode actual) {
        List<String> found = new ArrayList<>();
        differences("", expected, actual, found);
        if (!found.isEmpty()) {
            throw new AssertionError("baseline group " + group + ", case " + caseId + ": " + found.size()
                    + " difference(s)\n" + String.join("\n", found.subList(0, Math.min(SHOWN, found.size()))));
        }
    }

    private static void differences(String path, JsonNode expected, JsonNode actual, List<String> found) {
        if (expected.equals(actual)) {
            return;
        }
        if (expected.isObject() && actual.isObject()) {
            TreeSet<String> names = new TreeSet<>();
            expected.fieldNames().forEachRemaining(names::add);
            actual.fieldNames().forEachRemaining(names::add);
            names.forEach(name -> differences(path + "/" + name, expected.path(name), actual.path(name), found));
        } else if (expected.isArray() && actual.isArray()) {
            if (sorted(expected).equals(sorted(actual))) {
                found.add(path + ": different order, expected " + expected + ", actual " + actual);
                return;
            }
            for (int i = 0; i < Math.max(expected.size(), actual.size()); i++) {
                differences(path + "/" + i, expected.path(i), actual.path(i), found);
            }
        } else {
            found.add(path + ": expected " + show(expected) + ", actual " + show(actual));
        }
    }

    private static List<String> sorted(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(value -> values.add(value.toString()));
        values.sort(null);
        return values;
    }

    private static String show(JsonNode node) {
        return node.isMissingNode() ? "<absent>" : node.toString();
    }
}
