import { describe, expect, it } from "vitest";
import { nextSteps } from "@/lib/next-steps";

const now = Date.parse("2027-01-10T10:00:00Z");
const today = "2027-01-10";
const client = (id: string, over = {}) => ({
  id,
  slug: id,
  business_name: id.toUpperCase(),
  stage: "contacted",
  stage_changed_at: "2027-01-09T10:00:00Z",
  next_action: null as string | null,
  next_action_due: null as string | null,
  deposit_status: "paid",
  holder: { name: "Partner One" },
  ...over,
});

describe("next steps", () => {
  it("mixes every kind of work, oldest due first, undated last", () => {
    const steps = nextSteps({
      now,
      today,
      clients: [
        client("a", { next_action: "Call back", next_action_due: "2027-01-11T09:00:00Z" }),
        client("b", { next_action: "Think about photos" }),
        client("c", { stage: "live" }),
        client("d", { stage: "won", deposit_status: "requested", stage_changed_at: "2027-01-05T10:00:00Z" }),
      ],
      edits: [{ id: "e1", client_id: "c", request: "New menu", due_at: "2027-01-10T08:00:00Z" }],
      reports: [{ id: "r1", client_id: "c", month: "2026-12-01", due_on: "2027-01-03", shared_at: null }],
    });
    expect(steps.map((s) => [s.key, s.dueState, s.oneClick])).toEqual([
      ["report:r1", "overdue", false],
      ["deposit:d", "overdue", false],
      ["edit:e1", "overdue", true],
      ["action:a", null, true],
      ["action:b", null, true],
    ]);
    expect(steps[0]).toMatchObject({ href: "/clients/c/retainer", holder: "Partner One" });
  });

  it("leaves out what is not urgent yet, and parked or lost clients", () => {
    const steps = nextSteps({
      now,
      today,
      clients: [client("a", { stage: "parked", next_action: "Later" }), client("b", { stage: "won", deposit_status: "requested" }), client("c", { stage: "live" })],
      edits: [{ id: "e1", client_id: "c", request: "New menu", due_at: "2027-01-11T08:00:00Z" }],
      reports: [{ id: "r1", client_id: "c", month: "2026-12-01", due_on: "2027-01-12", shared_at: null }],
    });
    expect(steps).toEqual([]);
  });

  it("offers one click for a report whose link is open", () => {
    const [r] = nextSteps({ now, today, clients: [client("c", { stage: "live" })], edits: [], reports: [{ id: "r1", client_id: "c", month: "2026-12-01", due_on: today, shared_at: "2027-01-09T10:00:00Z" }] });
    expect(r).toMatchObject({ action: "Send the monthly report", dueState: "today", oneClick: true });
  });
});
