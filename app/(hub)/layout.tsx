import { BrowserErrors } from "@/components/errors/browser-errors";
import { AppShell } from "@/components/shell/app-shell";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function HubLayout({ children }: LayoutProps<"/">) {
  const profile = await requireMember();
  const supabase = await createClient();

  // Open alerts: unresolved and not currently snoozed. null (shown as "–") if the query fails.
  const { count, error } = await supabase
    .from("alerts")
    .select("id", { count: "exact", head: true })
    .is("resolved_at", null)
    .or(`snoozed_until.is.null,snoozed_until.lt.${new Date().toISOString()}`);

  return (
    <AppShell user={{ name: profile.full_name ?? profile.email, role: profile.role }} openAlerts={error ? null : (count ?? 0)}>
      <BrowserErrors />
      {children}
    </AppShell>
  );
}
