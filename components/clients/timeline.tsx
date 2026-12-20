import { STAGE_LABEL, type Stage } from "@/lib/pipeline";
import { formatEur } from "@/lib/format";
import { rankName } from "@/lib/ranks";

type Item = { id: string; kind: string; payload: unknown; actor: string | null; at: string };

const p = (payload: unknown) => (payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {});
const s = (v: unknown) => (typeof v === "string" ? v : "");

/** Decisions also kept in the append-only approval log. */
const APPROVAL: Record<string, string> = {
  proposal_sent: "Proposal link opened for the client",
  payment_recorded: "Payment recorded by hand, logged as an approval",
  stage_won: "Won, confirmed by a person",
  stage_lost: "Marked as lost",
  report_sent: "Monthly report marked as sent",
  checklist_signoff: "Checklist item signed off with proof",
};

export function describeActivity(kind: string, payload: unknown): string {
  const d = p(payload);
  switch (kind) {
    case "client_created":
      return `Added as ${STAGE_LABEL[s(d.stage) as Stage] ?? "a lead"}`;
    case "stage_change":
      return `Moved from ${STAGE_LABEL[s(d.from) as Stage] ?? s(d.from)} to ${STAGE_LABEL[s(d.to) as Stage] ?? s(d.to)}`;
    case "touch":
      return `Touch by ${s(d.channel).replace("_", " ")}${s(d.note) ? `: ${s(d.note)}` : ""}`;
    case "note":
      return s(d.text);
    case "document_added":
      return `File added: ${s(d.title)}`;
    case "intake_submitted":
      return `Intake form submitted (${Number(d.completed_pct) || 0}% complete)`;
    case "payment":
      return `Payment recorded: ${formatEur(Number(d.amount_cents) || 0)} ${s(d.kind)}`;
    case "approval":
      return APPROVAL[s(d.action_type)] ?? `Approved: ${s(d.action_type).replaceAll("_", " ")}`;
    case "proposal_accepted":
      return `Proposal accepted by ${s(d.name)}`;
    case "proposal_declined":
      return "Proposal declined by the client";
    case "next_action_done":
      return `Done: ${s(d.action)}`;
    case "edit_request":
      return `Edit asked by ${s(d.channel).replace("_", " ") || "message"}: ${s(d.request)}`;
    case "edit_request_done":
      return `Edit done${d.on_time === false ? " (past the 48 hours)" : ""}: ${s(d.request)}`;
    case "rank_up":
      return `New rank: ${rankName({ name: s(d.name), level: typeof d.level === "number" ? d.level : null })}`;
    case "rank_down":
      return s(d.name) ? `Rank down to ${rankName({ name: s(d.name), level: typeof d.level === "number" ? d.level : null })}` : "Rank lost";
    default:
      return kind.replaceAll("_", " ");
  }
}

const CLIENT_DID = ["intake_submitted", "proposal_accepted", "proposal_declined"];

/** Newest first. Every value is client or user content, rendered as text only. */
export function Timeline({ items, names }: { items: Item[]; names: Map<string, string> }) {
  if (items.length === 0) return <p className="text-[14px] text-ink-dim">Nothing yet.</p>;
  return (
    <ol className="flex flex-col" data-testid="timeline">
      {items.map((i) => (
        <li key={i.id} className="relative border-l border-line pb-4 pl-4 last:pb-0">
          <span aria-hidden className="absolute top-1.5 -left-[3px] size-[5px] bg-line-hi" />
          <p className="text-[14px] break-words whitespace-pre-line text-ink">{describeActivity(i.kind, i.payload)}</p>
          <p className="tabular mt-0.5 text-[12px] text-ink-dim">
            {new Date(i.at).toLocaleString("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}
            {i.actor ? ` · ${names.get(i.actor) ?? "Someone"}` : CLIENT_DID.includes(i.kind) ? " · the client" : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
