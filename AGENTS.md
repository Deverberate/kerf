# AGENTS.md

## Project

Kerf (`src/deskspace/`, formerly DeskSpace) is the live app, built for the Embarko Student
Challenge (`embarko.ai/challenge`, deadline 31 Dec 2026). The RigFit tree
(`crates/`, `src/core/`, `src/components/bench|landing|studio`, `docs/`) is
legacy preserved code, unreachable from `src/App.tsx`.

Brand name, wordmark and tagline live in `src/deskspace/brand.ts`; the logo and spec sheet live in
`brand/`. Keep user-facing copy reading from `brand.ts` rather than hardcoding the name.

## Evaluation rule (standing instruction)

Whenever evaluating DeskSpace — UI, 3D scene, or performance changes — always
evaluate on phone and low-end devices as well as desktop:

- Mobile viewport/touch layout (≤ ~390px wide): HUD, inspector, drawers, and
  tap targets must remain usable; no desktop-only hover/appearance.
- Low-end hardware budget: mid/low Android-class CPU/GPU, capped DPR, FPS
  guardrail, lazy 3D loading, and graceful WebGL failure.
- Check bundle/perf impact (Three.js scene, textures, post-processing) against
  low-end capability before considering a change done.

Rationale: Embarko judging scores "works on phone" as part of the Work score.
