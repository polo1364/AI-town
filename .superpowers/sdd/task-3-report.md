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
