import type { Metadata } from "next";
import { NotificationsForm } from "@/components/goals/settings-forms";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const profile = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("digest_enabled, digest_time, report_day").maybeSingle();
  if (error || !data) throw new Error("Could not load the settings");
  const owner = can(profile.role, "manage_plan");
  return (
    <>
      <PageHeader eyebrow="Settings" title="Notifications" description={`The digest arrives at ${data.digest_time.slice(0, 5)} Madrid time with the day's alerts and next steps.`} />
      <div className="panel max-w-2xl p-6">
        <NotificationsForm mine={profile.digest_enabled} team={owner ? data.digest_enabled : null} reportDay={owner ? data.report_day : null} />
      </div>
    </>
  );
}
