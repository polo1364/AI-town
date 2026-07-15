# AI Town Map Editor

A browser editor for one outdoor and one indoor AI Town scene. Projects use a validated, versioned JSON format and are autosaved locally in IndexedDB.

## Local development

```powershell
npm install
npm run dev
```

Open the URL printed by Vite. Run the release checks with:

```powershell
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The Playwright suite covers the desktop editing/export workflow, the 390 x 844 mobile drawer workflow, and the deterministic 100 x 100-tile / 500-object Chromium benchmark.

## Project JSON

Import and export use the same strict `MapProject` schema. A version 1 document contains `schemaVersion: 1`, project identity and grid settings, and exactly two scenes (one `outdoor`, one `indoor`). Each scene stores tile layers, objects, spawn points, and portal links. Object and navigation coordinates are integer half-grid units. Invalid or unsupported documents are rejected before replacing, saving, or exporting the active project.

## Asset replacement contract

`src/assets/manifest.ts` is the single asset manifest. Placeholder art can be replaced without changing saved projects when every replacement keeps the same stable `id`, `category`, `sizeInHalfGrid`, `anchor`, and `defaultCollision` meaning. Update only the imported file and `src` for an art-only replacement. Do not reuse an existing ID for a different asset or change its geometry silently: projects persist asset IDs and collision/navigation behavior depends on the manifest metadata. New assets require a unique stable ID and one of the existing typed categories. Missing IDs deliberately render the labeled placeholder and are reported as validation issues.
