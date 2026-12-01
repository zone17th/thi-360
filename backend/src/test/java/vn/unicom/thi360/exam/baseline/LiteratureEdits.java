package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;

/** Edits of a Literature exam as the web sends them. */
final class LiteratureEdits {
    private LiteratureEdits() {
    }

    /** Only an ESSAY row may be omitted; a subject that ends with another row first gets one, as the web adds it. */
    private static String withEssay(AbstractBaselineIT it, BaselineCorpus.Case each) throws Exception {
        String base = it.createFromTemplate(each);
        JsonNode before = it.structure(base);
        if (!"ESSAY".equals(lastRow(before).path("questionType").asText())) {
            ObjectNode edited = before.deepCopy();
            addRow(edited, "ESSAY", 1);
            it.save(base, before, edited);
        }
        return base;
    }

    static String omitLastRow(AbstractBaselineIT it, BaselineCorpus.Case each) throws Exception {
        String base = withEssay(it, each);
        JsonNode before = it.structure(base);
        ObjectNode edited = before.deepCopy();
        ObjectNode row = lastRow(edited);
        AbstractBaselineIT.omit(edited, row, true, AbstractBaselineIT.questions(row));
        it.save(base, before, edited);
        return base;
    }

    /** The exam, and what the product answered to the two saves: its last row takes the remainder, then is omitted. */
    record Remainder(String base, ArrayNode saved) {
    }

    static Remainder omitRemainderRow(AbstractBaselineIT it, BaselineCorpus.Case each) throws Exception {
        String base = withEssay(it, each);
        JsonNode before = it.structure(base);
        ObjectNode edited = before.deepCopy();
        ObjectNode row = lastRow(edited);
        row.putNull("questionCount");
        ArrayNode saved = new ObjectMapper().createArrayNode();
        saved.add(it.trySave(base, before, edited));
        // The web holds the place of an omitted remainder row: the counts of the section and the part stay (R2-21).
        before = it.structure(base);
        edited = before.deepCopy();
        lastRow(edited).put("omitted", true);
        saved.add(it.trySave(base, before, edited));
        return new Remainder(base, saved);
    }

    static ObjectNode lastRow(JsonNode structure) {
        ArrayNode rows = (ArrayNode) AbstractBaselineIT.literatureSection(structure).path("blocks");
        return (ObjectNode) rows.get(rows.size() - 1);
    }

    /** The essay row the chains switch: the one with the highest points. */
    static ObjectNode essay(JsonNode structure) {
        ObjectNode found = null;
        for (JsonNode row : AbstractBaselineIT.literatureSection(structure).path("blocks")) {
            if ("ESSAY".equals(row.path("questionType").asText()) && (found == null || row.path("requiredPointsPerQuestion")
                    .decimalValue().compareTo(found.path("requiredPointsPerQuestion").decimalValue()) > 0)) {
                found = (ObjectNode) row;
            }
        }
        if (found == null) {
            throw new AssertionError("no ESSAY row");
        }
        return found;
    }

    static void addRow(ObjectNode structure, String type, int questions) {
        ObjectNode section = AbstractBaselineIT.literatureSection(structure);
        BigDecimal each = lastRow(structure).path("requiredPointsPerQuestion").decimalValue();
        ((ArrayNode) section.path("blocks")).addObject().put("name", "Added row").put("questionType", type)
                .put("questionCount", questions).put("requiredPointsPerQuestion", each);
        AbstractBaselineIT.grow(structure, section, questions, each.multiply(BigDecimal.valueOf(questions)));
    }
}
