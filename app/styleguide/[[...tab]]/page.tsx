import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EngineDemo } from "@/components/command-center/engine-demo";
import { focusDetails } from "@/components/command-center/bento/details";
import { FocusLayer } from "@/components/command-center/focus";
import {
  EXAMPLE_ACTIVITY,
  EXAMPLE_ALERTS,
  EXAMPLE_CC,
  EXAMPLE_BUILDS,
  EXAMPLE_GATES,
  EXAMPLE_HEALTH,
  EXAMPLE_NOW,
  EXAMPLE_OUTREACH,
  EXAMPLE_PIPELINE,
  EXAMPLE_PLAN,
  EXAMPLE_RANKS,
  EXAMPLE_REVENUE,
  EXAMPLE_REVENUE_EMPTY,
  EXAMPLE_SCENE,
  EXAMPLE_TODAY,
} from "./engine-examples";
import {
  ActivityTicker,
  AlertsPanel,
  BuildsPanel,
  HealthPanel,
  MissionStrip,
  OutreachPanel,
  PipelinePanel,
  RevenuePanel,
  TodayPanel,
} from "@/components/command-center/bento/panels";
import { RankLadder } from "@/components/rank/ladder";
import { Providers } from "@/components/shell/providers";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { StatFigure } from "@/components/ui/stat-figure";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { TabNav, Tabs } from "@/components/ui/tabs";
import { DrawerDemo, PaletteDemo, RankUpDemo, ReplayBoot, ToastDemo } from "../demos";

export const metadata: Metadata = { title: "Styleguide" };

// Example copy only: this page shows components, it is not the dashboard and holds no business data.
const SECTIONS = [
  ["tokens", "Tokens"],
  ["type", "Typography"],
  ["buttons", "Buttons"],
  ["fields", "Inputs and selects"],
  ["glass", "Glass and HUD"],
  ["status", "Status pills"],
  ["figures", "Stat figures"],
  ["table", "Table"],
  ["tabs", "Tabs"],
  ["overlays", "Drawer, toast, palette"],
  ["empty", "Empty state"],
  ["motion", "Motion"],
  ["ranks", "Ranks"],
  ["scene", "The core and panels"],
  ["panels", "Empty panels"],
] as const;

// Every colour token, with its job. Swatches are drawn on the canvas colour so glass and lines read true.
const TOKENS = [
  ["--bg", "#050505", "Neutral black: the void around the core"],
  ["--bg-deep", "#000000", "Vignette edges, focus-mode backdrop"],
  ["--glass", "rgb(14 14 14 / 0.62)", "Panel fill (always over something)"],
  ["--glass-2", "rgb(24 24 24 / 0.72)", "Raised: hover, popovers, docked panel"],
  ["--glass-solid", "#111111", "Fallback without backdrop-filter, or perf tier low"],
  ["--glass-edge", "rgb(255 255 255 / 0.09)", "1px panel border"],
  ["--glass-edge-hi", "rgb(255 255 255 / 0.24)", "Border on hover and focus"],
  ["--glass-sheen", "rgb(255 255 255 / 0.05)", "Top inner highlight, cursor sheen"],
  ["--line", "rgb(255 255 255 / 0.08)", "Hairlines inside panels"],
  ["--line-hi", "rgb(255 255 255 / 0.17)", "Hairline on hover, control borders"],
  ["--ink", "#ECECEC", "Primary text (16.9:1)"],
  ["--ink-dim", "#9C9C9C", "Secondary text (7.4:1)"],
  ["--ink-faint", "#555555", "Decoration and disabled only"],
  ["--amber", "#FFFFFF", "The one accent (white light): interactive, focus, active, progress"],
  ["--amber-soft", "rgb(255 255 255 / 0.10)", "Selected fills, hover washes"],
  ["--amber-glow", "rgb(255 255 255 / 0.35)", "Glow on active elements only"],
  ["--gold", "#FFFFFF", "Money only: MRR, collected, euro figures (set apart by weight)"],
  ["--ember", "#3A3A3A", "Grey underglow in the core and fog floor; never text"],
  ["--ok", "#8FCFAE", "● Healthy, Live, Paid"],
  ["--warn", "#E0A878", "▲ Due soon, Degraded (always hatched)"],
  ["--danger", "#EC8086", "■ Overdue, Down, Unpaid"],
] as const;

// Scene-only colours: they give the 3D its depth and never appear in DOM UI, so they are listed, not drawn.
const SCENE_TOKENS = [
  ["--veil", "#181818", "Fog tint, shadow tint inside the scene"],
  ["--rune", "#6B6B6B", "Orbital glyph lines at 10–25% opacity"],
] as const;

const SHAPE = [
  ["--r-panel", "20px", "Panels, drawers, palette"],
  ["--r-inner", "12px", "Cards inside panels"],
  ["--r-control", "10px", "Buttons, inputs, menu items"],
  ["--r-pill", "999px", "Pills, chips, indicators"],
] as const;

const MOTION = [
  ["--dur-hover", "160ms", "Colour, border, sheen"],
  ["--dur-ui", "240ms", "Menus, drawers, chips"],
  ["--dur-panel", "520ms", "Panel entry"],
  ["--dur-focus", "1100ms", "Camera flight, sheet dock"],
  ["--dur-breath", "2.5–6s", "Orb breathing (computed from today’s activity)"],
  ["--stagger", "60ms", "Per step of --i"],
  ["--ease-out", "cubic-bezier(.2,.7,.2,1)", "Default"],
  ["--ease-expo", "cubic-bezier(.16,1,.3,1)", "Arrivals, camera"],
  ["--ease-in-out", "cubic-bezier(.65,0,.35,1)", "Scroll-linked scaling"],
  ["--ease-glass", "cubic-bezier(.32,.72,0,1)", "Sheet dock and panel lift"],
  ["Spring", "380 / 36 / 0.9", "Sheet dock, indicators (Motion)"],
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
const forcedFocus = "outline-2 outline-offset-3 outline-amber";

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
          <PageHeader
            eyebrow="Design system"
            title="The Engine"
            description="Every token and component in every state. Warm black, frosted glass, one amber accent, gold for money."
          />

          <Section
            id="tokens"
            title="Tokens"
            note="Status colours appear only on status. --ink-faint fails text contrast, so it is reserved for decoration and disabled controls."
          >
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {TOKENS.map(([name, hex, use]) => (
                <li key={name} className="glass p-3">
                  <span
                    aria-hidden
                    className="mb-3 block h-12 rounded-lg border border-line-hi"
                    style={{ background: `linear-gradient(${hex}, ${hex}), var(--bg)` }}
                  />
                  <p className="tabular text-[13px] text-ink">{name}</p>
                  <p className="tabular text-[12px] text-ink-dim">{hex}</p>
                  <p className="text-[12px] text-ink-dim">{use}</p>
                </li>
              ))}
            </ul>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {SCENE_TOKENS.map(([name, hex, use]) => (
                <li key={name} className="rounded-lg border border-dashed border-line-hi p-3">
                  <p className="tabular text-[13px] text-ink">
                    {name} <span className="text-ink-dim">{hex}</span>
                  </p>
                  <p className="text-[12px] text-ink-dim">3D scene only: {use}. Never drawn in the DOM.</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-8 text-[15px] font-medium">Shape</h3>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SHAPE.map(([name, value, use]) => (
                <li key={name} className="flex flex-col gap-2">
                  <span aria-hidden className="block h-16 border border-glass-edge-hi bg-glass" style={{ borderRadius: value }} />
                  <p className="tabular text-[13px] text-ink">
                    {name} <span className="text-ink-dim">{value}</span>
                  </p>
                  <p className="text-[12px] text-ink-dim">{use}</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-8 text-[15px] font-medium">Motion</h3>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {MOTION.map(([name, value, use]) => (
                <div key={name} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 border-t border-line pt-2">
                  <dt className="tabular text-[13px] text-ink">{name}</dt>
                  <dd className="text-[13px] text-ink-dim">
                    <span className="tabular text-ink">{value}</span> · {use}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section
            id="type"
            title="Typography"
            note="Saira for titles, navigation and labels, IBM Plex Sans Light for body text, IBM Plex Mono for every number, ID, date and timestamp. Euro figures are white."
          >
            <div className="flex flex-col gap-5">
              <div>
                <p className="tabular text-readout leading-none font-medium tracking-[-0.02em] text-gold">€1,340</p>
                <p className="label mt-1">Hero readout: Plex Mono 500, clamp(40px, 5vw, 72px), on the core overlay</p>
              </div>
              <div>
                <p className="page-title">Page title</p>
                <p className="label mt-1">Saira 200 at 115% width, clamp(28px, 3.4vw, 44px), capitals tracked 0.1em</p>
              </div>
              <div>
                <p className="tabular text-hero leading-none font-medium">42</p>
                <p className="label mt-1">Panel hero figure: Plex Mono 500, clamp(36px, 3.2vw, 52px)</p>
              </div>
              <div>
                <p className="text-[15px] font-medium" style={{ fontFamily: "var(--font-saira)" }}>
                  Panel title
                </p>
                <p className="label mt-1">Saira 400, 15px, sentence case</p>
              </div>
              <p className="max-w-[70ch] text-[15px]">Body 15px/1.55: IBM Plex Sans 300. Sold in English, face to face, to expat-owned businesses.</p>
              <p className="label">Label: Saira 400, 11.5px, tracked capitals</p>
              <div>
                <p className="hud-label">Node tag · day 23 · ring tick</p>
                <p className="label mt-1">HUD micro-label: Plex Mono 500, 10.5px, tracked capitals. Only on the 3D overlay</p>
              </div>
              <p className="tabular text-[13px] text-ink-dim">2026-12-12 10:30 · INV-2026-014 · 0xf5a623</p>
            </div>
          </Section>

          <Section
            id="buttons"
            title="Buttons"
            note="10px radius. Amber marks the primary action. The large size is thumb-sized for use on a phone; every control is at least 44px on touch screens."
          >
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
                        v === "primary"
                          ? "bg-amber/25"
                          : v === "secondary"
                            ? "border-amber/50 bg-glass-2"
                            : v === "ghost"
                              ? "bg-amber-soft text-ink"
                              : "bg-danger/20"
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
              <Input label="Focused" defaultValue="Costa Pools" className="[&_input]:border-amber" />
              <Input label="Invalid" defaultValue="not-an-email" error="Enter a valid email address." />
              <Input label="Disabled" defaultValue="Locked after sign-off" disabled />
              <Textarea label="Textarea" hint="What they refuse to do, in their words." />
              <Select
                label="Select"
                defaultValue="core"
                options={[
                  { value: "launch", label: "Launch · €790 + €99/mo" },
                  { value: "core", label: "Core · €1,490 + €149/mo" },
                ]}
              />
              <Select
                label="Select, placeholder"
                defaultValue=""
                placeholder="Choose a track"
                options={[
                  { value: "A", label: "Track A · walk-ins" },
                  { value: "B", label: "Track B · sniper" },
                ]}
              />
              <Select
                label="Select, invalid"
                defaultValue=""
                placeholder="Choose a package"
                error="Pick a package before moving to Won."
                options={[{ value: "core", label: "Core" }]}
              />
              <Select label="Select, disabled" defaultValue="core" disabled options={[{ value: "core", label: "Core" }]} />
            </div>
          </Section>

          <Section id="glass" title="Glass and HUD" note="Glass is always over something. Raised glass is for hover, popovers and the docked focus sheet. HUD labels are mono, uppercase, tracked. Status glyphs carry a word; gates are diamonds; in progress is hatched.">
            <div className="relative grid gap-4 rounded-xl p-6 sm:grid-cols-2" style={{ background: "radial-gradient(60% 80% at 30% 40%, rgb(255 255 255 / 0.14), transparent 70%), var(--bg)" }}>
              <div className="glass p-5">
                <p className="hud-label">.glass</p>
                <p className="mt-2 text-ink-dim">Panel fill, 1px edge, 28px blur (12px on perf tier low).</p>
              </div>
              <div className="glass-raised p-5">
                <p className="hud-label">.glass-raised</p>
                <p className="mt-2 text-ink-dim">Hover, popovers, the focus sheet.</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-6 text-[14px]">
              <span className="text-ok">● Healthy</span>
              <span className="text-warn">▲ Due soon</span>
              <span className="text-danger">■ Overdue</span>
              <span className="text-amber">◆ Gate</span>
              <span className="hatch-amber inline-block h-3 w-16 rounded-pill" aria-hidden />
              <span className="text-ink-dim">In progress (hatched)</span>
              <span className="hud-label">Esc or Back to leave</span>
              <span className="rounded-control border border-line-hi px-3 py-1.5 text-ink" style={{ outline: "2px solid var(--amber)", outlineOffset: 3 }}>
                Focus ring
              </span>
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

          <Section
            id="overlays"
            title="Drawer, toast, palette"
            note="Drawers and the palette use the native modal dialog: focus is trapped and returned. Toasts pause on hover or focus."
          >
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
            <p className="mt-6 max-w-[70ch] text-[14px] text-ink-dim">
              Panels rise 32px, fade in and scale from 0.98 as they scroll into view, 60 ms apart in reading order (scroll-driven, with an on-load fallback). On
              a mouse, a hovered panel lifts 2px, its shadow deepens and a sheen follows the cursor. See them in Panels below.
            </p>
          </Section>

          <Section
            id="ranks"
            title="Ranks"
            note="The ladder from the Goals page, as it looks at Gold 2 after once reaching Gold 3. Reached badges are lit, the next one is outlined. The badges are pictures made by scripts/rank-badges, and the one place with colours outside the palette."
          >
            <RankUpDemo rank={EXAMPLE_RANKS[7]} next={EXAMPLE_RANKS[8]} />
            <div className="mt-6">
              <RankLadder ranks={EXAMPLE_RANKS} currentPosition={8} bestPosition={9} />
            </div>
          </Section>

          <Section
            id="scene"
            title="The core and its panels"
            note="The Command Center's engine and bento with example data (generic names, package prices; not business data). Move the cursor over the engine: the orb's iris follows. Hover a panel, or a row in Today, Builds or Client health, and its part of the engine lights while the rest falls back. Focus ↗ docks the panel as a sheet and flies the camera to its dataset; Esc, Back, the close button or a click on the scene leave."
          >
            <div id="engine-root">
              <FocusLayer details={focusDetails(EXAMPLE_CC)}>
                <EngineDemo scene={EXAMPLE_SCENE} />
                <div className="mt-6">
                  <div className="bento">
                    <AlertsPanel alerts={EXAMPLE_ALERTS} i={0} anchor={false} />
                    <RevenuePanel revenue={EXAMPLE_REVENUE} i={1} />
                    <TodayPanel today={EXAMPLE_TODAY} i={2} />
                    <PipelinePanel stages={EXAMPLE_PIPELINE} i={3} />
                    <OutreachPanel outreach={EXAMPLE_OUTREACH} i={4} />
                    <BuildsPanel builds={EXAMPLE_BUILDS} i={5} />
                    <HealthPanel health={EXAMPLE_HEALTH} now={EXAMPLE_NOW} i={6} />
                    <MissionStrip plan={EXAMPLE_PLAN} gates={EXAMPLE_GATES} i={7} />
                    <ActivityTicker activity={EXAMPLE_ACTIVITY} i={8} />
                  </div>
                </div>
              </FocusLayer>
            </div>
          </Section>

          <Section
            id="panels"
            title="Panels with no rows"
            note="What each panel says before there is anything to show. No panel ever fills the gap with a sample."
          >
            <div className="bento">
              <AlertsPanel alerts={[]} anchor={false} />
              <MissionStrip plan={{ set: false }} gates={[]} />
              <RevenuePanel revenue={EXAMPLE_REVENUE_EMPTY} />
              <TodayPanel today={{ items: [], all: [], goals: [], signedIn: true }} />
              <PipelinePanel stages={EXAMPLE_PIPELINE.map((p) => ({ ...p, count: 0, stale: 0, valueCents: 0 }))} />
              <OutreachPanel outreach={null} />
              <BuildsPanel builds={[]} />
              <HealthPanel health={[]} now={EXAMPLE_NOW} />
            </div>
          </Section>
        </main>
      </div>
    </Providers>
  );
}
