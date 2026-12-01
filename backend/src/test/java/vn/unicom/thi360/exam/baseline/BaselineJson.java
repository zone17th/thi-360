package vn.unicom.thi360.exam.baseline;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The normalization written in {@code manifest.json}; arrays keep their order, because order is what a baseline guards. */
final class BaselineJson {
    private static final Pattern UUID_TEXT =
            Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final List<String> STABLE_UUID_PREFIXES = List.of("ba5e", "00000000-0000-7000-");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private BaselineJson() {
    }

    static JsonNode normalize(JsonNode node, Set<String> volatileFields) {
        return new Run(volatileFields).apply(node);
    }

    /** Replaces generated ids by stable ids that keep the shape of a UUID, and changes nothing else. */
    static JsonNode nameRuntimeIds(JsonNode node) {
        Map<String, String> ordinals = new HashMap<>();
        Matcher matcher = UUID_TEXT.matcher(node.toString());
        String named = matcher.replaceAll(match -> {
            String id = match.group();
            return stable(id) ? id : ordinals.computeIfAbsent(id,
                    key -> String.format(java.util.Locale.ROOT, "ba5e0000-0000-7000-9000-%012d", ordinals.size() + 1));
        });
        try {
            return MAPPER.reader().with(com.fasterxml.jackson.databind.DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                    .readTree(named);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static boolean stable(String id) {
        return STABLE_UUID_PREFIXES.stream().anyMatch(id::startsWith);
    }

    static String write(JsonNode node) {
        try {
            return MAPPER.writerWithDefaultPrettyPrinter().writeValueAsString(node).replace("\r\n", "\n") + "\n";
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static final class Run {
        private final Set<String> volatileFields;
        private final Map<String, String> ordinals = new HashMap<>();

        private Run(Set<String> volatileFields) {
            this.volatileFields = volatileFields;
        }

        private JsonNode apply(JsonNode node) {
            if (node.isObject()) {
                ObjectNode out = JsonNodeFactory.instance.objectNode();
                Set<String> names = new TreeSet<>();
                node.fieldNames().forEachRemaining(names::add);
                names.removeAll(volatileFields);
                for (String name : names) {
                    if (!UUID_TEXT.matcher(name).find()) {
                        out.set(name, apply(node.get(name)));
                    }
                }
                for (String name : names) {
                    if (UUID_TEXT.matcher(name).find()) {
                        out.set(text(name), apply(node.get(name)));
                    }
                }
                return out;
            }
            if (node.isArray()) {
                ArrayNode out = JsonNodeFactory.instance.arrayNode();
                node.forEach(child -> out.add(apply(child)));
                return out;
            }
            if (node.isMissingNode()) {
                return JsonNodeFactory.instance.nullNode();
            }
            if (node.isNumber()) {
                return JsonNodeFactory.instance.textNode("n:" + node.decimalValue().stripTrailingZeros().toPlainString());
            }
            return node.isTextual() ? JsonNodeFactory.instance.textNode(text(node.asText())) : node;
        }

        private String text(String value) {
            Matcher matcher = UUID_TEXT.matcher(value);
            return matcher.replaceAll(match -> {
                String id = match.group();
                return stable(id) ? id
                        : ordinals.computeIfAbsent(id, key -> "uuid-" + (ordinals.size() + 1));
            });
        }
    }
}
