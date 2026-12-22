import { formatDate, formatEur } from "@/lib/format";

// How the append-only approval log reads on screen and in the CSV. Rows keep whatever the database stored.

export const APPROVAL_LABEL: Record<string, string> = {
  proposal_sent: "Proposal link opened",
  payment_recorded: "Payment recorded by hand",
  stage_won: "Moved to Won",
  stage_lost: "Marked as lost",
  report_sent: "Monthly report sent",
  checklist_signoff: "Checklist sign-off",
  client_deleted: "Client deleted",
};
export const approvalLabel = (type: string) => APPROVAL_LABEL[type] ?? type.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

type Json = unknown;
/** Fields that are only useful to the database. */
const HIDDEN = new Set(["package_id", "id", "site_id"]);

const fieldName = (key: string) =>
  key
    .replace(/_cents$/, "")
    .replace(/_(at|on)$/, "")
    .replaceAll("_", " ")
    .replace(/\biva\b/, "IVA")
    .replace(/^./, (c) => c.toUpperCase());

function value(key: string, v: Json): string {
  if (typeof v === "number" && key.endsWith("_cents")) return formatEur(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}(T|$)/.test(v)) return formatDate(v);
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v).replaceAll("_", " ");
  return JSON.stringify(v);
}

export type Field = { key: string; name: string; before: string | null; after: string | null };

const entries = (v: Json): [string, Json][] =>
  v == null ? [] : typeof v === "object" && !Array.isArray(v) ? Object.entries(v).filter(([k, x]) => x != null && x !== "" && !HIDDEN.has(k)) : [["text", v]];

/** The approved version field by field. `before` is set only where the proposal was edited. */
export function approvalFields(proposed: Json, approved: Json): Field[] {
  const was = new Map(entries(proposed));
  const is = new Map(entries(approved));
  const compare = was.size > 0;
  return [...new Set([...is.keys(), ...was.keys()])].map((key) => {
    const after = is.has(key) ? value(key, is.get(key)) : null;
    const before = was.has(key) ? value(key, was.get(key)) : null;
    return { key, name: fieldName(key), after, before: compare && before !== after ? (before ?? "nothing") : null };
  });
}

export const fieldsText = (fields: Field[]) => fields.map((f) => `${f.name}: ${f.after ?? "removed"}${f.before ? ` (was ${f.before})` : ""}`).join("; ");
