import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Hero } from "@/components/command-center/hero";
import { RevealPanel } from "@/components/command-center/panels";
import { Providers } from "@/components/shell/providers";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { StatFigure } from "@/components/ui/stat-figure";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { TabNav, Tabs } from "@/components/ui/tabs";
import { DrawerDemo, PaletteDemo, ReplayBoot, ToastDemo } from "../demos";

export const metadata: Metadata = { title: "Styleguide" };

// Example copy only: this page shows components, it is not the dashboard and holds no business data.
const SECTIONS = [
  ["tokens", "Tokens"],
  ["type", "Typography"],
  ["buttons", "Buttons"],
  ["fields", "Inputs and selects"],
  ["status", "Status pills"],
  ["figures", "Stat figures"],
  ["table", "Table"],
  ["tabs", "Tabs"],
  ["overlays", "Drawer, toast, palette"],
  ["empty", "Empty state"],
  ["motion", "Motion"],
  ["scene", "3D hero"],
] as const;

// Example points for the 3D hero demo: generic labels, not clients.
const EXAMPLE_ORBIT = (["lead", "lead", "demo_built", "contacted", "contacted", "sitdown_booked", "proposal_sent", "proposal_sent", "won", "building", "live", "parked"] as const).map((stage, i) => ({
  slug: `example-${i + 1}`,
  name: `Example client ${i + 1}`,
  stage,
  nextAction: "Example next action",
  nextDue: null,
}));

const TOKENS = [
  ["--bg", "#07080A", "Deep rock: canvas"],
  ["--surface", "#0D0F12", "Panels"],
  ["--surface-2", "#13161A", "Raised, hover"],
  ["--line", "#1F242B", "Hairlines"],
  ["--line-hi", "#2E353E", "Hairline on hover"],
  ["--ink", "#E7EAEE", "Primary text"],
  ["--ink-dim", "#8A929D", "Secondary text"],
  ["--ink-faint", "#555D68", "Decoration and disabled only"],
  ["--signal", "#4CE0F5", "The accent: interactive and focus"],
  ["--ok", "#3DDC97", "Status: ok"],
  ["--warn", "#F2B43C", "Status: warning"],
  ["--danger", "#FF5A4E", "Status: critical"],
] as const;

function Section({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6 border-t border-line py-10">
      <h2 id={`${id}-h`} className="text-xl">
        {title}
      </h2>
      {note ? <p className="mt-1 max-w-prose text-[14px] text-ink-dim">{note}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="tabular text-[11px] text-ink-dim">{label}</span>
      {children}
    </div>
  );
}

// Forced visual states, so hover and focus can be reviewed without a mouse.
const forcedFocus = "outline outline-1 outline-offset-2 outline-signal";

export default async function StyleguidePage({ params }: PageProps<"/styleguide/[[...tab]]">) {
  const { tab } = await params;
  const activeTab = tab?.[0] ?? "overview";

  return (
    <Providers>
      <div className="mx-auto flex max-w-[1440px] gap-10 px-4 py-8 sm:px-8">
        <nav aria-label="Styleguide sections" className="sticky top-8 hidden h-fit w-48 shrink-0 lg:block">
          <ul className="border-l border-line">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block py-1 pl-3 text-[13px] text-ink-dim hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main id="content" className="min-w-0 flex-1">
          <PageHeader eyebrow="M1 · Design system" title="The cave" description="Every base component in every state. Hard edges, hairlines, one accent, monumental numbers." />

          <Section id="tokens" title="Tokens" note="Status colours appear only on status. --ink-faint fails text contrast, so it is reserved for decoration and disabled controls.">
            <ul className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 xl:grid-cols-4">
              {TOKENS.map(([name, hex, use]) => (
                <li key={name} className="bg-surface p-3">
                  <span aria-hidden className="mb-3 block h-12 border border-line-hi" style={{ background: hex }} />
                  <p className="tabular text-[13px] text-ink">{name}</p>
                  <p className="tabular text-[12px] text-ink-dim">{hex}</p>
                  <p className="text-[12px] text-ink-dim">{use}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="type" title="Typography" note="Space Grotesk for headings, Inter for body and UI, JetBrains Mono for numbers, IDs and timestamps.">
            <div className="flex flex-col gap-4">
              <p className="tabular text-hero leading-none font-semibold">€1,340</p>
              <p className="text-[32px] font-medium" style={{ fontFamily: "var(--font-space-grotesk)" }}>
                Heading: Space Grotesk 500
              </p>
              <p className="text-[15px]">Body 15px: Inter 400. Sold in English, face to face, to expat-owned businesses.</p>
              <p className="label">Label 12px, sentence case</p>
              <p className="tabular text-[13px] text-ink-dim">2026-12-12 10:30 · INV-2026-014 · 0x4ce0f5</p>
            </div>
          </Section>

          <Section id="buttons" title="Buttons" note="2px radius. The large size is thumb-sized for use on a phone.">
            <div className="flex flex-col gap-8">
              {(["primary", "secondary", "ghost", "danger"] as const).map((v) => (
                <div key={v} className="flex flex-wrap items-end gap-6">
                  <State label={`${v} · default`}>
                    <Button variant={v}>Approve</Button>
                  </State>
                  <State label="hover">
                    <Button
                      variant={v}
                      className={
                        v === "primary" ? "bg-signal/20" : v === "secondary" ? "border-ink-dim bg-surface-2" : v === "ghost" ? "bg-surface-2 text-ink" : "bg-danger/20"
                      }
                    >
                      Approve
                    </Button>
                  </State>
                  <State label="focus">
                    <Button variant={v} className={forcedFocus}>
                      Approve
                    </Button>
                  </State>
                  <State label="loading">
                    <Button variant={v} loading>
                      Saving
                    </Button>
                  </State>
                  <State label="disabled">
                    <Button variant={v} disabled>
                      Approve
                    </Button>
                  </State>
                </div>
              ))}
              <div className="flex flex-wrap items-end gap-6">
                <State label="size sm">
                  <Button size="sm">Small</Button>
                </State>
                <State label="size md">
                  <Button size="md">Medium</Button>
                </State>
                <State label="size lg">
                  <Button size="lg" variant="primary">
                    +1 door
                  </Button>
                </State>
              </div>
            </div>
          </Section>

          <Section id="fields" title="Inputs and selects" note="Labels are always visible. Errors are announced through aria-describedby.">
            <div className="grid max-w-4xl gap-6 sm:grid-cols-2">
              <Input label="Default" placeholder="Business name" />
              <Input label="With hint" hint="As it appears on their sign." placeholder="Business name" />
              <Input label="Focused" defaultValue="Costa Pools" className="[&_input]:border-signal" />
              <Input label="Invalid" defaultValue="not-an-email" error="Enter a valid email address." />
              <Input label="Disabled" defaultValue="Locked after sign-off" disabled />
              <Textarea label="Textarea" hint="What they refuse to do, in their words." />
              <Select label="Select" defaultValue="core" options={[{ value: "launch", label: "Launch · €790 + €99/mo" }, { value: "core", label: "Core · €1,490 + €149/mo" }]} />
              <Select label="Select, placeholder" defaultValue="" placeholder="Choose a track" options={[{ value: "A", label: "Track A · walk-ins" }, { value: "B", label: "Track B · sniper" }]} />
              <Select label="Select, invalid" defaultValue="" placeholder="Choose a package" error="Pick a package before moving to Won." options={[{ value: "core", label: "Core" }]} />
              <Select label="Select, disabled" defaultValue="core" disabled options={[{ value: "core", label: "Core" }]} />
            </div>
          </Section>

          <Section id="status" title="Status pills" note="Colour never carries meaning alone: every pill has a label.">
            <div className="flex flex-wrap gap-3">
              <StatusPill status="ok">Up · 99.98%</StatusPill>
              <StatusPill status="warn">SSL expires in 14 days</StatusPill>
              <StatusPill status="danger">Down</StatusPill>
              <StatusPill status="danger" pulse>
                Edit overdue
              </StatusPill>
              <StatusPill status="info">Deploying</StatusPill>
              <StatusPill status="neutral">Not connected</StatusPill>
            </div>
          </Section>

          <Section id="figures" title="Stat figures" note="Hover or focus a figure to see its source. Missing data says so; it is never filled with a sample.">
            <div className="grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
              <StatFigure label="Example: with change" value={134000} previous={119200} format="eur" source="example value (styleguide)" className="border-0" />
              <StatFigure label="Example: no baseline" value={7} source="example value (styleguide)" className="border-0" />
              <StatFigure label="No data" value={null} format="eur" source="payments" className="border-0" />
              <StatFigure label="Example: medium size" value={180290} format="eur" size="md" source="example value (styleguide)" className="border-0" />
            </div>
          </Section>

          <Section id="table" title="Table" note="Dense rows, hairlines, numbers in mono and right-aligned. Sortable headers expose aria-sort.">
            <div className="flex flex-col gap-6">
              <Table caption="Example sites">
                <THead>
                  <Tr>
                    <Th sort="ascending" onSort={undefined}>
                      Site
                    </Th>
                    <Th>Status</Th>
                    <Th numeric>PageSpeed</Th>
                    <Th numeric>Visits (30d)</Th>
                  </Tr>
                </THead>
                <TBody>
                  {[
                    ["example-pools.es", "ok", "Up", 94, 1204],
                    ["example-clinic.es", "warn", "SSL 14d", 88, 640],
                    ["example-villas.com", "danger", "Down", 71, 2210],
                  ].map(([site, status, text, ps, visits]) => (
                    <Tr key={site as string} interactive>
                      <Td className="tabular">{site}</Td>
                      <Td>
                        <StatusPill status={status as "ok" | "warn" | "danger"}>{text}</StatusPill>
                      </Td>
                      <Td numeric>{ps}</Td>
                      <Td numeric>{(visits as number).toLocaleString("en-IE")}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              <Table caption="Empty table">
                <THead>
                  <Tr>
                    <Th>Client</Th>
                    <Th numeric>Amount</Th>
                  </Tr>
                </THead>
                <TBody>
                  <TEmpty colSpan={2} />
                </TBody>
              </Table>
            </div>
          </Section>

          <Section id="tabs" title="Tabs" note="In-page tabs use arrow keys, Home and End. Link tabs give every tab a stable URL, as in the client workspace.">
            <div className="flex flex-col gap-10">
              <Tabs
                label="Example in-page tabs"
                items={[
                  { id: "overview", label: "Overview", content: <p className="text-ink-dim">Contacts, business details and the timeline.</p> },
                  { id: "intake", label: "Intake", content: <p className="text-ink-dim">Structured answers from the intake form.</p> },
                  { id: "money", label: "Money", content: <p className="text-ink-dim">Proposals, deposits and payments.</p> },
                  { id: "messages", label: "Messages", disabled: true, content: null },
                ]}
              />
              <div>
                <TabNav
                  label="Example link tabs"
                  items={[
                    { href: "/styleguide", label: "Overview", exact: true },
                    { href: "/styleguide/brand", label: "Brand & assets" },
                    { href: "/styleguide/build", label: "Build" },
                  ]}
                />
                <p className="pt-4 text-[14px] text-ink-dim">
                  Active link tab: <span className="tabular text-ink">{activeTab}</span> (from the URL).
                </p>
              </div>
            </div>
          </Section>

          <Section id="overlays" title="Drawer, toast, palette" note="Drawers and the palette use the native modal dialog: focus is trapped and returned. Toasts pause on hover or focus.">
            <div className="flex flex-col gap-6">
              <DrawerDemo />
              <ToastDemo />
              <PaletteDemo />
            </div>
          </Section>

          <Section id="empty" title="Empty state">
            <EmptyState title="No sites yet" action={<Button variant="primary">Add a site</Button>}>
              Production and demo sites appear here once they are linked to a Cloudflare Pages project.
            </EmptyState>
          </Section>

          <Section
            id="motion"
            title="Motion"
            note="Boot sequence under 1.2 s on the first load of a session, skippable with any key or click. Route changes slide 8px and fade. With reduced motion on, none of this runs and numbers do not count up."
          >
            <ReplayBoot />
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <RevealPanel i={0} title="Panel reveal" meta="--i: 0">
                <p className="text-[14px] text-ink-dim">Slides 8px and unmasks top to bottom behind a 1px scan line, 560 ms. Hover for the corner ticks.</p>
              </RevealPanel>
              <RevealPanel i={2} title="Staggered" meta="--i: 2">
                <p className="text-[14px] text-ink-dim">Each panel waits 70 ms per step of --i, plus 750 ms while the boot sequence plays.</p>
              </RevealPanel>
            </div>
          </Section>

          <Section
            id="scene"
            title="3D hero"
            note="The Command Center hero with example points (not business data). Move the cursor: the camera eases toward it, a cold light follows across the monoliths and the nearest ones rise. Hover a point for its label. The core's glow tracks MRR progress; the ring arcs are the plan phases."
          >
            <Hero clients={EXAMPLE_ORBIT} mrrProgress={0.3} ring={["done", "current", "future"]} today={0.45} className="border border-line">
              <div className="h-[440px]" />
            </Hero>
          </Section>
        </main>
      </div>
    </Providers>
  );
}
