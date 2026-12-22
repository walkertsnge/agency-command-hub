import type { Metadata } from "next";
import { InviteForm, MyNameForm, RemoveButton, RoleSelect, WithdrawInviteButton } from "@/components/settings/team-forms";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const profile = await requireMember();
  const isOwner = can(profile.role, "manage_users");
  const supabase = await createClient();
  const [membersQ, invitesQ] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, role, created_at, removed_at").order("created_at"),
    isOwner ? supabase.from("allowed_emails").select("email, role, created_at").order("created_at") : Promise.resolve({ data: [] as { email: string; role: string; created_at: string }[] }),
  ]);
  const members = (membersQ.data ?? []).filter((m) => !m.removed_at);
  const memberEmails = new Set((membersQ.data ?? []).map((m) => m.email.toLowerCase()));
  const pending = (invitesQ.data ?? []).filter((i) => !memberEmails.has(i.email.toLowerCase()));
  const removed = (membersQ.data ?? []).filter((m) => m.removed_at);

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Team"
        description={isOwner ? "Who can sign in, and what they may do. Partners work with all clients; only owners manage the team, prices, integrations and the plan, and delete records." : "Who works in the hub. The owner manages the team."}
      />
      <div className="flex max-w-4xl flex-col gap-10">
        <section aria-labelledby="me" className="panel p-6">
          <h2 id="me" className="mb-4 text-[20px]">You</h2>
          <MyNameForm name={profile.full_name ?? ""} />
        </section>

        <section aria-labelledby="members">
          <h2 id="members" className="label mb-4">Members</h2>
          <Table caption="Team members">
            <THead>
              <Tr>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Since</Th>
                {isOwner ? <Th><span className="sr-only">Actions</span></Th> : null}
              </Tr>
            </THead>
            <TBody>
              {members.length === 0 ? <TEmpty colSpan={isOwner ? 4 : 3} /> : null}
              {members.map((m) => {
                const name = m.full_name ?? m.email;
                const self = m.id === profile.id;
                return (
                  <Tr key={m.id}>
                    <Td>
                      <span className="text-ink">{name}{self ? " (you)" : ""}</span>
                      {m.full_name ? <span className="block text-[12px] text-ink-dim">{m.email}</span> : null}
                    </Td>
                    <Td>{isOwner ? <RoleSelect userId={m.id} role={m.role} name={name} /> : <span className="capitalize">{m.role}</span>}</Td>
                    <Td className="tabular text-ink-dim">{formatDate(m.created_at)}</Td>
                    {isOwner ? <Td className="text-right">{self ? null : <RemoveButton userId={m.id} name={name} />}</Td> : null}
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </section>

        {isOwner ? (
          <section aria-labelledby="invite" className="panel p-6">
            <h2 id="invite" className="mb-2 text-[20px]">Invite someone</h2>
            <p className="mb-4 max-w-prose text-[14px] text-ink-dim">
              They sign in at the hub’s sign-in page with this address and get a one-time link by email. Nobody else can create an account.
            </p>
            <InviteForm />
            {pending.length ? (
              <ul className="mt-6 divide-y divide-line border-t border-line" aria-label="Invites not used yet">
                {pending.map((i) => (
                  <li key={i.email} className="flex items-center justify-between gap-4 py-2 text-[14px]">
                    <span>
                      <span className="text-ink">{i.email}</span>
                      <span className="ml-2 text-ink-dim">invited as {i.role}, not signed in yet</span>
                    </span>
                    <WithdrawInviteButton email={i.email} />
                  </li>
                ))}
              </ul>
            ) : null}
            {removed.length ? (
              <p className="mt-4 text-[14px] text-ink-dim">
                Removed: {removed.map((r) => r.full_name ?? r.email).join(", ")}. Invite the same address to give them access again; their history is kept.
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </>
  );
}
