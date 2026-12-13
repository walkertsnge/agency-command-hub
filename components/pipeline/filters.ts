import type { PipelineCard } from "@/lib/clients/queries";

export type Filters = { stage?: string; vertical?: string; town?: string; track?: string; holder?: string };
export const FILTER_KEYS = ["stage", "vertical", "town", "track", "holder"] as const;

export function readFilters(params: URLSearchParams | Record<string, string | string[] | undefined>): Filters {
  const get = (k: string) => {
    const v = params instanceof URLSearchParams ? params.get(k) : params[k];
    return typeof v === "string" && v ? v : undefined;
  };
  return Object.fromEntries(FILTER_KEYS.map((k) => [k, get(k)]).filter(([, v]) => v)) as Filters;
}

export function applyFilters(cards: PipelineCard[], f: Filters) {
  return cards.filter(
    (c) =>
      (!f.stage || c.stage === f.stage) &&
      (!f.vertical || c.vertical === f.vertical) &&
      (!f.town || (c.town ?? "").toLowerCase() === f.town.toLowerCase()) &&
      (!f.track || c.track === f.track) &&
      (!f.holder || c.holder?.id === f.holder),
  );
}
