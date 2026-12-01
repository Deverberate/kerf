# RigFit Data Policy

RigFit's verdict is only as good as the numbers behind it. This document is the
rulebook the Rust catalog validator (`crates/rigfit-core/src/catalog.rs`)
enforces at `cargo test` time, and the rulebook the rules in
`crates/rigfit-core/src/rules/` obey at run time.

## 1. Every number carries provenance

Each specification is stored as a `Spec`:

```json
{
  "value": 320.0,
  "unit": "mm",
  "provenance": {
    "source_url": "https://lian-li.com/product/q58",
    "source_kind": "manufacturer_page",
    "confidence": "manufacturer",
    "verification": "source_accessed",
    "last_checked": "2026-11-30",
    "note": "Lian Li's clearance table states 320 mm for a triple-slot card."
  }
}
```

- `source_url` must be an `https://` URL for any `manufacturer` or `verified`
  value. `null` is allowed only for values this project authored itself
  (prices, and admitted unknowns) and those carry a `note` instead.
- `verification` records whether a human opened the cited document
  (`source_accessed`) and whether a second source agreed (`cross_checked`). A
  `manufacturer` or `verified` value may not be `unverified`.
- `last_checked` is the ISO date the value was last confirmed, and the validator
  rejects anything that is not ten characters long.
- URLs are never invented. If a source cannot be found, the value is declared
  `unknown` and the URL is `null`.

## 2. Confidence ladder

| Confidence     | Meaning                                                            | Carries a number |
| -------------- | ------------------------------------------------------------------ | ---------------- |
| `manufacturer` | Stated by the manufacturer on their own page or document.           | yes              |
| `verified`     | Independently checked against reliable documentation.               | yes              |
| `derived`      | Calculated from documented values, with the formula in `note`.      | yes              |
| `estimated`    | Authored approximation, disclosed in `note`. Never a measurement.   | yes              |
| `unknown`      | We looked; no reliable figure exists.                              | **no**           |

`unknown` is a value, not an absence. `Spec.value` is `null` and the validator
rejects an `unknown` spec that carries a number.

A key that is *absent* means the field is not modelled at all. A key that is
present with `value: null` means "we checked and there is no published figure".
The two are not interchangeable, which is why the catalog must still declare
every field a rule can consume.

## 3. Approximations force a disclaimer

`derived`, `estimated` and `unknown` are weak confidences. A rule that would
otherwise return `COMPATIBLE` returns `COMPATIBLE_WITH_DISCLAIMERS` when the
number behind it is weak or disputed. `unknown` goes further: a rule that needs
that number returns `INSUFFICIENT_DATA` and never performs the comparison.

Two figures are currently declared unknown rather than guessed:

- **AMD Ryzen 5 7600 `max_power_w`** — AMD publishes a 65 W default TDP but no
  single maximum package power figure. The power estimate falls back to TDP and
  says so in `caveats`.
- **Lian Li A4-H2O `psu_max_length_mm`** — Lian Li confirms SFX/SFX-L support but
  publishes no maximum body length, so `psu_length` returns `INSUFFICIENT_DATA`
  for that case instead of assuming SFX-L's 130 mm.

## 4. The four verdict states

| State                          | Meaning                                                       |
| ------------------------------ | ------------------------------------------------------------- |
| `COMPATIBLE`                   | Every rule passed on exact, sourced numbers.                   |
| `COMPATIBLE_WITH_DISCLAIMERS`  | It fits, but a real compromise exists and is named.            |
| `INSUFFICIENT_DATA`            | A constraint could not be evaluated. Never a pass.             |
| `INCOMPATIBLE`                 | A proven physical, structural or electrical failure.           |

Severity ordering is `COMPATIBLE < COMPATIBLE_WITH_DISCLAIMERS <
INSUFFICIENT_DATA < INCOMPATIBLE`, and the aggregate verdict is the worst rule.
Missing evidence therefore cannot be masked by a softer verdict, and the receipt
leads with proven failures first, then unknowns, then disclaimers
(`BuildEvaluation::primary_violation`).

## 5. Conflicts are surfaced, never resolved silently

A component may hold several `Spec` values for the same key.

- When a **limit** (case clearance) is disputed, rules use the **smallest**
  value — the most restrictive claim.
- When a **component dimension** is disputed, rules use the **largest** value —
  the most demanding claim.
- Either way the rule emits a warning naming every value and every source, sets
  `Evidence.disputed`, and the aggregate verdict cannot be a bare `COMPATIBLE`.

**Only manufacturer documents become values.** A retailer listing that disagrees
with the manufacturer is recorded as an annotation in the component's `notes`,
never promoted to a spec value, because a shop page is not evidence about the
product. Competing `Spec` entries are reserved for genuine
manufacturer-versus-manufacturer disagreements.

Example: the Lian Li O11 Vision states a 430 mm maximum GPU length on its own
product page, while some retailers list 455 mm. RigFit stores 430 mm and records
the retail claim in `notes`. The `conflicting_sources_downgrade_a_clean_pass`
test proves that when a real conflict is modelled, the verdict is downgraded
rather than quietly resolved.

## 6. Product dimensions are not installation clearance

These are separate fields and are never substituted for one another:

- `length_mm` — the physical card body, from the GPU manufacturer.
- `gpu_max_length_mm` — the case's stated maximum, which already accounts for the
  case's own obstructions.

A rule must name which one it consumes. `docs/SCENARIOS.md` records the expected
output for each fixture.

## 7. Wattage is an estimate and is labelled

Estimated system load = CPU package power + GPU board power + a fixed 100 W
platform allowance for motherboard, drives, fans and memory
(`PLATFORM_ALLOWANCE_W`).

The allowance is authored, the CPU and GPU figures are manufacturer-sourced, and
the result is returned with `PowerEstimate.is_estimate = true` plus a `caveats`
list. When an input could not be found — including a missing CPU or GPU — it is
listed in `PowerEstimate.missing`, and `psu_headroom` then returns
`INSUFFICIENT_DATA` rather than measuring headroom against a floor.

## 8. Prices are illustrative

Prices are INR figures from RigFit's own budget model, captured with a pinned USD
conversion (`fx::USD_INR_RATE`, as of 2026-11-30). They carry `estimated`
provenance, no source URL, and a note saying they are not a live quote. The
interface labels them "indicative". Prices live outside the `specs` map, so they
can never feed a clearance rule.

## 9. Tests verify reality, not expectations

`cargo test -p rigfit-core` runs natively. The scenario tests assert the numbers
the manufacturers publish: the +16 mm rejection is 336 mm (MSI SUPRIM X) against
320 mm (Lian Li Q58). No hardware value is adjusted to make a test pass; when a
value cannot be sourced it is declared unknown and the test asserts the
`INSUFFICIENT_DATA` outcome instead.
