# B0-art.1b-1 · offline joint study

Feature: COH-F054 / COH-F039. Two families only: gel-flow and folded-slab.

2026-10-24: the approved author modules now live in `src/art/assimilation-joint/`; matching tool modules only re-export that source. Runtime integration uses `src/art/assimilation-model/joint-runtime.ts` and the real combat clock / equipped item. The offline viewer stays a manual authoring tool. Both families are integrated in reserve; the three-world lock is retained. See `docs/qa/assimilation-joint-runtime-2026-10-24.md`.

- `geometry.ts` binds the accepted grey bodies to named local parts and evaluates body, contacts and attachments together. Reference triangle order is immutable. This is a bounded prototype binding, not a production skeleton or a six-family blend resolver.
- `render.ts` rasterizes current geometry and interpolates the corresponding reference surface for procedural albedo/roughness. Normal and depth derive from the current surface. This probe uses geometric normals, not a finished normal-detail texture. Body palettes come from the existing world material data; no per-map art branch is added.
- `stages.ts` builds five discrete model checkpoints (0/25/50/75/100). The low stages retain the accepted A actor, add family anatomy and alter posture; the upper stages use the nonhuman bodies. This is not a finished continuous topology transition.
- `weapon.ts` supplies one solid hooked crowbar, attached to the evaluated grip in every checkpoint and action. It is not a screen overlay.
- `timeline.ts` exposes six independent clips: idle, walk, stop, turn, attack and settle. Each clamps at its end.
- `motion.ts` solves shared step-turn and full-body strike intent. Both feet reposition independently; planted contacts remain fixed while the trunk rotates about its own centre. Strike channels couple footwork, squat, pelvis, chest, arm and recovery. Gel wrist counter-pitch keeps the tool above the floor; slabs remain rigid within their assigned parts.
- `preview-worker.ts` calculates two current sprites sequentially. `viewer.ts` has one manual player per action, independent model selection, scrubbing, reset and speed. Only one player runs at a time. Requests are bounded to at most 20 Hz with one in flight; hidden/paused views stop computing. The background is a diagnostic ground plane, not a game scene.

Serve through the existing Vite dev server and open `/docs/art/previews/assimilation-joint-bodies/`. All players start paused and play once on demand. Grey / reference markers / family material use the same geometry; representative Rift / Haven lighting and integer enlargement are available. Changing a model preserves the selected action time and pauses that action.

Offline reproduction, without game or browser:

```
npx tsc --noEmit -p tools/assimilation-joint-study/tsconfig.json
node --import tsx tools/assimilation-joint-study/check-actions.mjs
```

The current check covers 550 frames (six actions × five levels × two families × nine samples, plus ten exact windup peaks), including finite geometry, stable reference surfaces, shared channel coverage, frame bounds, foot contact, rigid weapon length and contact-frame weapon visibility. It also checks both turn feet lifting/repositioning and strike participation of the trunk/lamp/pack. It exports `action-levels.png`, `attack-sequence.png`, `turn-sequence.png` and `action-checks.json`.

`export.mjs` aliases the current checker. The rejected 20-second sequence and one-foot pivot are removed; previous 241-pose evidence remains historical and requires its original Git revision to reproduce. These offline checks do not prove finished anatomy, full animation quality, game combat timing, mixed-source morph or GPU performance. Review and limitations: `docs/qa/assimilation-joint-study-2026-10-24.md`.
