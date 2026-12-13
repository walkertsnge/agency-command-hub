import { notFound } from "next/navigation";
import { Documents, type DocumentView } from "@/components/clients/documents";
import { getClient, getDocuments, listMembers } from "@/lib/clients/queries";

export default async function DocumentsTab({ params }: PageProps<"/clients/[slug]/documents">) {
  const client = await getClient((await params).slug);
  if (!client) notFound();
  const [documents, members] = await Promise.all([getDocuments(client.id), listMembers()]);
  return <Documents clientId={client.id} documents={documents as DocumentView[]} names={Object.fromEntries(members.map((m) => [m.id, m.name]))} />;
}
