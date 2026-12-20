import { z } from "zod";

// The monthly report (spec 6.7). `data` is filled by the database (uptime) and the monthly-reports function
// (traffic); the words are written by hand. A figure that is missing is left out, never guessed.

const count = z.number().int().min(0);
const reportDataSchema = z.object({
  uptime_pct: z.number().min(0).max(100).optional().catch(undefined),
  visits: count.optional().catch(undefined),
  prev_visits: count.optional().catch(undefined),
  top_pages: z.array(z.object({ path: z.string(), views: count })).catch([]).default([]),
  referrers: z.array(z.object({ host: z.string(), views: count })).catch([]).default([]),
});
export type ReportData = z.infer<typeof reportDataSchema>;
export const readReportData = (v: unknown): ReportData => reportDataSchema.safeParse(v).data ?? { top_pages: [], referrers: [] };

/** What /report/[token] receives from report_get(). */
export const publicReportSchema = z.object({
  business_name: z.string(),
  month: z.string(),
  data: z.unknown().transform(readReportData),
  work_done: z.string().nullable(),
  suggestion: z.string().nullable(),
  form_enquiries: z.number().nullable(),
});
export type PublicReport = z.infer<typeof publicReportSchema>;

/** "November 2026" from the month's first day. */
export const reportMonth = (month: string) => new Date(`${month}T12:00:00Z`).toLocaleDateString("en-IE", { month: "long", year: "numeric", timeZone: "UTC" });

/** Written as a list ("- did this"), read back as lines. */
export const reportLines = (text: string | null) =>
  (text ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);

/** The 48-hour promise on an edit request, in words. Warns from 36 hours in, like the alert. */
export function slaView(dueAt: string, now: number): { tone: "ok" | "warn" | "danger"; label: string } {
  const hours = (Date.parse(dueAt) - now) / 3_600_000;
  if (hours < 0) {
    const late = Math.floor(-hours);
    return { tone: "danger", label: late < 1 ? "Just past 48 h" : late < 48 ? `${late} h past 48 h` : `${Math.floor(late / 24)} days past 48 h` };
  }
  const left = hours < 1 ? "Under 1 h left" : `${Math.floor(hours)} h left`;
  return { tone: hours <= 12 ? "warn" : "ok", label: left };
}
