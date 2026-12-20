import type { Stage } from "@/lib/pipeline";
import type { RingState } from "./palette";

/**
 * A client as a node of light in the engine (Lost excluded). Everything here comes from rows: a value is null
 * when there is no row behind it, and the scene then draws nothing for it (no stream, no ring).
 */
export type SceneClient = {
  id: string;
  slug: string;
  name: string;
  stage: Stage;
  nextAction: string | null;
  nextDue: string | null;
  /** "today" when the next action is due today (Madrid), "overdue" when it is past. */
  due: "today" | "overdue" | null;
  /** Monthly retainer in cents: the package's tier until it has a subscription, then that. */
  monthlyCents: number | null;
  /** Build fee in cents (the package's), used by Won/Building and proposal streams. */
  buildCents: number | null;
  /** Where the stream speed comes from, shown in the legend and the node tag. */
  valueSource: "package" | "subscription" | null;
  packageName: string | null;
  /** Builds: share of checklist items done, 0–1; null without a site checklist. */
  checklistPct: number | null;
  /** Health: 30-day uptime 0–100 from the site row, null when not monitored. */
  uptimePct: number | null;
  /** Worst open alert for the client. */
  alert: "warn" | "danger" | null;
  /** Last activity row for this client, ISO time. */
  touchedAt: string | null;
};

export type SceneData = {
  clients: SceneClient[];
  /** MRR from subscriptions; null until M4 syncs payments (the orb then runs at 25% and the readout says so). */
  mrrCents: number | null;
  /** 0–1 from the current rank to the next one; null while MRR is unknown. The core brightens with it. */
  rankProgress: number | null;
  /** One entry per plan phase. */
  ring: RingState[];
  /** Phase boundaries as fractions of the ring (gate markers), e.g. [14/90, 45/90, 1]. */
  gates: number[];
  /** Where today sits on the ring, 0–1. null without a plan start date. */
  today: number | null;
  /** Rows in activity since 00:00 Europe/Madrid: sets the breathing rate. */
  activityToday: number;
  /** Newest activity row, so the client can tell a new one when it polls. */
  latestActivityAt: string | null;
  /** An unresolved critical alert: the orb's edge tints and its breath double-beats. */
  alertHigh: boolean;
  /** No clients yet: the orb sleeps. */
  dormant: boolean;
  /** This week's outreach actuals (all partners), null when no goals_weekly rows exist. */
  outreach: { doors: number; conversations: number; sitdowns: number } | null;
};

/** Stage groups, from the core outwards (A6). */
export const SHELL_RADIUS = { inner: 3.0, middle: 4.2, outer: 5.6, far: 7.2 } as const;

export function shellOf(stage: Stage): keyof typeof SHELL_RADIUS | null {
  switch (stage) {
    case "live":
      return "inner";
    case "won":
    case "building":
      return "middle";
    case "sitdown_booked":
    case "proposal_sent":
      return "outer";
    case "lead":
    case "demo_built":
    case "contacted":
    case "parked":
      return "far";
    default:
      return null;
  }
}
