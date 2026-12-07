import { expect, it } from "vitest";
import { listParams, readFilters } from "./query";
it("round trips direct filters including actor vs related account and exact version", () => {
  const input = new URLSearchParams({
    targetType: "exam",
    targetId: "id",
    targetVersion: "01",
    actorId: "actor",
    relatedAccountId: "related",
    action: "EDIT",
    from: "2026-01-01T00:00:00Z",
    to: "2026-01-01T00:00:00Z",
    size: "100",
    page: "2",
  });
  const q = readFilters(input)!;
  for (const [k, v] of input) expect(listParams(q).get(k)).toBe(v);
  expect(q.sort).toBe("occurredAt,desc");
});
it.each([
  "size=0",
  "size=101",
  "page=-1",
  "page=2.5",
  "actorType=unknown",
  "outcome=unknown",
  "from=abc",
  "from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z",
])("rejects invalid filters instead of broadening: %s", (s) =>
  expect(readFilters(new URLSearchParams(s))).toBeNull(),
);
