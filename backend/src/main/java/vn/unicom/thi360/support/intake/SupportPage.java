package vn.unicom.thi360.support.intake;

import vn.unicom.thi360.shared.api.ValidationException;
import vn.unicom.thi360.support.intake.SupportIntake.Page;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Function;

record SupportPage(String scope, UUID cursor, int size) {
    static SupportPage parse(String scope, String token, int size) {
        if (size < 1 || size > 100) throw invalid();
        UUID id = null;
        if (token != null) {
            try {
                byte[] raw = Base64.getUrlDecoder().decode(token);
                if (raw.length != 32) throw invalid();
                var buf = ByteBuffer.wrap(raw);
                id = new UUID(buf.getLong(), buf.getLong());
                if (!new UUID(buf.getLong(), buf.getLong()).equals(binding(scope, id)))
                    throw invalid();
            } catch (IllegalArgumentException ex) {
                throw invalid();
            }
        }
        return new SupportPage(scope, id, size);
    }

    private static UUID binding(String scope, UUID id) {
        return UUID.nameUUIDFromBytes((scope + ":" + id).getBytes(StandardCharsets.UTF_8));
    }

    private static ValidationException invalid() {
        return new ValidationException(List.of());
    }

    <T, R> Page<R> project(List<T> rows, Function<T, UUID> idOf, Function<T, R> view) {
        String next = null;
        if (rows.size() > size) {
            UUID id = idOf.apply(rows.get(size - 1)), tag = binding(scope, id);
            var buf =
                    ByteBuffer.allocate(32)
                            .putLong(id.getMostSignificantBits())
                            .putLong(id.getLeastSignificantBits())
                            .putLong(tag.getMostSignificantBits())
                            .putLong(tag.getLeastSignificantBits());
            next = Base64.getUrlEncoder().withoutPadding().encodeToString(buf.array());
        }
        return new Page<>(rows.stream().limit(size).map(view).toList(), next);
    }
}
