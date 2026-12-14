# The Engine: Part B, assets to generate with Higgsfield

Save every final file under `public/theme/` in the repo with the exact name given. Everything is optional for the code (A12 fallbacks), so you can generate in any order. Costs vary by model; run `estimate_image_cost` or `get_cost: true` first if you want a price. **Get the owner's yes on the estimated cost before generating anything.**

Style anchor for every image prompt (already included in each prompt below): deep warm black background, amber and soft gold light, ember underglow, faint violet shadow tint, cinematic, restrained, premium, no text, no logos.

Tip: generate B1 first and pass it as a reference image (`medias: [{ role: "image_references", value: <job_id> }]`) to B2–B6, so everything shares one look.

## B1. Core concept art (feeds the 3D model) → `public/theme/core-concept.png`

Model auto (GPT Image 2.6), aspect 1:1, resolution 2k, quality high, background opaque. Generate 4 variants (count: 4), pick one.

> Product render of an original sculptural object on a pure black background: an open spherical cage made of seven thin curved ribs of dark aged brass, like the bones of an armillary sphere but asymmetric and organic, the ribs flowing from a heavier base ring at the bottom and tapering to fine points at the top, leaving the centre completely empty and hollow. Matte dark bronze with polished edges catching thin lines of warm amber light, subtle engraved hairline grooves along each rib. Three-quarter view from slightly above, single warm rim light from behind, soft ember glow from below, nothing inside the cage. Studio product photography, sharp focus, no text, no logos, no glowing sphere, no background elements.

Then make two more views of the chosen variant for better geometry. Model auto, reference = chosen B1 job:

> Same object, exact same design and materials, seen straight from the front at eye level, plain black background, even soft light, no glow inside.

> Same object, exact same design and materials, seen from directly above, plain black background, even soft light.

## B2. Core shell 3D model → `public/theme/core-shell.glb`

Model `hyper3d_rodin_v2_5_image_to_3d`, medias = the three B1 images (role `image_references`, chosen variant first), tier: "Gen-2.5-Medium", material: "PBR", quality_mesh_option: "18K Quad", high_pack: false.

Why these settings: the shell is viewed at small size behind bloom, so 18K quads is plenty, and PBR gives the brass metal/roughness maps the code relies on. Alternative if the result is messy: `tripo_h3_1_multiview_to_3d` with face_limit: 20000, texture_quality: "standard".

After download, compress (in the repo folder):

```
npx @gltf-transform/cli optimize core-shell.raw.glb public/theme/core-shell.glb \
  --compress meshopt --texture-compress webp --texture-size 1024
```

Check: file ≤ 1.5 MB, centred at origin, roughly 3.2 units across (the code scales it, but say so in the PR if it is off). The hollow centre must be open: if the model filled it, regenerate B1 with "the centre is empty" stressed.

## B3. Panel icons (7) → `public/theme/icons/<key>.svg`

Model `recraft_v4_1`, model_type: "vector", aspect 1:1, colors: ["#F5A623"], background_color: "#060505". One generation per icon. After download, remove the background rect and replace every fill/stroke colour with `currentColor` so CSS can recolour them.

Shared prefix for every icon:

> Minimal line icon, single 1.5px stroke weight, geometric, rounded joins, no fill, centred with generous padding, one colour, technical and elegant, consistent with a premium dark dashboard icon set.

| File | Prompt suffix |
|---|---|
| plan.svg | A circle divided into three arcs with a small diamond marker on the third arc. |
| revenue.svg | A small glowing core inside an open ring with an upward arc around it, suggesting energy rising. |
| today.svg | A sun-like dot with a single short line pointing right into an arrow tip, suggesting the next step. |
| pipeline.svg | Four stacked horizontal bars narrowing from top to bottom like a funnel, with a dot falling between them. |
| outreach.svg | A doorway outline with three small arcs radiating outward from it. |
| builds.svg | A square frame with a diagonal line of three ascending blocks inside, like a structure being assembled. |
| health.svg | A small shield outline with a single pulse line across its middle. |

## B4. Empty-state spot illustrations (6) → `public/theme/empty/<key>.webp`

Model auto, aspect 4:3, resolution 1k, background transparent, output webp. Shown at 160px, 70% opacity, above each panel's empty-state text.

Shared prefix:

> Small, quiet spot illustration in fine amber and soft gold linework on a transparent background, holographic schematic style, thin glowing lines, a few tiny particles, lots of empty space, no text, no people, no logos.

| File | Prompt suffix |
|---|---|
| revenue.webp | A dim empty reactor ring waiting to be lit, one faint spark at its centre. |
| today.webp | A single open doorway line drawing with a path of three dots leading away from it. |
| pipeline.webp | An empty funnel made of floating horizontal lines, one particle hovering above it. |
| outreach.webp | A street of simple shopfront outlines, one door with a faint amber glow. |
| builds.webp | A wireframe scaffold of a webpage layout, half drawn. |
| health.webp | A flat pulse line with one small steady heartbeat bump. |

## B5. Textures → `public/theme/`

| File | Model and settings | Prompt |
|---|---|---|
| grain.png | auto, 1:1, 1k, opaque | Seamless tileable fine film grain texture, neutral mid grey, very subtle uniform noise, no pattern, no vignette, no features. Flat. |
| core-halo.png | auto, 1:1, 1k, background transparent | A soft radial glow of warm gold light fading smoothly to fully transparent at the edges, slightly brighter hot core, faint ember outer ring, no hard edges, no rays, no lens flare, centred. |
| matcap-basalt.png | auto, 1:1, 1k, opaque | Matcap sphere material ball, a perfect sphere filling the frame on black, rough dark basalt stone, almost black with very faint warm amber reflection from below and a thin cool grey rim from the top left. Even, studio, no background details. |
| matcap-brass.png | auto, 1:1, 1k, opaque | Matcap sphere material ball, a perfect sphere filling the frame on black, dark aged brass metal, deep bronze with a sharp warm amber highlight and a soft ember reflection from below. Even, studio. |
| panel-sheen.webp | auto, 16:9, 2k, opaque | Extremely subtle abstract texture for a frosted glass panel: smoked dark amber glass with faint soft caustic light patterns and a very gentle diagonal brushed grain, nearly black, low contrast, no objects, no text. |

`matcap-basalt.png` is used by the floor monoliths on perf tier low (a MeshMatcapMaterial costs far less than lit materials). `matcap-brass.png` is the shell's fallback material on low tier. `panel-sheen.webp` sits inside `.glass` at 5% opacity, `background-size: cover`.

## B6. Hero fallback and login backdrop → `public/theme/`

| File | Model and settings | Prompt |
|---|---|---|
| hero-fallback.webp | soul_cinematic, 21:9, 2k | A vast dark underground chamber seen from a low angle, a field of short black basalt columns fading into deep fog, a faint violet haze in the far darkness, at the centre a hollow cage of dark brass ribs surrounding a softly glowing gold orb, thin spiralling streams of golden particles flowing into it, warm ember light from below. Cinematic, restrained, mostly black, centred composition with empty space at the top corners. No text, no people. |
| login-backdrop.webp | soul_cinematic, 16:9, 2k, reference = hero-fallback.webp | Same chamber, the orb dim and dormant, barely glowing, the fog thicker, almost entirely black, a single thin amber line of light on the floor. No text, no people. |

Export both as WebP at quality 78, max width 2560, and keep each under 350 KB.

## B7. Checklist

| # | File | Made with | Done |
|---|---|---|---|
| B1 | core-concept.png (+2 views) | GPT Image 2.6 | ○ |
| B2 | core-shell.glb | Rodin Gen-2.5 image-to-3D, then gltf-transform | ○ |
| B3 | icons/*.svg ×7 | Recraft V4.1 vector | ○ |
| B4 | empty/*.webp ×6 | GPT Image 2.6 | ○ |
| B5 | grain.png, core-halo.png, matcap-basalt.png, matcap-brass.png, panel-sheen.webp | GPT Image 2.6 | ○ |
| B6 | hero-fallback.webp, login-backdrop.webp | Soul Cinema | ○ |
