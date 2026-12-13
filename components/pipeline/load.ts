import "server-only";
import { listMembers, listPackages, listPipeline } from "@/lib/clients/queries";

export async function loadPipeline() {
  const [cards, packages, members] = await Promise.all([listPipeline(), listPackages(), listMembers()]);
  const towns = [...new Set(cards.map((c) => c.town?.trim()).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b));
  return { cards, packages, members, towns };
}
