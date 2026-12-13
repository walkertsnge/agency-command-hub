import { notFound } from "next/navigation";
import { BrandAssets, type AssetView } from "@/components/clients/brand-assets";
import { getAssets, getClient, getIntake } from "@/lib/clients/queries";

export default async function BrandTab({ params }: PageProps<"/clients/[slug]/brand">) {
  const client = await getClient((await params).slug);
  if (!client) notFound();
  const [assets, intake] = await Promise.all([getAssets(client.id), getIntake(client.id)]);
  const note = (intake?.data as Record<string, unknown> | null)?.brand_colours;
  return <BrandAssets clientId={client.id} assets={assets as AssetView[]} brandColoursNote={typeof note === "string" ? note : null} />;
}
