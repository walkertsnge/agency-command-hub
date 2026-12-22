import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactsPanel, DetailsPanel, FollowUpPanel } from "@/components/clients/overview-panels";
import { Timeline } from "@/components/clients/timeline";
import { getClient, getContacts, getTimeline, listMembers } from "@/lib/clients/queries";

export async function generateMetadata({ params }: PageProps<"/clients/[slug]">): Promise<Metadata> {
  const client = await getClient((await params).slug);
  return { title: client?.business_name ?? "Client" };
}

export default async function ClientOverview({ params }: PageProps<"/clients/[slug]">) {
  const client = await getClient((await params).slug);
  if (!client) notFound();
  const [contacts, timeline, members] = await Promise.all([getContacts(client.id), getTimeline(client.id), listMembers()]);
  const touchesInStage = timeline.filter((t) => t.kind === "touch" && t.at >= client.stage_changed_at).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-6">
        <ContactsPanel clientId={client.id} contacts={contacts} />
        <DetailsPanel client={client} members={members} />
      </div>
      <div className="flex flex-col gap-6">
        <FollowUpPanel client={client} touchesInStage={touchesInStage} />
        <section aria-labelledby="timeline-h" className="panel p-6">
          <h2 id="timeline-h" className="mb-4 text-[20px]">
            Timeline
          </h2>
          <Timeline items={timeline} names={new Map(members.map((m) => [m.id, m.name]))} />
        </section>
      </div>
    </div>
  );
}
