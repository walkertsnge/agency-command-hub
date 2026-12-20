import type { Db } from "./job.ts";

/** The morning email (spec 6.12): rank, today's alerts and the next steps. Plain enough to read on a phone. */

type Rank = { name: string; level: number | null; mrr_cents?: number } | null;
export type DigestContent = {
  date: string;
  mrr_cents: number | null;
  rank: Rank;
  next_rank: Rank;
  alerts: { severity: "info" | "warn" | "critical"; message: string; link: string | null }[];
  next_steps: { client: string; action: string; due: string | null; holder: string | null; link: string }[];
};
type Person = { id: string; email: string; name: string | null };
export type EmailConfig = { apiKey: string; from: string; hubUrl: string | null; fetch?: typeof fetch };

const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-IE", { maximumFractionDigits: cents % 100 ? 2 : 0, minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
const rankName = (r: Rank) => (r ? (r.level ? `${r.name} ${r.level}` : r.name) : "Unranked");
const day = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IE", { ...options, timeZone: "UTC" });
/** Names and requests come from clients and forms, so they are always escaped. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WORD = { critical: "■ Act now", warn: "▲ Watch", info: "Note" };

export function digestEmail(c: DigestContent, name: string | null, hubUrl: string | null) {
  const base = hubUrl?.replace(/\/+$/, "") ?? null;
  const href = (link: string | null) => (!link ? null : /^https:\/\//.test(link) ? link : base && link.startsWith("/") ? base + link : null);
  const alerts = c.alerts.map((a) => ({ text: `${WORD[a.severity]}: ${a.message}`, href: href(a.link) }));
  const steps = c.next_steps.map((s) => {
    const when = !s.due ? "" : s.due < c.date ? " (overdue)" : s.due === c.date ? " (today)" : ` (${day(s.due, { day: "numeric", month: "short" })})`;
    return { text: `${s.client}: ${s.action}${when}${s.holder ? `, ${s.holder}` : ""}`, href: href(s.link) };
  });
  const rank =
    c.mrr_cents == null
      ? "No monthly clients yet. The first one earns your first badge."
      : `${rankName(c.rank)}, ${eur(c.mrr_cents)} a month.${c.next_rank?.mrr_cents ? ` ${eur(c.next_rank.mrr_cents - c.mrr_cents)} to ${rankName(c.next_rank)}.` : ""}`;

  const urgent = c.alerts.filter((a) => a.severity === "critical").length;
  const subject = `${day(c.date, { weekday: "long", day: "numeric", month: "long" })}: ${urgent ? `${urgent} to act on now` : c.alerts.length ? `${c.alerts.length} alert${c.alerts.length === 1 ? "" : "s"}` : "all clear"}`;
  const greeting = `Good morning${name ? `, ${name.split(" ")[0]}` : ""}`;
  const sections = [
    { title: "Alerts", rows: alerts, empty: "All clear." },
    { title: "Next steps", rows: steps, empty: "Nothing planned. Go walk doors." },
  ];
  const text = [greeting, "", rank, ...sections.flatMap((s) => ["", s.title, ...(s.rows.length ? s.rows.map((r) => `- ${r.text}${r.href ? `\n  ${r.href}` : ""}`) : [s.empty])]), ...(base ? ["", base] : [])].join("\n");
  const list = (rows: { text: string; href: string | null }[]) =>
    `<ul style="margin:0;padding-left:18px">${rows.map((r) => `<li style="margin:0 0 8px">${r.href ? `<a href="${esc(r.href)}" style="color:#8a5200">${esc(r.text)}</a>` : esc(r.text)}</li>`).join("")}</ul>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#fff;color:#17140f;font:16px/1.5 system-ui,sans-serif"><div style="max-width:560px;margin:0 auto"><h1 style="font-size:22px;margin:0 0 8px">${esc(greeting)}</h1><p style="margin:0 0 24px">${esc(rank)}</p>${sections
    .map((s) => `<h2 style="font-size:17px;margin:24px 0 8px">${s.title}</h2>${s.rows.length ? list(s.rows) : `<p style="margin:0">${s.empty}</p>`}`)
    .join("")}${base ? `<p style="margin:28px 0 0"><a href="${esc(base)}" style="color:#8a5200">Open the Command Hub</a></p>` : ""}</div></body></html>`;
  return { subject, text, html };
}

/** Resend, POST /emails. A 409 means this person's email for today was already accepted. */
async function send(cfg: EmailConfig, to: string, key: string, mail: ReturnType<typeof digestEmail>) {
  for (let attempt = 1; ; attempt++) {
    const res = await (cfg.fetch ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from: cfg.from, to: [to], ...mail }),
    });
    if (res.ok || res.status === 409) return;
    if (attempt === 2 || (res.status !== 429 && res.status < 500)) throw new Error(`email service: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/** Nobody is marked as done until there is an email service, and whoever's email fails is handed back. */
export async function runDigest(db: Db, email: EmailConfig | null) {
  if (!email) return { sent: 0, skipped: "No email service is connected" };
  const people = (await db.rpc("digest_claim", {})) as Person[];
  if (!people.length) return { sent: 0 };
  let sent = 0;
  const errors: string[] = [];
  try {
    const content = (await db.rpc("digest_content", {})) as DigestContent;
    while (people.length) {
      const p = people[0];
      try {
        await send(email, p.email, `digest-${content.date}-${p.id}`, digestEmail(content, p.name, email.hubUrl));
        sent++;
      } catch (e) {
        errors.push((e as Error).message);
        await db.rpc("digest_release", { p_user: p.id }).catch(() => {});
      }
      people.shift();
    }
  } catch (e) {
    for (const p of people) await db.rpc("digest_release", { p_user: p.id }).catch(() => {});
    throw e;
  }
  // A failed job shows as failed in job_runs, not as a quiet success.
  if (errors.length) throw new Error(`${errors.length} of ${sent + errors.length} emails failed: ${errors[0]}`);
  return { sent };
}
