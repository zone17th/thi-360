type Failure = "speech" | "focus";
type ActorState = { same: boolean; linked: boolean; visible: boolean; expanded: boolean; focus: string | number };
export type ArrowFacts = {
  sent: boolean; reads: number; inFlight: number; fault: boolean;
  readFailure?: unknown; focusFailure?: unknown;
};

export function qualified(error: unknown, stage: string, facts: ArrowFacts): Failure | undefined {
  if (!facts.sent || facts.fault || facts.inFlight || !(error instanceof Error)) return;
  const m = (error as Error & { matcherResult?: { name?: string; pass?: boolean; expected?: number; actual?: number; log?: string[]; timeout?: number; message?: string } }).matcherResult;
  if (m?.pass !== false) return;
  if (stage === "ArrowDown:read-phrase" && error === facts.readFailure && facts.reads > 0 &&
      m.name === "toBeGreaterThan" && m.message?.includes("Timeout 8000ms exceeded while waiting on the predicate")) return "speech";
  if (stage === "arrow-focus" && error === facts.focusFailure && m.name === "toHaveCount" &&
      m.expected === 1 && m.actual === 0 && m.timeout === 5000 && Array.isArray(m.log)) {
    // Fail closed on new Playwright log shapes, intermediate selector errors, or interrupted retries.
    const selector = "getByRole('menu').getByRole('menuitem').and(locator(':focus'))";
    const lines = m.log.map(line => typeof line === "string" ? line.trim() : "");
    if (lines.length === 4 && lines[0] === '- Expect "toHaveCount" ' + selector + " with timeout 5000ms" &&
        lines[1] === "- waiting for " + selector && /^(?:\d+ × )?locator resolved to 0 elements$/.test(lines[2] ?? "") &&
        lines[3] === '- unexpected value "0"') return "focus";
  }
}

export function safeMenu(s?: ActorState | null) {
  return !!s && s.same && s.linked && s.visible && s.expanded &&
    (s.focus === "menu" || (typeof s.focus === "number" && s.focus >= 0));
}

export async function afterArrowFailure(
  error: unknown, eligible: boolean,
  persist: () => Promise<void>, guard: () => Promise<boolean>, escape: () => Promise<void>,
): Promise<never> {
  try {
    await persist();
    if (eligible && await guard()) await escape();
  } catch {
    // Saving or observing secondary evidence must never replace this case's original error.
  }
  throw error;
}

// Rejected native output is never included in a product receipt.
export function nativeFault(error: unknown) {
  const e = error as { code?: string; stderr?: string; message?: string } | null;
  if (e?.code === "ETIMEDOUT") return "helper-timeout";
  if (/Foreground control|identify active application/.test(String(e?.stderr ?? ""))) return "foreground";
  if (/clipboard/.test(String(e?.stderr ?? ""))) return "clipboard";
  if (e?.message === "Unexpected test window") return "page-origin-or-title";
  return "native-or-input-guard";
}
