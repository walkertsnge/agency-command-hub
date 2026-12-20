// Next steps (spec 6.1): one list of what is most urgent across clients, whatever kind of work it is.

export type TodayItem = {
  /** Unique in the list: one client can have several steps. */
  key: string;
  kind: "action" | "edit" | "report" | "deposit";
  /** The client. */
  id: string;
  /** The row to mark done: the client, the edit request, the report. */
  refId: string;
  slug: string;
  name: string;
  action: string;
  due: string | null;
  dueState: "today" | "overdue" | null;
  holder: string | null;
  href: string;
  /** False when it needs more than a click, like writing the report; the row then links to the work. */
  oneClick: boolean;
};

const HOUR = 3_600_000;
/** An edit request joins the list this long before its 48 hours are up. */
export const EDIT_NEAR = 12 * HOUR;
/** A deposit is asked for at Won; after this many days it belongs on the list. */
const DEPOSIT_DAYS = 3;

type Client = {
  id: string;
  slug: string;
  business_name: string;
  stage: string;
  stage_changed_at: string;
  next_action: string | null;
  next_action_due: string | null;
  deposit_status: string;
  holder: { name: string } | null;
};
type Edit = { id: string; client_id: string; request: string; due_at: string };
type Report = { id: string; client_id: string; month: string; due_on: string | null; shared_at: string | null };

/** Oldest due first; steps without a date last. `today` is the date in Madrid. */
export function nextSteps({ clients, edits, reports, now, today }: { clients: Client[]; edits: Edit[]; reports: Report[]; now: number; today: string }): TodayItem[] {
  const byId = new Map(clients.map((c) => [c.id, c]));
  const day = (due: string | null): TodayItem["dueState"] => (!due ? null : due.slice(0, 10) < today ? "overdue" : due.slice(0, 10) === today ? "today" : null);
  const step = (c: Client, kind: TodayItem["kind"], refId: string, rest: Pick<TodayItem, "action" | "due" | "dueState" | "oneClick"> & { tab?: string }): TodayItem => ({
    key: `${kind}:${refId}`,
    kind,
    id: c.id,
    refId,
    slug: c.slug,
    name: c.business_name,
    action: rest.action,
    due: rest.due,
    dueState: rest.dueState,
    holder: c.holder?.name ?? null,
    href: `/clients/${c.slug}${rest.tab ? `/${rest.tab}` : ""}`,
    oneClick: rest.oneClick,
  });
  const out: TodayItem[] = [];
  for (const c of clients) {
    if (c.next_action && c.stage !== "lost" && c.stage !== "parked")
      out.push(step(c, "action", c.id, { action: c.next_action, due: c.next_action_due, dueState: day(c.next_action_due), oneClick: true }));
    if (["won", "building", "live"].includes(c.stage) && c.deposit_status !== "paid") {
      // The stage date is only the Won date while the card is in Won; later it is overdue anyway.
      const due = new Date(Date.parse(c.stage_changed_at) + DEPOSIT_DAYS * 24 * HOUR).toISOString();
      if (c.stage !== "won" || Date.parse(due) <= now)
        out.push(step(c, "deposit", c.id, { action: "Deposit not paid yet", due: c.stage === "won" ? due : c.stage_changed_at, dueState: "overdue", oneClick: false, tab: "money" }));
    }
  }
  for (const e of edits) {
    const c = byId.get(e.client_id);
    const left = Date.parse(e.due_at) - now;
    if (c && left <= EDIT_NEAR) out.push(step(c, "edit", e.id, { action: `Edit: ${e.request}`, due: e.due_at, dueState: left < 0 ? "overdue" : "today", oneClick: true, tab: "retainer" }));
  }
  for (const r of reports) {
    const c = byId.get(r.client_id);
    if (c && r.due_on && r.due_on <= today)
      out.push(step(c, "report", r.id, { action: r.shared_at ? "Send the monthly report" : "Write the monthly report", due: r.due_on, dueState: day(r.due_on), oneClick: !!r.shared_at, tab: "retainer" }));
  }
  return out.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}
