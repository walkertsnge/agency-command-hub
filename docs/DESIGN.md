# Design system: "the cave"

This is the visual spec for the hub. It extends section 4 of the build prompt and is the reference for every screen still to come (M3–M11). When this file and older text disagree, this file wins. Code is the source of truth for values: `app/globals.css` (tokens, motion, reveal), `components/command-center/palette.ts` (3D colours).

**The feel in one line:** a private operations room under a building. Dark rock, hairline structure, one cold light, numbers set like instruments. It must feel built, not themed: no logos, no bat shapes, no borrowed marks, no gradients for decoration.

## 1. Tokens

### Colour (The Engine, replacing the cave; the full rewrite of this file lands with the Engine PR)
| Token | Value | Use |
|---|---|---|
| `--bg` / `--bg-deep` | `#060505` / `#000000` | Warm black canvas; vignette and focus-mode backdrop |
| `--glass` / `--glass-2` / `--glass-solid` | 56% / 64% warm glass, `#14110D` | Panels, raised surfaces, fallback |
| `--line` / `--line-hi` | warm hairlines at 8% / 18% | Structure inside panels |
| `--ink` / `--ink-dim` / `--ink-faint` | `#F4EEE4` / `#A49C90` / `#5F584E` | Text; faint is decoration only |
| `--amber` | `#F5A623` | The one accent: interactive, focus, active, progress |
| `--gold` | `#E9C47A` | Money only |
| `--ok` / `--warn` / `--danger` | `#4FD69C` / `#FF7A3D` / `#FF4D5E` | Status, always with ● ▲ ■ and a word |

### Type
Geist (headings and UI), Geist Mono (every number, ID, date, timestamp), Inter (body text).

### Shape and space
Radius 2px on controls, 0 on panels. 1px hairlines instead of shadows. 8px dot grid on the canvas, 12 exposed column rules from 1280px. Gutters: 16px between panels, 20px inside a panel, 32px around the page on desktop.

### Motion
| Token | Value | Used for |
|---|---|---|
| `--dur-hover` | 160ms | Colour and border changes on hover |
| `--dur-ui` | 240ms | Drawers, palette, corner ticks, indicators |
| `--dur-panel` | 560ms | Panel reveal |
| `--stagger` | 70ms | Per step of `--i` |
| `--ease-out` | `cubic-bezier(.2,.7,.2,1)` | Default UI ease |
| `--ease-expo` | `cubic-bezier(.16,1,.3,1)` | Arrivals: panels, cards, indicators |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | Scans and sweeps |
| Spring (Motion) | stiffness 520, damping 42 | Tab and rail indicators; cards use 420/38 |

## 2. Motion rules

1. **Boot** (exists): under 1.1 s, first load of a session, any key or click skips it. While it plays, `--boot-delay: 750ms` holds every reveal until the overlay lifts.
2. **Panel reveal**: add `reveal` and `--i` to any panel (or use `RevealPanel`). It slides 8px, unmasks top to bottom and a 1px signal scan line runs down it. CSS only, so it plays from the server HTML without waiting for hydration. Stagger in reading order: hero title 0, figures 2–5, panels 6 and up.
3. **Progress fills** (`plan-fill`): bars grow from zero 240ms after their panel resolves.
4. **Count-up** (exists): figures count up only during the boot sequence; otherwise they render final.
5. **Route change** (exists): content slides 8px and fades, 220ms.
6. **Hover**: hairline lifts to `--line-hi`; two signal corner ticks (top-left, bottom-right) slide 3px into place. Use `panel-interactive` on anything clickable that is a panel.
7. **Scroll to unlock** (Command Center bands): each band's title rises and its hairline draws as it enters the viewport, then its panels slide up and unmask in turn (`--i` staggers them by 6% of the scroll range). The hero fades to 25% as it scrolls away. Built with CSS scroll-driven animations (`animation-timeline: view()`); browsers without them fall back to the on-load reveal.
8. **Indicators glide**: the active tab underline and the rail's active bar share a Motion `layoutId` and spring to the new item.
9. **Pipeline cards**: a moved card glides to its new column (`layoutId` = client id) and its edge flashes signal once (`card-landed`, 700ms).
10. **Reduced motion**: no boot, no reveal, no count-up, no glide, a single still frame of the 3D scene. The global rule in `globals.css` plus `MotionConfig reducedMotion="user"` handle this; any new keyframe animation must be added to the reduced-motion block.

Never animate an element that has a CSS filter or blur on it. Never animate layout properties (width, height, top) except through Motion's layout system.

## 3. The 3D hero (Command Center)

Built with React Three Fiber, loaded with `next/dynamic` and `ssr: false` so the figures render first. Files: `components/command-center/hero.tsx` (wrapper), `hero-scene.tsx` (scene), `palette.ts` (colours).

| Element | Spec | Data |
|---|---|---|
| Field | ~560 instanced boxes on a 1.5-unit grid, clearing of radius 5.4 around the core, taller toward the back | Static, seeded |
| Light | One cold directional light low and in front ("lit from below"), a faint signal rim from behind, fog `0.04` | — |
| Cursor light | Signal point light sits on the surface under the cursor (monolith top or face, else the ground), 1.1 units above it; monoliths within 3.2 units rise up to 0.9. Pointer position is measured against the hero element, never `offsetX` | Pointer |
| Camera | Eases toward the cursor, max 6° yaw and 3° pitch, damping 0.045. Touch: slow auto-orbit | Pointer |
| Core | Faceted icosahedron; emissive and its light scale with MRR progress | `mrr / day-90 target`, dark until M4 |
| Ring | One arc per plan phase: done solid, current pulsing, future dashed grey. A white tick marks today | `plan` table |
| Points | One per client (Lost excluded), orbiting; colour by stage (grey prospect, dim signal proposal, signal won/building, green live). Hover shows name, stage and next action; click opens the client | `clients` |

Performance: DPR clamped to 1.5, rendering capped at 60 fps by an invalidate driver, stopped when the hero is off screen or the tab is hidden, bloom and grain dropped below 45 fps (`PerformanceMonitor`). If WebGL is missing or the scene throws, the static CSS backdrop stays and the page works.

## 4. Layout per screen

| Screen | Layout |
|---|---|
| Command Center (`/`) | The 3D scene is the centerpiece: a full-bleed hero (title and day top-left, legend top-right, a "Scroll for metrics" cue at the bottom, nothing over the middle). Below it, three bands unlock as you scroll: **Metrics** (the four figures), **Progress** (plan tracker 8 + alerts 4), **Context** (next steps 7 + activity 5). One column under 1280px |
| Pipeline | Horizontal board, 272px columns, Won/Building/Live headings in signal. Table view on its own URL |
| Client workspace | Header with facts row and quick actions, link tabs with the gliding underline, content panels in a 12-column grid |
| Sites (M3) | Dense table; status as pills (`ok`/`warn`/`danger` with words); a 30-day uptime strip per row drawn as 30 hairline cells |
| Revenue (M4) | Hero figure row like the Command Center but without 3D; MRR over time as a single signal line on hairline gridlines; build vs retainer as stacked bars in `--ink-dim` and `--signal` |
| Goals (M5) | Big +1 buttons (48px) for doors, conversations, sit-downs; each target as a bar with a 1px target marker |
| Approvals | Append-only table, newest first; diff shown in mono with `--ok` and `--danger` text markers |

## 5. Graphics language

All graphics are drawn from the same parts: hairlines, 1px signal ticks, small squares (never circles) for status, diamonds for gates and milestones, diagonal hatching for "in progress", mono labels. No illustrations, stock photos or icons fonts. Charts follow the same rules: hairline axes, no fills except one signal series, labels in mono 12px, "No data yet" rather than an empty chart.

## 6. Accessibility

Focus is always visible (1px signal outline, 2px offset). Every colour has a word. The 3D canvas is decorative (`aria-hidden`); everything it shows is available as text elsewhere. Targets are at least 44px on touch. Reduced motion is honoured everywhere.
