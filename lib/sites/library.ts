import type { Status } from "@/components/ui/status-pill";
import { VERTICAL_LABEL, type Vertical } from "@/lib/pipeline";

/** Where a build is. Archived builds are kept for reference and are no longer monitored. */
export const PHASES = [
  { id: "design", label: "Design", tone: "info", hint: "Mock-ups and concepts, nothing deployed yet" },
  { id: "building", label: "In progress", tone: "warn", hint: "Being built for a client" },
  { id: "demo", label: "Demo", tone: "neutral", hint: "A demo site for a prospect" },
  { id: "live", label: "Live", tone: "ok", hint: "Online for a client" },
  { id: "archived", label: "Archived", tone: "neutral", hint: "Kept for reference, not monitored" },
] as const satisfies readonly { id: string; label: string; tone: Status; hint: string }[];
export type Phase = (typeof PHASES)[number]["id"];
export const PHASE_IDS = PHASES.map((p) => p.id) as [Phase, ...Phase[]];
export const phaseOf = (id: string) => PHASES.find((p) => p.id === id) ?? PHASES[1];

export const TEMPLATE_SOURCES = [
  { id: "framer", label: "Framer" },
  { id: "figma", label: "Figma" },
  { id: "webflow", label: "Webflow" },
  { id: "other", label: "Other" },
] as const;
export type TemplateSource = (typeof TEMPLATE_SOURCES)[number]["id"];

/**
 * Style tags, each with the words a client might use for it in the intake (English and Spanish).
 * Matching is on whole words, without accents.
 */
export const STYLES = [
  { id: "bold", label: "Bold", words: ["bold", "strong", "loud", "vibrant", "striking", "atrevido", "llamativo", "potente"] },
  { id: "premium", label: "Premium", words: ["premium", "luxury", "luxurious", "elegant", "upscale", "high-end", "exclusive", "lujo", "elegante", "exclusivo"] },
  { id: "minimal", label: "Minimal", words: ["minimal", "minimalist", "clean", "simple", "minimalista", "limpio", "sencillo"] },
  { id: "playful", label: "Playful", words: ["playful", "fun", "colourful", "colorful", "cheerful", "divertido", "alegre", "colorido"] },
  { id: "rustic", label: "Rustic", words: ["rustic", "traditional", "natural", "handmade", "rustico", "tradicional", "artesanal"] },
  { id: "street", label: "Street", words: ["street", "urban", "graffiti", "urbano", "callejero"] },
  { id: "modern", label: "Modern", words: ["modern", "contemporary", "sleek", "moderno", "contemporaneo"] },
  { id: "warm", label: "Warm", words: ["warm", "cosy", "cozy", "friendly", "welcoming", "family", "calido", "acogedor", "familiar"] },
  { id: "dark", label: "Dark", words: ["dark", "moody", "black", "night", "oscuro", "negro"] },
  { id: "fresh", label: "Fresh", words: ["fresh", "light", "airy", "bright", "mediterranean", "fresco", "luminoso", "mediterraneo"] },
] as const;
export type Style = (typeof STYLES)[number]["id"];
export const STYLE_IDS = STYLES.map((s) => s.id) as [Style, ...Style[]];
export const styleLabel = (id: string) => STYLES.find((s) => s.id === id)?.label ?? id;

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const hasWord = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${plain(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);

/** "Home, Gallery,  booking" → ["Home", "Gallery", "booking"]: trimmed, no blanks or repeats, at most 20. */
export function splitList(value: string | null | undefined, max = 20) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of (value ?? "").split(/[,\n]/)) {
    const v = part.trim().slice(0, 40);
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out.slice(0, max);
}

export type TemplateForMatch = { id: string; name: string; verticals: string[]; styles: string[]; pages: string[] };
export type MatchContext = { vertical: string | null; intake: Record<string, unknown> };
export type Match = { score: number; reasons: string[] };

/**
 * How well a template suits a client, from their business type and intake answers. A guide for the
 * person choosing: the reasons are shown next to each suggestion, and the choice is always theirs.
 */
export function matchTemplate(t: TemplateForMatch, ctx: MatchContext): Match {
  const answer = (key: string) => (typeof ctx.intake[key] === "string" ? (ctx.intake[key] as string) : "");
  const look = plain([answer("visual_identity"), answer("brand_colours"), answer("what_we_do"), answer("mission")].join(" "));
  const pagesWanted = plain([answer("pages_needed"), answer("site_goal")].join(" "));
  let score = 0;
  const reasons: string[] = [];

  if (ctx.vertical && t.verticals.includes(ctx.vertical)) {
    score += 5;
    reasons.push(`Made for ${(VERTICAL_LABEL[ctx.vertical as Vertical] ?? ctx.vertical).toLowerCase()}`);
  } else if (t.verticals.length === 0) {
    score += 1;
  }

  for (const id of t.styles) {
    const style = STYLES.find((s) => s.id === id);
    const word = style?.words.find((w) => hasWord(look, w));
    if (style && word) {
      score += 2;
      reasons.push(`${style.label} look (“${word}” in the intake)`);
    }
  }

  const pages = t.pages.filter((p) => p.trim() && hasWord(pagesWanted, p.trim()));
  if (pages.length) {
    score += pages.length;
    reasons.push(`Has ${pages.length === 1 ? "a page" : "pages"} they asked for: ${pages.join(", ")}`);
  }
  return { score, reasons };
}

/** Best match first; equal scores by name. */
export function rankTemplates<T extends TemplateForMatch>(templates: T[], ctx: MatchContext) {
  return templates
    .map((t) => ({ template: t, ...matchTemplate(t, ctx) }))
    .sort((a, b) => b.score - a.score || a.template.name.localeCompare(b.template.name));
}
