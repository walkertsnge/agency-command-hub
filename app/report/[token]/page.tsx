import type { Metadata } from "next";
import { PaperFooter, PaperHeader } from "@/components/public/paper-footer";
import { PrintButton } from "@/components/report/print-button";
import { formatInt } from "@/lib/format";
import { publicReportSchema, reportLines, reportMonth, type PublicReport } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

// The token is in the URL: never index it and never send it on as a referrer.
export const metadata: Metadata = { title: { absolute: "Website report · Saga Web Studio" }, description: "Your monthly website report", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function getReport(token: string): Promise<PublicReport | null> {
  if (!/^[a-f0-9]{32,64}$/.test(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_get", { p_token: token });
  if (error) throw new Error("Could not load the report");
  return publicReportSchema.safeParse(data).data ?? null;
}

export default async function ReportPage({ params }: PageProps<"/report/[token]">) {
  const { token } = await params;
  const r = await getReport(token);
  return (
    <main id="content" className="paper report mx-auto w-full max-w-3xl px-5 py-12 sm:py-20">
      <PaperHeader />
      {r ? (
        <Report r={r} />
      ) : (
        <div className="panel p-6" role="status">
          <h1 className="text-[24px] text-ink">This report is not available.</h1>
          <p className="mt-2 text-ink-dim">The link is not valid. Send us a message and we will give you a new one.</p>
        </div>
      )}
      <PaperFooter preparedFor={r?.business_name} />
    </main>
  );
}

/** "+18 vs last month", only when there is a month to compare with. */
function change(now: number | undefined, then: number | undefined) {
  if (now == null || then == null) return null;
  const d = now - then;
  return d === 0 ? "Same as last month" : `${formatInt(Math.abs(d))} ${d > 0 ? "more" : "fewer"} than last month`;
}

function Report({ r }: { r: PublicReport }) {
  const { data } = r;
  const figures = [
    data.visits == null ? null : { k: "Visitors", v: formatInt(data.visits), note: change(data.visits, data.prev_visits) },
    r.form_enquiries == null ? null : { k: "Enquiries through the form", v: formatInt(r.form_enquiries), note: null },
    data.uptime_pct == null ? null : { k: "Time online", v: `${data.uptime_pct}%`, note: "Last 30 days" },
  ].filter((f) => f != null);
  const lists = [
    { title: "Most viewed pages", rows: data.top_pages.map((p) => ({ name: p.path === "/" ? "Home page" : p.path, n: p.views })) },
    { title: "Where visitors came from", rows: data.referrers.map((p) => ({ name: p.host || "Typed in or a direct link", n: p.views })) },
  ].filter((l) => l.rows.length);
  const work = reportLines(r.work_done);
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-3">Website report · {reportMonth(r.month)}</p>
          <h1 className="page-title text-balance">{r.business_name}</h1>
        </div>
        <PrintButton />
      </header>
      {figures.length ? (
        <dl className="panel grid gap-6 p-6 sm:grid-cols-3">
          {figures.map((f) => (
            <div key={f.k}>
              <dt className="label">{f.k}</dt>
              <dd className="tabular paper-total mt-3 text-[38px] leading-none text-ink">{f.v}</dd>
              {f.note ? <dd className="mt-2 text-[13px] text-ink-dim">{f.note}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {work.length ? (
        <section className="panel p-6">
          <h2 className="mb-4 text-[20px] text-ink">What we did this month</h2>
          <ul className="flex flex-col gap-2.5">
            {work.map((w, i) => (
              <li key={i} className="flex gap-3 text-ink">
                <span aria-hidden className="mt-[12px] w-4 shrink-0 border-t border-ink" />
                {w}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {r.suggestion ? (
        <section className="panel p-6">
          <h2 className="mb-3 text-[20px] text-ink">What we suggest next</h2>
          <p className="whitespace-pre-line text-ink">{r.suggestion}</p>
        </section>
      ) : null}
      {lists.length ? (
        <div className="grid gap-6 sm:grid-cols-2">
          {lists.map((l) => (
            <section key={l.title} className="panel p-6">
              <h2 className="mb-3 text-[16px] text-ink">{l.title}</h2>
              <ol className="flex flex-col divide-y divide-line text-[14px]">
                {l.rows.map((row) => (
                  <li key={row.name} className="flex justify-between gap-4 py-2">
                    <span className="min-w-0 truncate text-ink">{row.name}</span>
                    <span className="tabular text-ink-dim">{formatInt(row.n)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
