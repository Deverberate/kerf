# Kerf — identity

**Kerf** · *know it fits before you buy it.*
Previous working name: `DeskSpace`. Previous prior art: `RigFit` (the legacy tree in this repo).

## The name

> **kerf** /kəːf/ — the width of material removed by a saw blade.

A kerf is the few millimetres that decide whether a joint fits or doesn't. That is the whole
product: measure the clearance before the box arrives, in centimetres, in 3D. The word is short,
one syllable, unclaimed in consumer software, and gives the pitch a sentence a judge remembers.

- Wordmark in UI and exports: `KERF` (mono, tracked — reads as an instrument label).
- In prose and titles: `Kerf`.
- Tagline: **Know it fits before you buy it.**
- Sub-line: **3D desk setup & fit planner**.

Alternates that were considered (all checked against the live web, Dec 2026):

| Name | Why | Collision |
| --- | --- | --- |
| Setout | set-out = marking exact positions from a plan | heavily used: setout.nyc, setout.dev, setoutapp.com, setoutai.com |
| Deskproof | proof of fit | deskproof.app (Practical Systems), deskproofai.com |
| Fitproof | proof of fit | fitproof.in / fitproof.net |
| Deskcheck | pre-flight check for a desk | free (`deskcheck.app`), but reads as QA tooling |
| Deskplot | plot your desk to scale | free (`deskplot.app`); `.com` registered Jan 2026 |
| Millwork | cabinetry/desk woodwork | millwork.app is cabinet-design software |
| Snug | warm, consumer | Snug insurance (AU), Snug furniture |
| Dims | "check the dims" | dims.app parked on a domain marketplace |

## The mark

A square cut on the diagonal and opened by the width of the blade — two parts, one gap, a fit you
can see. Two flat shapes only, no hairlines, so it survives 16 px favicons.

| File | Use |
| --- | --- |
| `mark-kerf.svg` | on dark (accent + paper) |
| `mark-kerf-light.svg` | on light (burnt accent + ink) |
| `mark-kerf-mono.svg` | single ink, `currentColor`, kerf = background |
| `mark-kerf-inverse.svg` | two light halves with the kerf drawn in accent (dark surfaces only) |
| `lockup-horizontal.svg` | mark + `KERF`, default lockup |
| `lockup-horizontal-light.svg` | lockup for light surfaces |
| `lockup-stacked.svg` | square/avatar placements |
| `favicon-preview.svg` | mirrored copy of `public/favicon.svg` |

Geometry, if the mark ever needs rebuilding (64 grid, 45° cut, 4.5 unit kerf):

```
top-left half   M10.41 10.41 H50.41 L10.41 50.41 Z
bottom-right    M53.59 13.59 V53.59 H13.59 Z
```

Colours are the app's existing tokens — nothing new was introduced:

| Token | Dark | Light |
| --- | --- | --- |
| accent (kerf) | `#E58F3C` | `#B85D19` |
| paper / object | `#F5F4F0` | `#111214` |
| tile | `#111317` | — |

## Files outside this folder

- `public/favicon.svg`, `public/manifest.webmanifest` — installed icons and PWA name.
- `public/og-kerf.png` — 1200×630 social card, rendered from `brand/og.html`.
- `src/deskspace/brand.ts` — `APP_NAME`, `APP_WORDMARK`, `APP_TAGLINE`, `APP_SUBTITLE`,
  `APP_FILE_PREFIX`. Every in-app string reads from here, so a rename is one file plus
  `index.html` and the manifest.

## Regenerating the raster assets

```bash
# social card (Brave/Chrome headless)
"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
  --headless=new --disable-gpu --hide-scrollbars \
  --screenshot="public/og-kerf.png" --window-size=1200,630 \
  "file://$PWD/brand/og.html"
```

`brand/preview.html` is the visual spec sheet: mark on dark/paper/single ink, 16–128 px scale test,
a simulated browser tab, both lockups, and the palette. Open it in a browser to review.

## Notes

- The lockup wordmark is live `Inter` text (600, `+0.16em`). If the lockup ever ships where Inter
  isn't available, outline the text first.
- `localStorage` keys still say `deskspace.*` on purpose: renaming them would orphan layouts saved
  before the rename.
- The deployed origin (`deskspace.embarko.app`) is unchanged — update it separately if the
  subdomain moves.
