"use client";
import { useQuery } from "@tanstack/react-query";
import { Button, FormField, Select } from "@thi360/ui";
import { useLocale, useTranslations, type AbstractIntlMessages } from "next-intl";
import { useMemo, useState } from "react";
import { createBrowserApiClient } from "@/lib/api/client";
import { ApiStatusError } from "@/lib/api/query-client";
import { vnDateStartToIso } from "@/features/orders/format";
import { JournalEntry } from "./journal-entry";
import s from "./dashboard.module.css";

// Dotted audit codes such as EXAM.CREATE are nested keys in next-intl catalogs.
function addActions(labels: Map<string, string>, messages: AbstractIntlMessages, prefix = "") {
  for (const [key, value] of Object.entries(messages)) {
    if (key === "UNKNOWN_ACTION") continue;
    if (typeof value === "string") labels.set(prefix + key, value);
    else addActions(labels, value, prefix + key + ".");
  }
}

export function ShiftJournal({ today, permissions }: { today: string; permissions: ReadonlySet<string> }) {
  const t = useTranslations("opsDashboard"),
    common = useTranslations("common"),
    messages = useTranslations(),
    locale = useLocale();
  const { actions, options } = useMemo(() => {
    const actions = new Map<string, string>();
    for (const group of ["catalog.auditActions", "orders.auditActions", "users.auditActions", "opsDashboard.actions"]) {
      addActions(actions, messages.raw(group));
    }
    const options = Array.from(actions, ([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, locale));
    return { actions, options: [{ value: "all", label: t("allActions") }, ...options] };
  }, [locale, messages, t]);
  const [page, setPage] = useState(0),
    [action, filter] = useState("");
  const query = useQuery({
    queryKey: ["audit", "dashboard", today, page, action],
    queryFn: async ({ signal }) => {
      const { data, response } = await createBrowserApiClient().GET("/api/v1/admin/audit-events", {
        params: {
          query: {
            from: vnDateStartToIso(today),
            page,
            size: 6,
            sort: "occurredAt,desc",
            ...(action ? { action } : {}),
          },
        },
        signal,
      });
      if (!data) throw new ApiStatusError(response.status);
      return data;
    },
  });
  return (
    <section className={s.panel}>
      <div className={s.head}>
        <div>
          <h2>{t("journal")}</h2>
          <p className={s.sub}>{t("journalDesc")}</p>
        </div>
        <form className="flex max-w-full items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const selected = String(new FormData(e.currentTarget).get("action"));
            filter(actions.has(selected) ? selected : "");
            setPage(0);
          }}
        >
          <FormField label={t("actionFilter")} className="min-w-0 max-w-64">
            {(field) => <Select {...field} name="action" defaultValue="all" options={options} />}
          </FormField>
          <Button type="submit" variant="secondary">{t("filter")}</Button>
        </form>
      </div>
      {query.isPending ? (
        <p>{common("loading")}</p>
      ) : query.isError ? (
        <button className={s.link} onClick={() => void query.refetch()}>
          {t("loadFailed")} · {common("retry")}
        </button>
      ) : (
        <>
          {query.data.items.length === 0 && <p>{t("noEvents")}</p>}
          <ol className={s.feed}>
            {query.data.items.map((event) => (
              <JournalEntry key={event.id} event={event} permissions={permissions}
                actionLabel={actions.get(event.action) ?? t("otherActivity")} />
            ))}
          </ol>
          {(page > 0 || page + 1 < query.data.totalPages) && (
            <div className={s.actionRow}>
              <Button size="sm" variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>
                {t("prevPage")}
              </Button>
              <span>
                {page + 1} / {query.data.totalPages}
              </span>
              <Button size="sm" variant="secondary" disabled={page + 1 >= query.data.totalPages} onClick={() => setPage(page + 1)}>
                {t("nextPage")}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
