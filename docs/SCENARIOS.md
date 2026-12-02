# Scenario Fixtures

Three deterministic builds, each pinned to real manufacturer data. They are
enforced by `crates/rigfit-core/tests/verdicts.rs`; the numbers below are the
asserted values, not illustrations.

## 1 — Clean fit (`scenario_1_clean_fit_is_compatible`)

| Slot  | Part                                 | Key figure                     |
| ----- | ------------------------------------ | ------------------------------ |
| Case  | Lian Li O11 Vision                   | GPU ≤ 430 mm, cooler ≤ 174 mm  |
| Board | MSI MAG B650 Tomahawk WiFi           | ATX, AM5                       |
| CPU   | AMD Ryzen 5 7600                     | AM5, 65 W                      |
| Cooler| Noctua NH-U12S                       | 158 mm tall                    |
| Memory| G.Skill Trident Z5 32 GB             | 44 mm tall                     |
| GPU   | MSI RTX 4090 SUPRIM X                | 336 × 142 × 78 mm, 480 W       |
| PSU   | Corsair RM1000x                      | ATX, 1000 W, 160 mm deep       |

Expected: `COMPATIBLE`. Every evaluated rule passes with no warnings; `not_modelled` separately discloses slot-based GPU height and thickness boundaries.
GPU delta `−94 mm`; cooler delta `−16 mm`; estimated load `645 W` of `1000 W` (`psu_load_estimate`), manufacturer PSU recommendation `1000 W` met (`mfg_psu_requirement`).

## 2 — Tight fit (`scenario_2_tight_fit_is_a_disclaimer_not_a_tick`)

| Slot  | Part                                 | Key figure                     |
| ----- | ------------------------------------ | ------------------------------ |
| Case  | Lian Li Q58                          | GPU ≤ 320 mm, cooler ≤ 67 mm   |
| Board | ASUS ROG Strix B650E-I               | Mini-ITX, AM5                  |
| CPU   | AMD Ryzen 5 7600                     | AM5, 65 W                      |
| Cooler| Noctua NH-L9x65                      | **65 mm tall**                 |
| Memory| G.Skill Trident Z5 32 GB             | 44 mm tall                     |
| GPU   | MSI RTX 4070 Ti SUPER VENTUS 3X      | 308 × 120 × 50 mm, 285 W       |
| PSU   | Corsair SF750                        | SFX, 750 W, 100 mm deep        |

Expected: `cooler_height` reports `COMPATIBLE_WITH_DISCLAIMERS` (the single tight-fit disclaimer), while `riser_generation` runs on the assembled Q58 build's standard sandwich layout (`standard_mount_requires_riser = true`, `uses_riser = true`) and yields `INSUFFICIENT_DATA` because generic Q58 spans `Q58X3` (PCIe 3.0) and `Q58X4` (PCIe 4.0) risers against a PCIe 4.0 GPU, lifting the unpinned overall verdict to `INSUFFICIENT_DATA`.

The CPU is the AMD Ryzen 5 7600, whose package power limit AMD does not
publish. The power estimate falls back to the 65 W TDP and says so in
`power.caveats`; `psu_load_estimate` still reports a result because the fallback
is disclosed rather than invented.
Cooler delta `−2 mm` (65 mm in a 67 mm space) → `cooler_height_tight` (`RigFit`-defined 2 mm cooler warning policy),
demonstration `tight`, travel 65 mm, gap 2 mm, overshoot 0 mm, 520 ms.
GPU delta `−12 mm` → compatible (`DemoKind::Seat`). Estimated load `450 W` of `750 W` (`psu_load_estimate` passes without the retired 80% threshold); MSI's 700 W recommended PSU floor is met (`mfg_psu_requirement`, without inventing an unpublished minimum). Slot-based GPU height/thickness boundaries are reported in `not_modelled`.

The point of this fixture: a build that *works* but should never wear a green
tick. Two millimetres is the difference between a quiet machine and one that
buffets its side panel.

## 3 — Physical rejection (`scenario_3_rejection_is_exactly_sixteen_millimetres`)

Scenario 2 with the GPU replaced by the MSI RTX 4090 SUPRIM X.

Expected: `INCOMPATIBLE`.

```
GPU length   336 mm   (MSI, manufacturer page)
Case limit   320 mm   (Lian Li Q58, manual clearance table)
Difference   +16 mm
Rule         gpu_length
Reason       gpu_length_exceeds_clearance
Demonstration reject, travel 320 mm, overshoot 16 mm, shot gpu_length, 600 ms
Fix          MSI RTX 4070 Ti SUPER VENTUS 3X — 308 mm, ₹78,000 (−₹117,000)
```

Two further significant findings ride along, and the receipt orders findings by
severity and deterministic rule-priority tier: the 750 W SFX PSU violates MSI's
published 850 W minimum floor for the RTX 4090 SUPRIM X (`mfg_psu_requirement`,
blocker, `−100 W`), while the 2 mm cooler clearance remains a warning (`cooler_height`),
and `psu_load_estimate` passes cleanly at 645 W / 750 W (80% arbitrary warning
retired). Deterministic spatial-first rule priority keeps `primary_rule_id = "gpu_length"`.

## Invariant fixtures

- `socket_mismatch_is_incompatible` — Intel i5-14600K in an AM5 board.
- `conflicting_sources_downgrade_a_clean_pass` — a case with two competing
  manufacturer figures for its GPU limit uses the tighter one, sets
  `Evidence.disputed`, and cannot produce a bare `COMPATIBLE`.
- `undeclared_gpu_length_is_insufficient_not_compatible` — removing the card's
  published length yields `INSUFFICIENT_DATA`, not a pass.
- `a_declared_unknown_clearance_is_insufficient` — the A4-H2O publishes no
  maximum PSU length, so the PSU rule refuses to answer.
- `a_build_with_no_psu_cannot_claim_the_card_is_unpowered` — no PSU means no
declared 12V-2x6 output, which is missing data rather than a failure.
- `insufficient_data_outranks_a_disclaimer` — severity ordering is pinned.
- `a_cpu_without_a_package_power_limit_discloses_its_fallback` — the AMD TDP
  fallback is surfaced in the receipt.
- `delta_sign_convention_holds` — `delta = actual − limit` everywhere.
- `json_boundary_roundtrip` — the JSON payload the wasm boundary produces.
