import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await requireMember();
  const isOwner = profile.role === "owner";

  const rows = [
    { label: "Plan start date and targets", detail: "Arrives in M5", href: null },
    ...(isOwner ? [{ label: "Integrations", detail: "Stripe, Cloudflare, UptimeRobot, GitHub", href: "/settings/integrations" }] : []),
    { label: "Design system", detail: "Every component in every state", href: "/styleguide" },
  ];

  return (
    <>
      <PageHeader title="Settings" />
      <ul className="max-w-2xl border border-line bg-glass-solid">
        {rows.map((r) => (
          <li key={r.label} className="border-b border-line last:border-b-0">
            {r.href ? (
              <Link href={r.href} className="panel-interactive relative flex items-center justify-between px-4 py-3 hover:bg-glass-2">
                <span className="text-ink">{r.label}</span>
                <span className="text-[13px] text-ink-dim">{r.detail}</span>
              </Link>
            ) : (
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-ink-dim">{r.label}</span>
                <span className="text-[13px] text-ink-dim">{r.detail}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
