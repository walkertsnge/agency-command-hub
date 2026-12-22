import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await requireMember();
  const isOwner = profile.role === "owner";

  const rows = [
    { label: "Team", detail: isOwner ? "Invite, roles, your name" : "Members, your name", href: "/settings/team" },
    ...(isOwner ? [{ label: "Packages and prices", detail: "Build and monthly prices, minimum terms", href: "/settings/packages" }] : []),
    ...(isOwner ? [{ label: "Plan and targets", detail: "Weekly targets, daily goals, plan start date", href: "/settings/plan" }] : []),
    { label: "Notifications", detail: isOwner ? "Morning digest, report day" : "Morning digest", href: "/settings/notifications" },
    ...(isOwner ? [{ label: "Integrations", detail: "Stripe, Cloudflare, UptimeRobot, GitHub", href: "/settings/integrations" }] : []),
    { label: "Health", detail: "Jobs, errors, usage against the free plans", href: "/settings/health" },
    { label: "Design system", detail: "Every component in every state", href: "/styleguide" },
  ];

  return (
    <>
      <PageHeader title="Settings" />
      <ul className="max-w-2xl rounded-xl border border-line bg-glass-solid">
        {rows.map((r) => (
          <li key={r.label} className="border-b border-line last:border-b-0">
            <Link href={r.href} className="panel-interactive relative flex items-center justify-between px-4 py-2 hover:bg-glass-2">
              <span className="text-ink">{r.label}</span>
              <span className="text-[14px] text-ink-dim">{r.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
