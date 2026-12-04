package vn.unicom.thi360.support.intake.port;

import java.util.List;
import java.util.UUID;

/**
 * Source modules return only currently visible stable IDs. No answer, asset, URL or grant enters
 * support.
 */
public interface SupportReferenceSource {
    enum Kind {
        ORDER,
        ATTEMPT,
        RESULT,
        AI
    }

    Kind kind();

    boolean visibleTo(UUID owner, UUID sourceId);

    List<UUID> suggestions(UUID owner, int limit);
}
