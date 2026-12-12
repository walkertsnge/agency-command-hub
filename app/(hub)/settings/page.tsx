import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await requireMember();
  const isOwner = profile.role === "owner";

  return (
    <>
      <h1 className="text-3xl">Settings</h1>
      <ul className="mt-8 max-w-xl border-t border-line">
        <li className="border-b border-line py-3 text-ink-dim">Plan start date and targets: coming in M5</li>
        {isOwner ? (
          <li className="border-b border-line py-3">
            <Link href="/settings/integrations" className="text-signal hover:underline">Integrations</Link>
          </li>
        ) : null}
      </ul>
    </>
  );
}
