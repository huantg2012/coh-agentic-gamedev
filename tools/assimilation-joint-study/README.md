# B0-art.1b-1 · offline joint study

Feature: COH-F054 / COH-F039. Two families only: gel-flow and folded-slab.

- `geometry.ts` binds the accepted grey bodies to named local parts and evaluates body, contacts and attachments together. Reference triangle order is immutable. This is a bounded prototype binding, not a production skeleton or a six-family blend resolver.
- `render.ts` rasterizes current geometry and interpolates the corresponding reference surface for procedural albedo/roughness. Normal and depth derive from the current surface. This probe uses geometric normals, not a finished normal-detail texture. Body palettes come from the existing world material data; no per-map art branch is added.
- `timeline.ts` drives a continuous 20-second joint test, including real world displacement. Each loop advances the root; no walking-in-place disguise.
- `preview-worker.ts` calculates two current sprites sequentially. `viewer.ts` retains only current pixel buffers, requests at most 20 Hz, and stops while hidden/paused. The background is a diagnostic ground plane, not a game scene.

Serve through the existing Vite dev server and open `/docs/art/previews/assimilation-joint-bodies/`. The page starts animating automatically. Grey / reference markers / family material use the same geometry; representative Rift / Haven lighting and integer enlargement are available.

Offline reproduction, without game or browser:

```
npx tsc --noEmit -p tools/assimilation-joint-study/tsconfig.json
node --import tsx tools/assimilation-joint-study/export.mjs
```

The export checks 241 poses per family and writes keyframes, three comparison sheets, derived surface channels and a measured manifest. The volume guard excludes large numerical collapse only; it does not prove exact gel incompressibility. The sampled action is not a full animation library, game combat timing, mixed-source morph or GPU performance test. Review and limitations: `docs/qa/assimilation-joint-study-2026-10-24.md`.
