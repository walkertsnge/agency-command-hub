import type { Database } from "@/lib/database.types";

export type Stage = Database["public"]["Enums"]["pipeline_stage"];
export type Track = Database["public"]["Enums"]["sales_track"];
export type Channel = Database["public"]["Enums"]["channel_kind"];
export type DepositStatus = Database["public"]["Enums"]["deposit_status"];
export type MandateStatus = Database["public"]["Enums"]["mandate_status"];

/** Board columns in order (spec 6.2), then Parked and Lost. */
export const STAGES: { id: Stage; label: string }[] = [
  { id: "lead", label: "Lead" },
  { id: "demo_built", label: "Demo built" },
  { id: "contacted", label: "Contacted" },
  { id: "sitdown_booked", label: "Sit-down booked" },
  { id: "proposal_sent", label: "Proposal sent" },
  { id: "won", label: "Won" },
  { id: "building", label: "Building" },
  { id: "live", label: "Live (retainer)" },
  { id: "parked", label: "Parked" },
  { id: "lost", label: "Lost" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<Stage, string>;
export const STAGE_IDS = STAGES.map((s) => s.id) as [Stage, ...Stage[]];

/** Stages that need a package (enforced in the database too). */
export const NEEDS_PACKAGE: Stage[] = ["won", "building", "live"];

export const VERTICALS = [
  { id: "renovation", label: "Renovation, pools, kitchens" },
  { id: "clinic", label: "Private clinic" },
  { id: "villa_rental", label: "Villa and holiday rentals" },
  { id: "legal", label: "Lawyers and gestores" },
  { id: "leisure", label: "Boats, padel, venues" },
  { id: "restaurant", label: "Restaurant" },
  { id: "other", label: "Other" },
] as const;
export type Vertical = (typeof VERTICALS)[number]["id"];
export const VERTICAL_IDS = VERTICALS.map((v) => v.id) as [Vertical, ...Vertical[]];
export const VERTICAL_LABEL = Object.fromEntries(VERTICALS.map((v) => [v.id, v.label])) as Record<Vertical, string>;

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: "whatsapp", label: "WhatsApp" },
  { id: "phone", label: "Phone" },
  { id: "email", label: "Email" },
  { id: "in_person", label: "In person" },
  { id: "other", label: "Other" },
];
export const CHANNEL_IDS = CHANNELS.map((c) => c.id) as [Channel, ...Channel[]];

export const DEPOSIT_LABEL: Record<DepositStatus, string> = { none: "None", requested: "Requested", paid: "Paid" };
export const MANDATE_LABEL: Record<MandateStatus, string> = {
  missing: "Missing",
  pending: "Pending",
  active: "Active",
  failed: "Failed",
  revoked: "Revoked",
};

const DAY = 86_400_000;

export function daysSince(iso: string, now = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY));
}

export function isOverdue(iso: string | null, now = Date.now()) {
  return iso != null && new Date(iso).getTime() < now;
}

/** ISO date (YYYY-MM-DD) `days` from now, in UTC. */
export function dateInDays(days: number, now = Date.now()) {
  return new Date(now + days * DAY).toISOString().slice(0, 10);
}

/**
 * Follow-up cadence on Contacted (spec 1 and 6.2): a WhatsApp with the demo link within
 * 2 hours of the visit, then 3 touches over 10 days, then stop and park the lead.
 * `touches` are those logged since the client entered Contacted.
 */
export function cadence(stageChangedAt: string, touches: number, now = Date.now()) {
  const days = daysSince(stageChangedAt, now);
  const shouldPark = touches >= 3 || days >= 10;
  // Spread the three touches over the 10 days: due on days 0, 3 and 7 after the visit.
  const dueDay = [0, 3, 7][Math.min(touches, 2)];
  const nextDue = new Date(new Date(stageChangedAt).getTime() + dueDay * DAY).toISOString();
  return { touches: Math.min(touches, 3), days, shouldPark, nextDue: shouldPark ? null : nextDue };
}

/** URL-safe slug from a business name: "Clínica Dr. O'Neill" -> "clinica-dr-oneill". */
export function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "client"
  );
}

/** wa.me link: digits only, international format. */
export function whatsappLink(number: string, text?: string) {
  const digits = number.replace(/[^\d]/g, "");
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
