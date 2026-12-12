import Link from "next/link";
import { requireMember } from "@/lib/auth/session";

// M0 shell. The full rail, command palette and boot sequence arrive in M1.
const NAV = [
  { href: "/", label: "Command Center" },
  { href: "/settings", label: "Settings" },
] as const;

export default async function HubLayout({ children }: LayoutProps<"/">) {
  const profile = await requireMember();

  return (
    <div className="flex min-h-dvh">
      <nav aria-label="Main" className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
        <p className="tabular border-b border-line px-4 py-4 text-[12px] tracking-wide text-ink-faint">COMMAND HUB</p>
        <ul className="flex flex-1 flex-col py-2">
          {NAV.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="block px-4 py-2 text-ink-dim hover:bg-surface-2 hover:text-ink">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-4 py-3 text-[12px]">
          <p className="truncate text-ink">{profile.full_name ?? profile.email}</p>
          <p className="tabular text-ink-faint" data-testid="role">{profile.role}</p>
          <form action="/auth/signout" method="post" className="mt-2">
            <button type="submit" className="text-ink-dim hover:text-signal">Sign out</button>
          </form>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
