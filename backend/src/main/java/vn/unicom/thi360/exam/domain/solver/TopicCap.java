package vn.unicom.thi360.exam.domain.solver;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Objects;

/**
 * An upper bound on topic units (UNI-2758 rules 2 and 3-exact): at most {@code max} selected counting units carry
 * a node of {@code nodeIds}. {@code nodeIds} already contain the descendants of the declared nodes. A single
 * question is one unit, a set is one unit per child; every carrying unit counts, also one that fills another
 * minimum quota. The minimum half of an exact rule is an ordinary {@link TopicQuota}.
 *
 * @param id      the rule id, reported when the cap makes a section infeasible
 * @param groupId  null bounds the whole section; otherwise only the units of that block (all slots of a slot parent)
 * @param nodeIds  nodes (with descendants) a unit carries when any of its MAPIDs is among them
 * @param max      the highest number of carrying units, zero allowed
 * @param groupIds without a {@code groupId}, a non-empty list bounds only the units of those blocks (the blocks of
 *                 one question kind, uniworkos UNI-1770)
 */
public record TopicCap(String id, String groupId, List<String> nodeIds, int max,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<String> groupIds) {
    public TopicCap {
        Objects.requireNonNull(id, "id must not be null");
        if (max < 0) throw new IllegalArgumentException("max must not be negative");
        nodeIds = List.copyOf(nodeIds);
        groupIds = groupIds == null ? List.of() : List.copyOf(groupIds);
    }

    public TopicCap(String id, String groupId, List<String> nodeIds, int max) {
        this(id, groupId, nodeIds, max, List.of());
    }

    /** Whether the units of the block (or slot parent) {@code scopeId} count against this cap. */
    public boolean covers(String scopeId) {
        if (groupId != null) return groupId.equals(scopeId);
        return groupIds.isEmpty() || groupIds.contains(scopeId);
    }
}
