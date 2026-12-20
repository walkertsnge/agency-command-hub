import { z } from "zod";

// What a proposal is made of. The database recomputes the totals from the line items (and locks
// the terms once sent), so these rules are for the form and for reading rows back safely.

export const PROPOSAL_DAYS = 14;

export const lineItemSchema = z.object({
  label: z.string().trim().min(1, "Every line needs a description").max(120),
  type: z.enum(["build", "monthly"]),
  cents: z.number().int().min(-10_000_000).max(10_000_000),
});
export type LineItem = z.infer<typeof lineItemSchema>;

export const proposalSchema = z
  .object({
    clientId: z.uuid(),
    packageId: z.uuid("Choose a package"),
    items: z.array(lineItemSchema).min(1, "Add at least one line").max(20),
    scope: z.array(z.string().trim().min(1).max(200)).min(1, "Say what is included").max(20),
    minTermMonths: z.number().int().min(0).max(60),
    retainerStartsOn: z.iso.date().nullable(),
  })
  .superRefine((v, ctx) => {
    const t = totals(v.items);
    if (t.buildCents < 0 || t.monthlyCents < 0) ctx.addIssue({ code: "custom", message: "Discounts cannot be larger than the price", path: ["items"] });
    if (t.buildCents === 0 && t.monthlyCents === 0) ctx.addIssue({ code: "custom", message: "Add a price", path: ["items"] });
  });
export type ProposalInput = z.input<typeof proposalSchema>;

export function totals(items: LineItem[]) {
  const sum = (type: LineItem["type"]) => items.filter((i) => i.type === type).reduce((n, i) => n + i.cents, 0);
  return { buildCents: sum("build"), monthlyCents: sum("monthly") };
}

/** jsonb columns back to typed lists; anything malformed is dropped, never shown. */
export const readItems = (v: unknown): LineItem[] => (Array.isArray(v) ? v.flatMap((i) => lineItemSchema.safeParse(i).data ?? []) : []);
export const readScope = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);

const RETAINER = ["Hosting, SSL and uptime monitoring", "Content edits within 48 hours", "One-page report every month"];

/** Starting point for "What is included", by package key. Edited per client before sending. */
export const PACKAGE_SCOPE: Record<string, string[]> = {
  launch: ["Website designed and built for your business", "Enquiry form or WhatsApp button", ...RETAINER],
  core: ["5–7 pages", "Bilingual, English and Spanish", "Enquiry or booking form", "Google Business Profile set up", ...RETAINER],
  growth: ["Multi-language website", "Reservations or e-commerce", "Monthly ad creative", "Paid traffic managed", ...RETAINER],
  page_care: ["One-page website designed and built for your business", "Enquiry form or WhatsApp button", "Hosting, SSL and uptime monitoring"],
  page_only: ["One-page website designed and built for your business", "Enquiry form or WhatsApp button"],
  no_upfront: ["Website designed and built for your business", "Enquiry form or WhatsApp button", ...RETAINER],
};

export type PackageLike = { id: string; key: string; name: string; build_cents: number; monthly_cents: number; min_term_months: number };

export function packageDraft(p: PackageLike) {
  return {
    items: [
      { label: `${p.name} website`, type: "build" as const, cents: p.build_cents },
      ...(p.monthly_cents ? [{ label: `${p.name} retainer`, type: "monthly" as const, cents: p.monthly_cents }] : []),
    ],
    scope: PACKAGE_SCOPE[p.key] ?? PACKAGE_SCOPE.launch,
    minTermMonths: p.min_term_months,
  };
}

/** What /proposal/[token] receives from proposal_get(). */
export const publicProposalSchema = z.object({
  business_name: z.string(),
  package_name: z.string().nullable(),
  scope: z.unknown().transform(readScope),
  line_items: z.unknown().transform(readItems),
  build_cents: z.number(),
  monthly_cents: z.number(),
  min_term_months: z.number(),
  retainer_starts_on: z.string().nullable(),
  status: z.enum(["sent", "viewed", "accepted"]),
  expires_at: z.string(),
  accepted_at: z.string().nullable(),
  accepted_name: z.string().nullable(),
  deposit_paid: z.boolean(),
  retainer_ready: z.boolean(),
});
export type PublicProposal = z.infer<typeof publicProposalSchema>;
