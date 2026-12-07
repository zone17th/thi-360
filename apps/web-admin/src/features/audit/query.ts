import type { AuditListQuery } from "@thi360/api-client";

export const fields = [
  "targetType",
  "targetId",
  "targetVersion",
  "actorId",
  "relatedAccountId",
  "orderCode",
  "paymentCode",
  "correlationId",
  "module",
  "action",
  "from",
  "to",
] as const;
export function readFilters(params: URLSearchParams): AuditListQuery | null {
  const q: AuditListQuery = { sort: "occurredAt,desc", size: 20, page: 0 };
  for (const key of fields) {
    const value = params.get(key)?.trim();
    if (value) q[key] = value;
  }
  const actor = params.get("actorType"),
    outcome = params.get("outcome");
  if (actor) {
    if (actor !== "USER" && actor !== "PLATFORM" && actor !== "SYSTEM")
      return null;
    q.actorType = actor;
  }
  if (outcome) {
    if (outcome !== "SUCCESS" && outcome !== "FAILURE") return null;
    q.outcome = outcome;
  }
  for (const key of ["page", "size"] as const) {
    if (!params.has(key)) continue;
    const value = params.get(key)!;
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(+value)) return null;
    q[key] = +value;
  }
  if (q.size! < 1 || q.size! > 100 || q.page! > 2147483647) return null;
  for (const time of [q.from, q.to])
    if (
      time &&
      (!/(Z|[+-]\d\d:\d\d)$/i.test(time) || !Number.isFinite(Date.parse(time)))
    )
      return null;
  if (q.from && q.to && Date.parse(q.from) > Date.parse(q.to)) return null;
  return q;
}
export function listParams(query: AuditListQuery) {
  return new URLSearchParams(
    Object.entries(query).map(([key, value]) => [key, String(value)]),
  );
}
