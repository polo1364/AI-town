# Task 3 report: purpose-generated four-direction cafe furniture

## Scope and mode

- Mode: built-in `image_gen` (platform default model; no model override available).
- Method: one four-view sheet call per furniture asset, with the existing base PNG loaded and used as a visual reference.
- Sheet order: left-to-right `0`, `90`, `180`, `270`; each view is purpose-rendered rather than a pixel rotation.
- Transparency: flat `#00ff00` chroma source, quarter-width crop, then `C:\Users\User\.codex\skills\.system\imagegen\scripts\remove_chroma_key.py --auto-key border --soft-matte --transparent-threshold 12 --opaque-threshold 220 --despill`.
- Final output: `src/assets/cafe/directions/`, 32 RGBA PNG files at 543 x 724 per image.

## Prompt set

### cafe-counter

```text
Use case: stylized-concept
Asset type: four-view game sprite sheet for cafe furniture
Input image: visual reference only for the same L-shaped cafe counter design, palette, materials, pixel-art rendering, proportions, and orthographic top-down perspective.
Primary request: Create one 4-column sprite sheet showing this exact L-shaped cafe counter rebuilt from four distinct cardinal viewpoints. Columns left to right are 0 degrees (front/south), 90 degrees (right/east), 180 degrees (back/north), 270 degrees (left/west). Each view must be a purpose-rendered view revealing the correct side/back details, never a mechanically rotated bitmap.
Style: warm handcrafted high-detail pixel art, orthographic top-down game perspective, walnut wood, brass trim, cream stone top, pastry shelf; consistent scale and lighting from upper-left.
Composition: exactly four equal square cells in one horizontal row, one complete centered object per cell, generous padding, no overlap, same baseline and scale.
Backdrop: perfectly flat uniform solid #00ff00 chroma-key background across the entire sheet, no dividers.
Constraints: no labels, numbers, arrows, text, watermark, cast shadow, contact shadow, reflection, floor plane, gradient, texture, or green in the furniture. Crisp silhouette. Preserve handedness and L shape correctly at each direction.
```

### cafe-display-case

```text
Use case: stylized-concept. Asset: four-view cafe game sprite sheet. Use the reference only to preserve the exact walnut/brass/glass pastry display case, warm detailed pixel-art palette, proportions, and orthographic top-down perspective. Create exactly four equal square cells in one horizontal row, left-to-right purpose-rendered 0/front, 90/right, 180/back, 270/left cardinal views. Rebuild from each side; do not rotate pixels. One complete centered object per cell, identical scale/baseline, generous padding. Back view must show the service/back cabinet rather than front cakes; side views show correct glass depth. Perfectly flat uniform #00ff00 background, no dividers, shadows, floor, gradients, reflections outside object, labels, text, arrows, watermark, or green in object. Crisp transparent-ready silhouettes.
```

### Remaining six calls

Each asset was a separate built-in call. The exact prompt below was used with the listed subject substitution and that asset's existing PNG as `referenced_image_paths`.

```text
Use case: stylized-concept. Asset type: four-view cafe game sprite sheet. Reference image is visual reference only. Preserve the same <SUBJECT>, warm handcrafted detailed pixel-art palette, materials, proportions, orthographic top-down game perspective, and upper-left lighting. Create exactly four equal square cells in one horizontal row, left-to-right purpose-rendered 0/front, 90/right, 180/back, 270/left cardinal views. Rebuild the object from each side and show correct side/back construction; never mechanically rotate pixels. One complete centered object per cell, identical scale and baseline, generous padding, no overlap. Perfectly flat uniform solid #00ff00 chroma-key background across entire sheet, no dividers. No labels, numbers, arrows, text, watermark, cast/contact shadows, floor plane, gradients, background texture, or green outside the object's intentional upholstery/enamel/plants. Crisp transparent-ready silhouette.
```

- `cafe-machine`: `espresso machine workstation with grinder, walnut, dark green enamel and copper`
- `cafe-sofa`: `two-seat green tufted velvet sofa with walnut frame and one ochre cushion`
- `cafe-bookshelf`: `tall walnut bookshelf with books, ceramic vases, and small trailing plants`
- `cafe-cabinet`: `low three-door walnut cafe cabinet with cream stone top, folded green cloth and jars`
- `cafe-square-table`: `ornate square walnut cafe table with cream inset top and tiny teal flower vase`
- `cafe-chair`: `single green tufted velvet dining chair with arched walnut frame and brass studs`

## Generated sheet sources

- counter: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-53031c99-16ed-48e4-be8a-c29875278340.png`
- display case: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-9a55f0a3-68a9-43d8-8abc-634f98b128fe.png`
- machine: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-dea1e021-09dc-4fe2-857b-d1c25576b3e1.png`
- sofa: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-3933ffae-aedf-4fe9-bbc1-e4f942b267c4.png`
- bookshelf: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-b391615e-71a4-448c-868f-5f9ed3863709.png`
- cabinet: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-620d81f7-e34f-4e5b-a6b5-8198e250b789.png`
- square table: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-2323e8ca-b22c-4e03-935b-a4f6ad8c964a.png`
- chair: `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-2884aaa3-d910-4e45-b9b5-40ddab3562eb.png`

## Validation and visual inspection

- Automated PNG validation: 32/32 are `RGBA`, all four corners have alpha 0, all have non-empty alpha bounding boxes, and non-transparent coverage is 14.1% to 53.8%.
- Counter: front pastry shelf and back cabinetry differ correctly; side views preserve the L handedness.
- Chair: front tufting, narrow side profile, and plain upholstered back are distinct.
- Sofa: front tufting/cushion, narrow arms, and plain framed back are distinct. A disconnected neighboring-cell fragment at the far left of `cafe-sofa-90.png` was cleared after chroma removal without touching the intended sofa.
- Bookshelf: decorated shelf front, narrow wooden sides, and full wooden back are distinct.
- Symmetric assets were not generated or given direction maps.

## TDD and verification

- RED: `npm test -- src/assets/manifest.test.ts` failed 3 tests because direction maps and `getAssetSource` did not exist.
- GREEN: focused manifest test passed 4/4 after the minimal manifest integration.
- Build: `npm run build` exited 0; Vite emitted only the existing chunk-size warning.

## Commit

- Intended commit: `feat: add four-direction cafe furniture`

## Review correction (2026-07-15)

### Rejection addressed

- Regenerated all five affected sheets: counter, display case, machine, cabinet, and sofa.
- Replaced 20 directional PNGs. No genuine object pixels were erased to hide clipping.
- Removed all neighboring-cell fragments by extracting complete per-view alpha groups from the regenerated sheets.
- Used one common scale factor per asset and centered every complete view into a 543 x 724 canvas. This keeps sofa front, sides, and back at the same real-world scale while allowing naturally narrower side views.
- Strengthened the manifest test so the IDs discovered from `assets.filter(asset => asset.directionalSources !== undefined)` must exactly equal the eight-ID allowlist; every other asset is explicitly asserted to have no direction map.

### Correction prompt and generated outputs

The following exact prompt was issued once per affected asset through built-in `image_gen`, with `<SUBJECT>` replaced by the per-asset subject below and the matching existing base PNG supplied as the reference image:

```text
Use case: stylized-concept.
Asset type: corrected four-view cafe game sprite sheet.
Reference image: visual reference only; preserve the same <SUBJECT>, warm handcrafted detailed pixel art, materials, proportions, orthographic top-down game perspective, and upper-left lighting.
Create exactly four equal rectangular panels in one horizontal row. Panel order left-to-right: 0/front, 90/right, 180/back, 270/left. Each is a separately rebuilt cardinal view, never a rotated bitmap.
STRICT LAYOUT: center exactly one complete object inside each panel. Every object, including all protrusions and accessories, must stay inside the middle 70% safe zone of its panel with at least 15% blank green margin on all four sides. Use broad uninterrupted green gutters at every quarter boundary. Nothing may cross or touch a panel boundary. Keep front, side, back, and opposite side at consistent real-world scale; side views may be narrower naturally, but equal height and visual scale. Do not enlarge the front view.
Backdrop: perfectly flat uniform solid #ff00ff chroma-key background across the whole sheet, no panel lines.
Constraints: crisp complete silhouettes; no crop, no clipping, no neighboring fragments, no labels, numbers, arrows, text, watermark, cast/contact shadows, floor, gradient, texture, or magenta anywhere in the objects.
```

| Asset | Subject substitution | Built-in output |
| --- | --- | --- |
| counter | L-shaped cafe counter, walnut cabinetry, brass trim, cream stone top, pastry shelf | `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-f4cdd80b-17cf-4dea-ab9c-6c5b1d2798d0.png` |
| display case | walnut and brass glass pastry display case | `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-4a5a4b97-d6c0-481a-8e4b-6cd5ddf3030b.png` |
| machine | espresso machine workstation with separate grinder, walnut, dark green enamel and copper | `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-97749cd4-c756-44d8-b988-04b02599aa70.png` |
| cabinet | low three-door walnut cafe cabinet with cream stone top, folded green cloth and jars | `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-f867a219-41f6-4ebe-8647-e09ee04996d7.png` |
| sofa | two-seat green tufted velvet sofa with walnut frame and one ochre cushion | `C:\Users\User\.codex\generated_images\019f6631-a79f-7822-a1e6-ee0eb692ed5d\exec-cfcca61b-4409-4ffa-8049-1b1f3143c0ae.png` |

The skill-required chroma helper was run against each full sheet with `--auto-key border --soft-matte --transparent-threshold 12 --opaque-threshold 220 --despill`. Complete per-view alpha groups were then safely cropped and placed into the final fixed canvas. Machine's detached grinder was deliberately grouped with its matching machine view before cropping.

### Final alpha margin data

Margins are `(left, top, right, bottom)` in pixels. The automated gate requires RGBA, transparent corners, a non-empty alpha bbox, and at least 20 px on every edge; the observed global minimum is 39 px.

| Asset | 0 | 90 | 180 | 270 |
| --- | --- | --- | --- | --- |
| counter | 50,372,50,74 | 195,370,195,74 | 51,442,51,74 | 197,369,198,74 |
| display case | 61,298,62,74 | 162,298,162,74 | 65,298,65,74 | 163,298,163,74 |
| machine | 50,313,50,74 | 103,326,103,74 | 60,340,61,74 | 106,326,106,74 |
| cabinet | 50,348,50,74 | 191,342,191,74 | 78,350,78,74 | 181,342,181,74 |
| sofa | 50,341,50,74 | 177,331,178,74 | 69,394,69,74 | 178,332,179,74 |

The same gate passed all 32 direction PNGs; unaffected assets also retain at least 39 px on all edges.

### Original-size visual review

All 20 regenerated final PNGs were opened with `view_image` at original resolution.

- Counter: all four complete, centered, no edge contact; L-handedness and front/back details remain distinct.
- Display case: front, narrow right, service back, and narrow left are complete; no fragments remain.
- Machine: all four complete including grinder and projecting handles; no crop at any edge and no adjacent view fragments.
- Cabinet: complete front/back and both narrow sides; jars and folded cloth stay attached to the correct view.
- Sofa: front and back widths are consistent; both side views share the same height/scale; no right-edge crop or neighboring fragment.

### Correction verification

- Manifest test sensitivity RED: temporarily assigning a direction map to `cafe-round-table` caused the exact-ID allowlist assertion to fail with the unexpected ninth ID; the temporary production change was immediately reverted.
- `python` alpha/margin gate: `32/32 passed; global minimum margin=39px`.
- `npm test -- src/assets/manifest.test.ts`: 4/4 passed.
- `npm run build`: exit 0; only the existing Vite chunk-size warning was emitted.

### Follow-up commit

- Intended commit: `fix: correct directional furniture sprite margins`
