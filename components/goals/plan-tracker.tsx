import Link from "next/link";
import { STATUS_GLYPH } from "@/components/ui/status-pill";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatDate, formatEur, formatInt } from "@/lib/format";
import { addDays } from "@/lib/goals";
import type { PlanPhase } from "@/lib/plan";
import { ExtendPhase, GateInput } from "./plan-islands";

export type GateState = { value: number | null; met: boolean };
export type Checkpoint = { day: number; clients: number | null; note: string | null; collectedCents: number | null; mrrCents: number | null; activity: string | null };

/** Criteria counted from rows; everything else is entered by hand. */
const COUNTED = new Set(["demo_sites_live", "clients_paying", "collected_cents", "active_clients", "mrr_cents"]);

/** The 90-day plan (spec 6.10 and 6.1): phases, gates with a progress bar per criterion, suggested checkpoints. */
export function PlanTracker({
  startDate,
  day,
  days,
  phases,
  current,
  gates,
  checkpoints,
  note,
  canEdit,
}: {
  startDate: string | null;
  day: number | null;
  days: number;
  phases: PlanPhase[];
  current: number | null;
  gates: Record<string, GateState>;
  checkpoints: Checkpoint[];
  note: string | null;
  canEdit: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-[14px] text-ink-dim">
        {startDate && day != null ? (
          <>
            <span className="tabular text-ink" title={`Source: plan start date ${startDate}`} data-testid="plan-day">
              {day < 1 ? `Starts in ${1 - day} days` : `Day ${day} of ${days}`}
            </span>
            {` · started ${formatDate(startDate)}`}
            {canEdit ? (
              <>
                {" · "}
                <Link href="/settings/plan" className="rounded-xs text-amber underline underline-offset-2">
                  Change
                </Link>
              </>
            ) : null}
          </>
        ) : canEdit ? (
          <Link href="/settings/plan" className="rounded-xs text-amber underline underline-offset-2">
            Set the plan start date
          </Link>
        ) : (
          "The plan has no start date yet."
        )}
      </p>
      <ol className="grid gap-3 xl:grid-cols-3">
        {phases.map((p, k) => {
          const state = day == null ? "ahead" : k === current ? "current" : (current == null ? day > p.end_day : k < current) ? "done" : "ahead";
          const left = day == null ? null : p.end_day - day;
          const open = p.gate.filter((g) => !gates[g.key]?.met).length;
          return (
            <li key={p.key} className={cn("panel flex flex-col gap-4 p-5", state === "current" && "border-amber/50")} data-phase={p.key} aria-current={state === "current" ? "step" : undefined}>
              <div>
                <p className="label">
                  Phase {k + 1} · days {p.start_day}–{p.end_day} · {state === "current" ? "now" : state}
                </p>
                <h3 className="mt-1 text-[18px] font-medium text-ink">{p.name}</h3>
                {p.focus ? <p className="mt-1 text-[14px] text-ink-dim">{p.focus}</p> : null}
                {startDate ? <p className="tabular mt-1 text-[12px] text-ink-dim">Until {formatDate(addDays(startDate, p.end_day - 1))}</p> : null}
              </div>
              <ul aria-label={`Gate ${k + 1}`} className="flex flex-col gap-3">
                {p.gate.map((g) => {
                  const st = gates[g.key] ?? { value: null, met: false };
                  const money = g.metric.endsWith("_cents");
                  const fmt = money ? formatEur : formatInt;
                  return (
                    <li key={g.key} data-gate={g.key} title={COUNTED.has(g.metric) ? "Source: counted from the hub's own rows" : "Source: entered by hand"}>
                      <div className="flex items-baseline justify-between gap-3 text-[14px]">
                        <span className={st.met ? "text-ink" : "text-ink-dim"}>
                          <span aria-hidden className={st.met ? "text-gold" : undefined}>
                            {st.met ? "✓" : "○"}{" "}
                          </span>
                          {g.label}
                          <span className="sr-only">{st.met ? ", met" : ", not met"}</span>
                        </span>
                        {COUNTED.has(g.metric) ? (
                          <span className="tabular shrink-0 text-[13px] text-ink-dim">{st.value == null ? "No data yet" : `${fmt(st.value)} / ${fmt(g.target)}`}</span>
                        ) : (
                          <GateInput gateKey={g.key} label={g.label} target={g.target} value={st.value ?? 0} />
                        )}
                      </div>
                      <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-pill bg-line-hi">
                        <div className="plan-fill h-full rounded-pill bg-amber" style={{ width: `${Math.min(100, ((st.value ?? 0) / Math.max(g.target, 1)) * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {state === "current" && left != null && left <= 3 && open > 0 ? (
                <div className="mt-auto border-t border-line pt-3 text-[14px]">
                  <p className="text-ink">
                    <span aria-hidden className="text-amber">
                      {STATUS_GLYPH.info}{" "}
                    </span>
                    {left < 0 ? `The gate was due ${-left} day${left === -1 ? "" : "s"} ago` : left === 0 ? "The gate is today" : `${left} day${left === 1 ? "" : "s"} to the gate`}, {open} of {p.gate.length} still open.
                  </p>
                  {canEdit ? <ExtendPhase phaseKey={p.key} /> : <p className="mt-1 text-ink-dim">The owner can extend the phase.</p>}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {checkpoints.length ? (
        <div>
          <h3 className="mb-2 text-[15px] font-medium text-ink">Suggested checkpoints</h3>
          <Table caption="Suggested checkpoints">
            <THead>
              <tr>
                <Th>Day</Th>
                <Th numeric>Clients signed</Th>
                <Th numeric>Collected</Th>
                <Th numeric>MRR</Th>
                <Th>Activity</Th>
              </tr>
            </THead>
            <TBody>
              {checkpoints.map((c) => (
                <Tr key={c.day} className={day != null && day > c.day ? "text-ink-dim" : undefined}>
                  <Td className="tabular">{c.day}</Td>
                  <Td numeric>
                    {c.clients ?? "–"}
                    {c.note ? <span className="text-ink-dim"> ({c.note})</span> : null}
                  </Td>
                  <Td numeric className="text-gold">
                    {c.collectedCents == null ? "–" : formatEur(c.collectedCents)}
                  </Td>
                  <Td numeric className="text-gold">
                    {c.mrrCents == null ? "–" : formatEur(c.mrrCents)}
                  </Td>
                  <Td>{c.activity}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <p className="mt-2 text-[13px] text-ink-dim">
            These are suggestions, not results. {note} {canEdit ? "Edit them in Settings." : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
