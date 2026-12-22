# Design system: "The Engine"

This is the visual spec for the hub. It replaces "the cave". When this file and older text disagree, this file wins. Code is the source of truth for values: `app/globals.css` (tokens, glass, motion, bento map), `components/command-center/palette.ts` (3D colours and node looks), `components/command-center/engine-store.ts` (datasets and focus state). Every token and component below is shown live in `/styleguide`.

**The feel in one line:** a black chamber lit by one white sun at its centre (the "Black sun" palette, December 2026: black, white and greys only, harsh white light, oily blacks, grey stone and film grain). The core is a reactor with an aware orb; every client orbits it, and value flows inward as light. Glass panels float over it, and each panel is a lens on part of the engine. It must feel built, not themed: no logos, no arc-reactor or helmet shapes, no film or comic references, no decorative gradients.

## 0. Principles that never bend

1. **Real data only.** Every figure comes from a real row or a named integration and names its source on hover. With nothing to show, a panel says "No data yet" (or what is missing). Never a sample number, a fake MRR, a placeholder stream or an invented activity row. In the 3D scene: no node without a client, no stream without a stage that earns one, no spark without a logged door.
2. **Numbers first, 3D second.** The page HTML carries every figure. The canvas loads afterwards (`next/dynamic`, `ssr: false`), never blocks a number, and the page is interactive in under 2.5 s. If WebGL is missing or the scene throws, a still backdrop stays and nothing else changes.
3. **Every colour has a word.** Status colours always come with a glyph (● ok, ▲ warn, ■ danger) and a word. The canvas is `aria-hidden`; everything it shows is also text.
4. **Accessible by default.** Visible focus everywhere, 44px touch targets, reduced motion honoured everywhere (section 6), a keyboard path for everything the mouse can do.
5. **Cloudflare free plan.** The scene is client-only; nothing in it needs a server.

## 1. Tokens

### House rules (December 2026)

These hold on every hub screen, and win over older numbers further down. Client pages (`.paper`) keep their own values.

- **No pure white or black.** The brightest value is `#FAFAFA`, the darkest `#050505`.
- **Seven font sizes:** 12, 14, 16, 20, 24, 32, 48px. Page titles and hero figures use `--size-title` (32px on phones, 48px from 768px).
- **Spacing in multiples of 8px** (even Tailwind steps: 2, 4, 6, 8…).
- **Corners** are 2px or 4px, never square; only dots and the spinner are round.
- **One dark shadow** (`0 16px 48px`, 16%) on drawers, menus and raised sheets; panels have none.
- **White glow:** everything white gives off a faint light. `--glow-text` for text, `--glow-text-hi` for page titles and big figures, `--glow-fill` for buttons, bars and marks, `--glow-fill-hi` for the main button under the pointer. Grey and coloured text has none.
- **One easing curve**, no springs.
- **Pictures share one light:** greyscale. Template and site cards show true colours on hover and focus; a client's own logos and photos always do (`data-true-colour`).

### Colour
| Token | Value | Use |
|---|---|---|
| `--bg` | `#050505` | Neutral black: the void around the core |
| `--bg-deep` | `#050505` | Vignette edges |
| `--glass` | `rgb(14 14 14 / .62)` | Panel fill (always over something) |
| `--glass-2` | `rgb(24 24 24 / .72)` | Raised: hover, popovers, the docked focus sheet |
| `--glass-solid` | `#111111` | Fallback without `backdrop-filter` |
| `--glass-edge` / `--glass-edge-hi` | white 9% / 24% | 1px panel border; border on hover and focus |
| `--glass-sheen` | white 5% | Top inner highlight and the cursor sheen |
| `--line` / `--line-hi` | white 8% / 17% | Hairlines inside panels; control borders |
| `--ink` / `--ink-dim` / `--ink-faint` | `#ECECEC` / `#9C9C9C` / `#555555` | Text 16.9:1, secondary 7.4:1; faint is decoration and disabled only |
| `--amber` | `#FAFAFA` | **The one accent** (the name is the role; the value is white light): interactive, focus, active, selected, progress |
| `--amber-soft` / `--amber-glow` | white 10% / 35% | Selected fills and hover washes; glow on active elements only |
| `--gold` | `#FAFAFA` | **Money only** (set apart by size and weight, not hue): MRR, collected, euro figures, live retainers, revenue streams |
| `--ember` | `#3A3A3A` | Grey underglow in the core and the fog floor; never text |
| `--ok` / `--warn` / `--danger` | `#8FCFAE` / `#E0A878` / `#EC8086` (desaturated) | ● Healthy, Live, Paid / ▲ Due soon, Degraded (fills hatched) / ■ Overdue, Down, Unpaid |
| `--veil` / `--rune` | `#0B0B0B` / `#6B6B6B` | 3D only (fog tint, faint orbital glyphs). **Never in the DOM** |

**One exception, the rank badges** (`public/ranks`): they are pictures of metal and gems, and each tier has its own colour (teal, blue, violet, red, green). In the Black sun palette badges and rank bars are turned to silver and graphite (`.rank-mono`, greyscale), so the tiers differ by shape and brightness. Names, money and borders around them use ink and hairlines. The one exception is the rank bar, which is built from the badge's own material (a rail of the tier's metal with cut ends, and the level gems), so it reads as part of the badge.

The only hues left in the hub are the three desaturated status colours, and they always come with a glyph and a word. No gradients on text or buttons. The only gradients are light itself: the cursor sheen, the hero glow fallback, the halo.

### Type
Thin, wide and technical, never round. **Saira** (variable, with a width axis) for page titles, headings, navigation, buttons and labels: page titles are Saira 200 at 115% width in capitals tracked 0.1em; labels (`.label`) are Saira 11.5px capitals tracked 0.14em. **IBM Plex Sans Light** (300) for body text. **IBM Plex Mono** for every number, ID, date, timestamp and HUD label. Figures use tabular numerals. HUD labels (`.hud-label`) are Plex Mono 10.5px, 500, uppercase, tracked 0.14em. All three are open-licensed and self-hosted by `next/font`.

### Shape, glass and texture
| Token | Value | Use |
|---|---|---|
| `--r-panel` | 4px | Panels, drawers, palette, focus sheet |
| `--r-inner` | 2px | Cards inside panels |
| `--r-control` | 2px | Buttons, inputs, menu items |
| `--r-pill` | 2px | Chips and indicators: rectangles, not pills |

Hard edges everywhere: slabs, not pebbles. Only dots (legend, node markers) and the spinner stay round.

- **Slabs** (`.glass`, `.glass-raised`, `.panel`; the class names are historic): a near-solid `--glass` fill (94%, raised 97%), so the scene never shows through behind text, 1px `--glass-edge`, `backdrop-filter: blur(var(--blur, 28px)) saturate(1.35)`, an inner top highlight and a long soft drop shadow. `--blur` is 12px on perf tier low; `--glass-solid` where backdrop-filter is unsupported. A cursor sheen (radial, `--glass-sheen`) follows the pointer on hover. Part B's `panel-sheen.webp` sits inside at 5%.
- **Grain**: one static layer at 6%, overlay blend (`body::after`; Part B `grain.png`, else an inline SVG turbulence). Never animated.
- **Dot grid**: 8px dots in `--line-hi` (`body::before`), masked so it shows only toward the viewport edges; the centre belongs to the core.
- **Glyphs**: status is ● ▲ ■ with a word; gates and milestones are diamonds; "in progress" is a diagonal hatch.
- **Drop-down menus**: native `<select>` everywhere (keyboard, screen readers and phone pickers keep working). In Chrome and Edge (`appearance: base-select`) the open list is a square `--glass-solid` slab with a hairline edge, Plex 14px options, a white wash on hover and a 2px white bar on the chosen option, and one thin chevron that turns over when open. Safari and Firefox keep their native list.
- **Primary button**: a solid `--ink` slab with `--bg` text, one per screen for its main action.
- **Focus ring**: 2px `--amber` (white) outline, 3px offset, on every focusable element (checked in e2e).

### Motion
| Token | Value | Used for |
|---|---|---|
| `--dur-hover` | 160ms | Colour, border, sheen |
| `--dur-ui` | 240ms | Menus, drawers, chips |
| `--dur-panel` | 520ms | Panel entry |
| `--dur-focus` | 1100ms | Camera flight and sheet dock |
| `--stagger` | 60ms | Per step of `--i` |
| `--ease` | `cubic-bezier(.2,.7,.2,1)` | The one curve, no bounce. The four names below all point to it; `lib/motion.ts` holds it for Motion, GSAP, counters and the 3D scene |
| `--ease-out` | `var(--ease)` | Default |
| `--ease-expo` | `var(--ease)` | Arrivals, camera |
| `--ease-in-out` | `var(--ease)` | Scroll-linked scaling |
| `--ease-glass` | `var(--ease)` | Sheet dock, panel lift |

Never animate `filter` or `backdrop-filter`. Scrims fade by opacity over a static blur. Layout changes go through Motion's layout system only. The boot sequence is kept (under 1.1 s, first load of a session, any key skips it) and hands off to the core: the orb fades from 0 to idle over 900ms.

## 2. The Command Center: one continuous space

The page is a single scene. The canvas is fixed behind everything (portalled to `<body>`, `-z-[2]`); the still backdrop sits under it (`-z-[3]`); grain and dot grid sit at `-z-[1]` above it and below the glass.

**Scroll (`--p`, 0 → 1 over the first viewport):** the core scales 1 → 0.62, lifts −18vh and the camera dollies in 8%; bloom eases 1 → 0.55; the hero title and readout fade (title by p 0.4, readout by 0.5). Past the hero the scene drops into **ambient mode** (30 fps cap, DPR 1). One scroll listener writes `--p`; nothing else listens to scroll.

**The bento** (12 columns ≥1280px, 6 columns ≥768px, 1 column on phones):

| Row | ≥1280px | 6 columns | Phone |
|---|---|---|---|
| 1 | Alerts 12 | 6 | second |
| 2 | Revenue 5 · Next steps 4 · Pipeline 3 (min 360px) | Revenue 6, Next steps 6, Pipeline 3 + Outreach 3 | Next steps first |
| 3 | Outreach 3 · Builds 4 · Client health 5 (min 320px) | Builds 6, Health 6 | in order |
| 4 | 90-day plan 12 | 6 | in order |
| 5 | Activity ticker 12 | 6 | last |

Panels enter rising 32px from 0.98 scale and fading, 60ms apart in reading order (scroll-driven, with an on-load fallback). Each panel header: an 18px line icon (`--ink-dim`, amber on hover; Part B icons replace the set), the title, and on the right a **Focus ↗** button (shown on hover or keyboard focus, always on touch screens).

**Panel hover (pointer: fine):** lifts 2px, the border goes `--glass-edge-hi`, the icon goes amber, the sheen follows the cursor. A 3D tilt (≤2.5°) was specified "only if all seven panels hold 60 fps"; it was dropped because that could not be proven on target hardware, and the lift reads well without it.

## 3. The core

| Part | Spec | Data |
|---|---|---|
| Orb | Shader sphere. Brightness 0.25 + 0.75 × MRR progress (0.25 while MRR is unknown, 15% dormant). Breathing period 6 s, down to 2.5 s with today's activity; a double beat on a critical alert. An iris looks at the cursor (≤0.35 rad), at the hovered dataset, or wanders slowly | `subscriptions`, `plan.targets`, `activity`, alerts |
| Halo | Additive sprite that scales with brightness (Part B `core-halo.png`, else a canvas radial) | MRR |
| Shell | Angular cage of straight square-section graphite bars on the 30 edges of an icosahedron, with a faceted joint at each vertex and a pale fresnel rim, counter-rotating 0.02 rad/s (half when attentive); the rim pulses on each activity event. Part B `core-shell.glb` crossfades in over 0.8 s after the first frame; `matcap-brass.png` stands in on perf tier low | activity |
| Phase rings | One arc per plan phase: done solid, current bright, future dashed. A tick marks today; diamonds mark gates | `plan` |
| Orbits | Four shells at r 3.0 / 4.2 / 5.6 / 7.2: live → won/building → sit-down/proposal → prospects and parked. Closer = closer to paying. Clients are sorted by stage within a shell | `clients.stage` |
| Nodes | One per client (lost excluded). Prospect `--ink-dim`; sit-down and proposal amber 60%; won and building amber; live gold; parked a faint hollow ring | `clients` |
| Streams | Particles flowing from each paying or committed client into the orb along a lifted, twisted curve. Live: gold comets, count and speed by monthly value. Won/building: amber, steady. Sit-down/proposal: thin amber bursts of 3. Prospects, parked and lost: none. Speed uses the package price until payments sync, and the legend says so | `subscriptions`, `packages` |
| Dust, floor, sky | Slow dust; basalt monoliths lit from below that rise near the cursor; a sky dome fading veil → bg | pointer only |
| Shockwave | One ring per new activity row (Supabase Realtime, with a 60 s poll as backup); the touched client's node flashes | `activity` |
| Post | Bloom (threshold .6, intensity .9, mipmap blur), Noise .035, Vignette .75; depth of field only in focus | — |

**States:** idle; attentive (cursor in the hero, or a panel hovered or focused); pulse (new activity); alert (a critical site alert: double beat); dormant (no clients yet: 15% brightness); ignition (a new rank: one flare with a caption, after its full-screen moment closes).

## 4. Panels and the core are linked

`engine-store` holds `{ hovered, focused, hoveredClient }`.

**Hover a panel** (or a row in Today, Builds or Client health): its dataset goes to 100% with +40% emissive, everything else falls to 30%, and the iris turns to the dataset's centroid. Leaving restores it over 320ms.

| Dataset | Lights | Overlay | Focus camera |
|---|---|---|---|
| 90-day plan | Phase rings | Today tick enlarged, gate diamonds | Front, tilted 25° down, distance 7 |
| Revenue | Orb, halo, gold streams; won/building at 50% | — | Close, distance 4.5 |
| Alerts | Clients with an open alert | ▲/■ tags | Fit their bounding sphere |
| Next steps | Due and overdue clients | Rotating 1px HUD brackets, ▲/■ tags | Fit their bounding sphere |
| Pipeline | Outer two shells and their nodes | Stage arcs with mono count labels | Top-down 60°, distance 12 |
| Outreach | — | One spark per door walked this week, from the far edge to the prospect shell; conversations and sit-downs leave longer trails | Wide, distance 14 |
| Builds | Middle shell (won/building) | Checklist progress arc per node | Fit the middle shell |
| Client health | Inner shell (live) | 30-segment uptime ring, ▲/■ alert markers | Distance 6 |
| Activity | Clients touched in the last 24 h | Each pulses once, in sequence | No camera move |

**Focus** (Focus ↗, Enter or Space): the other panels fade and drop 16px over 320ms; the panel grows (a shared Motion `layoutId`) into a sheet docked right, 420px wide, full height minus 32px, `.glass-raised`, titled "Focused: Revenue" with a close button and the dataset's full detail. The core reframes to the left of the sheet (`setViewOffset`) and the camera flies there over 1.1 s (damped, the same path back). Everything outside the dataset drops to 8%; on perf tier high a depth of field focuses on the dataset (bokeh 0 → 4). Up to 12 HUD labels (top 12 by value) name nodes, with 1px leader lines. Drag or wheel orbits ±20°. Page scroll is locked and the rest of the page is `inert`.

**Leaving focus:** Esc, the close button, a click on the empty scene, or Back. Focus pushes `?focus=<dataset>` (which also deep-links), so Back leaves it; the other exits remove the parameter in place rather than going back, because an asynchronous Back can race Next's own router traversal. A leaving sheet and scrim are inert at once, so another panel can be focused straight away. Keyboard focus returns to the panel's Focus button. The scrim over the scene is a transparent click-catcher: a DOM blur over the canvas would hide the dive, so the blur comes from the depth of field instead.

## 5. Performance and loading

- **Load order:** data → panels (server HTML) → canvas (dynamic, client only) → Part B assets (one HEAD request each; the GLB only after the first frame).
- **Tiers** (`PerformanceMonitor`, mirrored on `<html data-perf>`):

| | High | Low | Ambient (past the hero) | Tab hidden |
|---|---|---|---|---|
| FPS cap | 60 | 60 | 30 | stopped |
| DPR | ≤1.5 | 1 | 1 | — |
| Bloom, grain, vignette | yes | none | bloom 0.55 | — |
| DoF in focus | yes | no | — | — |
| Stream particles | all | 50% | as tier | — |
| Glass blur | 28px | 12px | as tier | — |
| Floor monoliths | 420 | 180 (basalt matcap if present) | as tier | — |

- **Frames** are drawn with `advance()`. `invalidate()` from a `requestAnimationFrame` loop draws only every second refresh (30 fps at most).
- **Measured 2026-12-20**, production build, i7-8665U with Intel UHD 620, on battery, 1440×900, waiting for each frame to finish: 58 to 68 fps at DPR 1 and 53 to 57 at DPR 1.5 with all effects. Chromium caps every page at 30 fps in energy saver mode (low battery), and the scene then drops to the low tier.
- **Fallbacks:** WebGL missing or the scene throws → `hero-fallback.webp`, else a CSS ember glow at 18%. Every Part B file is optional (see `docs/ENGINE-ASSETS.md`); deleting `public/theme/` leaves a complete page: procedural shell, canvas halo, line icons, no empty-state art, SVG grain.

## 6. Reduced motion

No boot sequence, no panel entry, no breathing (the orb holds mid-breath), no moving streams (they stay as static dotted paths), no camera flight (the camera snaps and the sheet crossfades), no tilt, no ignition flare. The scene renders a frame and stops unless something changes. The global rule in `globals.css` plus `MotionConfig reducedMotion="user"` handle the DOM; every new keyframe must be added to the reduced-motion block.

## 7. Other screens

Every other screen uses the same parts: glass panels on the warm-black canvas, hairlines, mono figures, amber for interaction, gold for money, status glyphs with words, and `EmptyState` (with optional Part B art) instead of an empty chart. Charts: hairline axes, one gold series, or two as `--chart-build` and `--chart-retainer` with a legend and a table view, mono 12px axis labels, "No data yet" rather than an empty chart. The sign-in page sits on its own backdrop (Part B `login-backdrop.webp`, else a dim ember glow).

**Ranks** (Command Center, Goals). The rank is the main thing to work towards; the 90-day plan is a reference further down the page. The badge is decorative: the rank's name, its MRR and "€X to the next rank" are always written out. Reached badges are lit; the rest are grey at 35%. The progress bar is gold because it measures money. A new rank fills the screen once per device and then flares the core; reduced motion shows the same screen without movement. A lost rank is one quiet line. The badges are rendered by `node scripts/rank-badges/render.mjs` (three.js in Playwright's Chromium) and committed.

**Public pages** (proposal, monthly report) print as dark ink on white paper, so "Save as PDF" gives a page a client can keep.

**Paper: the pages clients see** (intake form, proposal, monthly report). Clients never sign in to the hub; they open one page through a private link. Those pages are the daylight edition of the same system: `main.paper` lifts paper tokens to the root (`:root:has(main.paper)`): a #F6F6F3 page, white sheets with a hairline edge and no glass, black text and a black accent, deep quiet status colours, no grain or dot grid. Section headings are small, light, widely spaced Saira capitals; figures use Plex Sans with tabular numerals instead of the mono; totals are large, light, slightly widened Saira (`.paper-total`). Every page ends with `PaperFooter` ("Prepared for …" and the agency line). Tab titles never mention the hub.

## 8. Accessibility checklist

- Focus always visible (2px amber); focus is never lost when a sheet, drawer or palette closes.
- Panels are `article`s labelled by their title; Focus buttons read "Focus Revenue"; the focus sheet is a labelled dialog.
- Touch targets ≥44px; the Focus button is always visible on touch screens.
- axe (WCAG A/AA) runs in e2e on `/styleguide` and, when signed in, on the Command Center.
- Text contrast: `--ink` 17.6:1, `--ink-dim` 7.5:1; `--ink-faint` is never used for text that must be read.
