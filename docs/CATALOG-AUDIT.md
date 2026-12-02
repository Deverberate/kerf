# Catalog Audit — 1 December 2026

This is the audit trail for the hardware data in
`crates/rigfit-core/data/catalog.json`. It records, for every number and every
categorical fact the engine uses, whether it was checked against the page the
catalog cites, what that page actually says, and what was changed as a result.

It exists so the claim "verified" means something. Nothing in this file is
inferred from memory or from another model's output: each row was read from the
live manufacturer page on the date above.

## 1. Method

For each of the 14 components:

1. Open the exact `source_url` stored in the catalog.
2. Read the figure in the manufacturer's own specification table.
3. Compare it to the stored `value`.
4. Record the outcome as **Confirmed**, **Corrected** or **Unverifiable**.
5. Update `last_checked` to the audit date for every figure that was re-read.

Verification status stays `source_accessed` rather than `cross_checked`
throughout. `cross_checked` would require a second independent document
agreeing, and for these figures the manufacturer page is the only evidence a
retailer or review site could not have copied. Claiming `cross_checked` would be
overstating what was done.

## 2. Result

Every number and categorical fact in the catalog was checked against its cited
page. The outcome:

- **No dimensional or electrical figure was wrong.** Every clearance, wattage,
  module height and connector count the engine consumes matched the source.
- **Two data errors**, both port capacities (fan headers on the two
  motherboards: 2 → 3 and 7 → 8). No rule reads fan headers yet, so no verdict
  changed — but the catalog is a claim about hardware, and it was wrong.
- **Two socket lists** stored `lga115x`, a shorthand rather than a socket name,
  and the NH-L9x65 omitted LGA1954.
- **Four unsupported claims** removed: two "ATX 3.1 / PCIe 5.1 compliant"
  statements and two note details that came from general knowledge instead of
  the cited page.
- **Two figures** are not published by the manufacturer at all and are recorded
  as `unknown` rather than filled in.

## 3. Corrections made

**1. ASUS ROG Strix B650E-I fan headers: 2 → 3.**
The internal connector list reads "1 x 4-pin CPU Fan header, 1 x 4-pin AIO Pump
header, 1 x 4-pin Chassis Fan header". Three fan-capable outputs, not two. The
port id was renamed from `b650ei-cpu-fan` to `b650ei-fan` because the old name
described a single header.

**2. MSI MAG B650 Tomahawk fan headers: 7 → 8.**
The internal IO block reads "1x CPU Fan, 1x Pump Fan, 6x System Fan". Eight, not
seven.

**3. Noctua socket lists rewritten.**
Both coolers stored `lga115x`, which is a shorthand, not a socket name, and the
NH-L9x65 was missing `lga1954`. Both now carry the exact list Noctua publishes:
`am5, am4, lga1851, lga1700, lga1954, lga1156, lga1155, lga1150, lga1151,
lga1200`. The previous shorthand would have silently failed to match a real
LGA1156/1155/1150/1151 CPU.

**4. Two unsupported claims removed.**
The SF750 and RM1000x notes asserted "ATX 3.1 / PCIe 5.1 compliant". The cited
Corsair pages do not state that. The notes now record only the cable list, which
is what those pages actually publish.

**5. Two unsupported details removed from notes.**
The Ryzen 5 7600 note claimed an "88 W package power target" and the NH-U12S
note claimed a 40 mm memory limit on AMD boards that violate a keep-out zone.
Neither appears on the cited page. Both were rewritten to say only what the
source says. This matters more than the fan-header counts: a note is still
something the receipt can show to a user.

## 4. Per-component evidence

### Lian Li Q58 — `https://lian-li.com/product/q58/`

| Figure | Recorded | Source table row | Result |
| ------ | -------- | ---------------- | ------ |
| GPU length | 320 mm | `GPU LENGTH CLEARANCE: Max 320mm` | Confirmed |
| Cooler height | 67 mm | `CPU COOLER CLEARANCE: Max 67mm` | Confirmed |
| PSU length | 160 mm | `PSU SUPPORT: SFX/SFX-L/ATX (max length 160mm)` | Confirmed |
| Board support | Mini-ITX | `MOTHERBOARD SUPPORT: Mini-ITX` | Confirmed |
| PSU forms | SFX, SFX-L, ATX | same row as above | Confirmed |
| FAN / ARGB ports | 3 / 3 | "hub that supports 3 PWM fan headers and 3 LED headers (5V 3 Pin ARGB)" | Confirmed |

The page also warns that a card near 320 mm leaves little room for the front I/O
cabling. That is already in the component notes and is the honest reason the
320 mm figure is a hard ceiling rather than a comfortable one.

### Lian Li A4-H2O — `https://lian-li.com/product/a4h2o`

| Figure | Recorded | Source table row | Result |
| ------ | -------- | ---------------- | ------ |
| GPU length | 322 mm | `GPU LENGTH CLEARANCE: Max 322mm` | Confirmed |
| Cooler height | 55 mm | `CPU COOLER CLEARANCE: Max 55mm` | Confirmed |
| Board support | Mini-ITX | `MOTHERBOARD SUPPORT: Mini-ITX` | Confirmed |
| PSU forms | SFX, SFX-L | `PSU SUPPORT: SFX, SFX-L` | Confirmed |
| PSU max length | **unknown** | No length row exists. The body text adds only "supports SFX and SFX-L power supplies". | Correctly recorded as unknown |

This is the catalog's clearest example of the policy working: a plausible number
(SFX-L is 130 mm) is available from general knowledge, and the engine refuses to
use it. `psu_length` returns `INSUFFICIENT_DATA` for this case.

### Lian Li O11 Vision — `https://lian-li.com/product/o11-vision/`

| Figure | Recorded | Source table row | Result |
| ------ | -------- | ---------------- | ------ |
| GPU length | 430 mm | `GPU LENGTH CLEARANCE: 430mm (Max.)` | Confirmed |
| Cooler height | 174 mm | `CPU COOLER HEIGHT CLEARANCE: 174mm (Max.)` | Confirmed |
| PSU length | 232 mm | `PSU SUPPORT: ATX (Under 232mm)` | Confirmed, with a boundary caveat |
| Board support | E-ATX (<280 mm), ATX, mATX, ITX | `E-ATX (Under 280mm)/ATX/Micro-ATX/Mini-ITX` | Confirmed |

**Boundary caveat.** Lian Li writes "under 232 mm"; the engine compares with
`<=`. The two readings differ only for a PSU of exactly 232 mm, and no PSU in
the catalog is that length, so no verdict changes today. The note on the spec
records the discrepancy rather than hiding it.

### AMD Ryzen 5 7600 — `https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7600.html`

| Figure | Recorded | Source table row | Result |
| ------ | -------- | ---------------- | ------ |
| TDP | 65 W | `Default TDP: 65W` | Confirmed |
| Socket | AM5 | `CPU Socket: AM5` | Confirmed |
| Max package power | **unknown** | The page publishes no package power limit. | Correctly recorded as unknown |

"Default TDP" is not a maximum. The power estimate therefore uses 65 W as a
floor and says so in `PowerEstimate.caveats`. See risk 2 below.

### Intel Core i5-14600K — `https://www.intel.com/.../intel-core-i5-processor-14600k-.../specifications.html`

| Figure | Recorded | Source table row | Result |
| ------ | -------- | ---------------- | ------ |
| Base power | 125 W | `Processor Base Power: 125 W` | Confirmed |
| Max turbo power | 181 W | `Maximum Turbo Power: 181 W` | Confirmed |
| Socket | LGA1700 | `Sockets Supported: FCLGA1700` | Confirmed |

### ASUS ROG Strix B650E-I — `https://rog.asus.com/motherboards/rog-strix/rog-strix-b650e-i-gaming-wifi-model/spec/`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Form factor | Mini-ITX | `Mini-ITX Form Factor, 6.7 inch x 6.7 inch (17 cm x 17 cm)` | Confirmed |
| Socket | AM5 | `Socket AM5 for AMD Ryzen 9000 & 8000 & 7000 Series` | Confirmed |
| DIMM slots | 2 | `2 x DIMM, Max. 96GB, DDR5` | Confirmed |
| M.2 slots | 2 | `Total supports 2 x M.2 slots` | Confirmed |
| Fan headers | **3** | 1 CPU fan + 1 AIO pump + 1 chassis fan | **Corrected from 2** |
| Addressable headers | 1 | `1 x Addressable Gen 2 header` | Confirmed |
| CPU power | 1 x 8-pin | `1 x 8-pin +12V Power connector` | Confirmed |

### MSI MAG B650 Tomahawk WiFi — `https://www.msi.com/Motherboard/MAG-B650-TOMAHAWK-WIFI/Specification`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Form factor | ATX | The form-factor row is blank; `PCB Info: ATX 243.84mm x 304.8mm` | Confirmed from PCB dimensions |
| Socket | AM5 | `Socket AM5` | Confirmed |
| DIMM slots | 4 | `4x DDR5, Maximum Memory Capacity 256GB` | Confirmed |
| M.2 slots | 3 | `3x M.2` | Confirmed |
| Fan headers | **8** | 1 CPU fan + 1 pump fan + 6 system fan | **Corrected from 7** |
| Addressable headers | 2 | `2x Addressable V2 RGB LED connector (JARGB_V2)` | Confirmed |

ATX is 305 x 244 mm and the listed PCB is 243.84 x 304.8 mm, which is the ATX
footprint expressed in inches (9.6 x 12 in). The classification is therefore
derived from the published board dimensions rather than read from a labelled
row. See risk 4.

### Noctua NH-L9x65 — `https://noctua.at/en/products/nh-l9x65/specifications`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Total height | 65 mm | `Total height: 65 mm`, `Height with fan(s): 65 mm` | Confirmed |
| Width / depth | 95 mm | `Width with fan(s): 95 mm`, `Depth: 95 mm` | Confirmed |
| Sockets | full Noctua list | `AM5, AM4, LGA1700, LGA1851, LGA1954, LGA1156, LGA1155, LGA1150, LGA1151, LGA1200` | **Corrected** |
| RAM clearance | full | "Doesn't overhang RAM or PCIe slots on ITX motherboards" | Confirmed (note says Mini-ITX) |

### Noctua NH-U12S — `https://noctua.at/en/products/nh-u12s/specifications`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Total height | 158 mm | `Total height: 158 mm` | Confirmed |
| Width | 125 mm | `Width with fan(s): 125 mm` | Confirmed |
| Sockets | full Noctua list | same list as the L9x65 | **Corrected** |
| RAM clearance | full | "Fits most tower cases and doesn't overhang RAM slots" | Confirmed |

Note that the U12S is 158 mm tall and the Q58 allows 67 mm, so this cooler can
never be offered in that case. That is correct behaviour, not a gap.

### MSI RTX 4090 SUPRIM X — `https://www.msi.com/Graphics-Card/GeForce-RTX-4090-SUPRIM-X-24G/Specification`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Dimensions | 336 x 142 x 78 mm | `336 x 142 x 78 mm` | Confirmed |
| Power | 480 W | `Silent mode: 450W / Gaming mode: 480W` | Confirmed (higher figure used) |
| PSU guidance | 1000 W | `1000W (Min. 850W)` | Confirmed |
| Connector | 16-pin | `16-pin x 1` | Confirmed |

### MSI RTX 4070 Ti SUPER VENTUS 3X — `https://www.msi.com/Graphics-Card/GeForce-RTX-4070-Ti-SUPER-16G-VENTUS-3X/Specification`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Dimensions | 308 x 120 x 50 mm | `308 x 120 x 50 mm` | Confirmed |
| Power | 285 W | `285 W` | Confirmed |
| PSU guidance | 700 W | `700 W` | Confirmed |
| Connector | 16-pin | `16-pin x 1` | Confirmed |

### G.Skill Trident Z5 — `https://www.gskill.com/faq/1502180912/DRAM-Memory`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Module height | 44 mm | `Trident Z5: 44mm (1.73in)` and `Trident Z5 RGB: 44mm (1.73in)` | Confirmed |

### Corsair SF750 — `https://www.corsair.com/us/en/explorer/diy-builder/power-supply-units/corsair-sf-series`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Wattage | 750 W | `TOTAL POWER: 750W` | Confirmed |
| Length | 100 mm | `Length: 100mm`, `Width: 125mm`, `Height: 63.5mm` | Confirmed |
| 12V-2x6 | 1 | `1x 12VHPWR (12+4 pin) cable` | Confirmed |
| PCIe 8-pin | 2 | `2x PCIe 8-pin (6+2) cable` | Confirmed |
| "ATX 3.1 compliant" | removed | Not stated on this page | **Claim removed** |

### Corsair RM1000x — `https://www.corsair.com/us/en/explorer/diy-builder/power-supply-units/corsair-rmx-series`

| Figure | Recorded | Source | Result |
| ------ | -------- | ------ | ------ |
| Wattage | 1000 W | `TOTAL POWER: 1000W` | Confirmed |
| Dimensions | 160 x 150 x 86 mm | `Length: 160mm`, `Width: 150mm`, `Height: 86mm` | Confirmed |
| PCIe 8-pin | 4 | `4x PCIe 8-pin (6+2) Cable (RM1000x)` | Confirmed |
| 12V-2x6 | 1 | `1x PCIe 12V-2x6-pin (12+4) Cable` | Confirmed |
| "ATX 3.1 compliant" | removed | Not stated on this page | **Claim removed** |

## 5. Known uncertainties

These are the open items. None of them currently changes a verdict; all of them
matter for what the product is allowed to claim.

**Risk 1 — the AMD power figure is a floor, not a ceiling.**
65 W is AMD's "default TDP". A 7600 can draw more than that under Precision Boost
before hitting its package limit, which AMD does not publish on the product page.
The engine therefore under-estimates CPU power slightly and discloses it. The
`psu_headroom` result is still useful because the GPU dominates a gaming load,
but the receipt must never present 450 W as exactly 450 W. It is already
labelled an estimate.

**Risk 2 — the 100 W platform allowance is authored.**
It is not sourced and cannot be. It is a documented assumption for motherboard,
memory, drives, fans and pump. It is disclosed in `PowerEstimate.caveats` and
`is_estimate` is always true.

**Risk 3 — the O11 Vision PSU boundary.**
"Under 232 mm" versus the engine's `<= 232`. No effect today. If a 232 mm PSU is
ever added, the engine would accept a unit Lian Li may not.

**Risk 4 — categorical facts carry no provenance.**
`attrs` (socket, form factor, support lists) are plain strings. The Tomahawk's
ATX classification is derived from published PCB dimensions rather than read
from a labelled row, and the model has nowhere to record that nuance. This is a
genuine modelling gap, not a data error. Recommendation: leave it for M2 and
note the derivation in the component notes, which is what is done today, rather
than adding machinery for a field that is trivially checkable by eye.

**Risk 5 — prices are not verified and are not verifiable.**
All 14 prices are authored estimates with no source URL. They are recorded as
`estimated`, dated 2026-11-30 (the date they were set, not the audit date), and
excluded from the audit. The FX rate (`fx::USD_INR_RATE = 88.50`) is pinned to
2026-11-30 for the same reason. Any UI that shows money must label it indicative.

**Risk 6 — retailer claims live only in notes.**
The O11 Vision note records that some retailers list 455 mm of GPU clearance.
That claim was not re-verified during this audit and is not used by any rule. It
is prose, not data.

## 6. Automated checks

Run on 1 December 2026, after the corrections above.

| Check | Command | Result |
| ----- | ------- | ------ |
| Engine and catalog tests | `cargo test -p rigfit-core` | **17 passed, 0 failed** |
| Lints | `cargo clippy -p rigfit-core --all-targets` | 0 warnings, 0 errors |
| Generated TypeScript types | `npx tsc --noEmit` | clean under `strict` + `noUncheckedIndexedAccess` |
| Browser bundle | `npm run build:wasm` | 279,212 B raw / 102,567 B gzip |
| Frontend production build | `npm run build` | type check + Vite bundle, exit 0 |

What the suite establishes, test by test:

| Test | What passing means |
| ---- | ------------------ |
| `catalog_is_internally_valid` | The validator found no policy violation: every exact value has an https citation and a verification status, every approximation has a written note, no unknown carries a number, and every field a rule reads is declared. |
| `catalog_covers_every_slot` | All seven slots have parts, nothing stores an approximation where a measurement belongs, and every price is marked estimated with a note. |
| `catalog_matches_the_audited_manifest` | The 22 figures this audit confirmed, the two corrected fan-header counts and the two admitted unknowns are still exactly as audited. An accidental edit to the data fails the build. |
| `scenario_1_clean_fit_is_compatible` | A real, fully sourced build produces `COMPATIBLE` with no warnings, GPU delta −94 mm, 645 W of 1000 W. |
| `scenario_2_tight_fit_is_a_disclaimer_not_a_tick` | A build that fits by 2 mm produces `COMPATIBLE_WITH_DISCLAIMERS` with exactly one disclaimer, and the demonstration is `tight` with a 2 mm gap. |
| `scenario_3_rejection_is_exactly_sixteen_millimetres` | The headline failure is +16.0 mm, computed as 336 mm (MSI) against 320 mm (Lian Li), not asserted from a constant. |
| `scenario_3_recommends_a_card_that_actually_fits` | The suggested replacement is found by re-evaluating the build, and it genuinely improves the verdict while costing less. |
| `undeclared_gpu_length_is_insufficient_not_compatible` | Removing a published length makes the rule return `INSUFFICIENT_DATA`, never a pass. |
| `a_declared_unknown_clearance_is_insufficient` | A case that publishes no PSU limit refuses to answer the PSU question. |
| `insufficient_data_outranks_a_disclaimer` | The severity order is pinned: missing evidence outranks a disclaimer, and a proven failure outranks both. |
| `socket_mismatch_is_incompatible` | An LGA1700 CPU in an AM5 board is a hard failure with no numeric delta. |
| `conflicting_sources_downgrade_a_clean_pass` | When two manufacturer sources disagree, both are kept, the tighter limit is used, the evidence is flagged disputed, and the verdict cannot be a bare `COMPATIBLE`. |
| `a_cpu_without_a_package_power_limit_discloses_its_fallback` | The AMD TDP fallback appears in the receipt's caveats instead of being silent. |
| `delta_sign_convention_holds` | `delta = actual − limit` everywhere, so the 3D stage and the receipt cannot disagree about direction. |
| `json_boundary_roundtrip` | The exact payload shape the wasm boundary produces is stable, including schema version and enum casing. |
| `gpu_power_connector_is_tracked` | Connector demand is matched to a specific PSU and the provider is named. |
| `a_build_with_no_psu_cannot_claim_the_card_is_unpowered` | Absent data produces `INSUFFICIENT_DATA`, not a false failure. |

**Not covered.** Nothing renders yet: there is no app entry point, so no browser
or wasm-in-browser check was run, and the sizes above are the build output only.
The engine is verified; the integration is not built.

## 7. Re-running the audit

```
cargo test -p rigfit-core              # scenario + catalog integrity + audit manifest
cargo test -p rigfit-core --features ts-export   # regenerates src/core/generated
cargo clippy -p rigfit-core --all-targets
npx tsc --noEmit
npm run build:wasm
```

When a manufacturer changes a page, update the `value`, the `note` and
`last_checked` together, then add a row to this file. A figure without a dated
row here should be treated as unverified by anyone reading the catalog.

---

## 8. M4.1a Audit Addendum — 2 December 2026 (15 Components)

This addendum records the primary-source manufacturer verification for M4.1a (`m4/component-builder` based on `23ad827`), strictly separating **Known** (sourced from the OEM page), **Explicitly Unpublished** (`unknown` / `value: null`), and **Not Yet Verified** items queued for later stages. No new compatibility rules or M4.1b model structs are implemented in M4.1a.

### 8.1 Original Cooler Master MasterBox NR200P (`case-cm-nr200p` · `MCB-NR200P-KGNN-S00`)

**Source:** `https://www.coolermaster.com/en-global/products/masterbox-nr200p.html` (HTTP 200 accessed `2026-12-02`; white SKU `MCB-NR200P-WGNN-S00`).

**Model exclusion:** Strictly the **original NR200P** (`classic-itx`, 18.25 L, horizontal or optional vertical GPU, SFX/SFX-L PSU). Distinct from **NR200P V2** and **NR200P V3**, whose internal layouts must never be mixed into this entry.

| Spec / Fact Key | Recorded Value | Source Table Text | State |
| --- | --- | --- | --- |
| `gpu_max_length_mm` | `330.0 mm` | `Clearance - GFX: L: 330mm (incl. power connector)` | Known |
| `gpu_max_height_mm` | `156.0 mm` | `Clearance - GFX: H: 156mm (incl. power connector)` | Known |
| `gpu_max_thickness_mm` | `60.0 mm` | `Clearance - GFX: W: 60mm (triple slot)` *(no connector claim)* | Known |
| `cooler_max_height_mm` | `155.0 mm` | `Clearance - CPU Cooler: 155mm (vented steel side panel)` | Known |
| `cooler_max_height_glass_mm` | `153.0 mm` | `Clearance - CPU Cooler: 153mm (tempered glass side panel)` | Known |
| `cooler_max_height_vertical_gpu_mm` | `76.0 mm` | `Clearance - CPU Cooler: 76mm (GPU in vertical position)` | Known |
| `psu_max_length_mm` | `130.0 mm` | `Clearance - PSU: 130mm` (`Power Supply Support: SFX, SFX-L`) | Known *(rejects unverified 135 mm third-party claim)* |
| `mb_support` | `mini-itx,mini-dtx` | `Mini-ITX, Mini-DTX, Max. size: 244 x 226mm` | Known |
| `expansion_slots` | `3` | `Expansion Slots: 3` | Known |
| `riser_pcie_gen` | `3.0` | `Accessories: 1x PCIe 3.0 x16 riser cable` | Known |
| Riser BIOS fallback doc | `riser_bios_gen3_required` (`true`, NR200P-only `BoolFact`) | *"only compatible for devices that support the PCI-E 3.0 specification. If you use this product with a motherboard that supports PCI-E 4.0, please enter into BIOS option and select PCI-E 3.0 before installation."* | Known (case-specific to NR200P; never generalized) |
| `price_inr` | `8,900 INR` (`estimated`) | Indicative Indian street price in RigFit's own budget model (`source_url: null`, `verification: unverified`, not manufacturer-verified) | Estimated (authored budget figure) |

### 8.2 GPU Dimension Definitions, Orientation Mapping & Provisional Status

To prepare M4.1b/M4.1c multi-axis rules without pinning unverified assumptions early:
- **Provisional Status:** All NR200P GPU dimensional comparisons (such as NR200P `330 x 156 x 60 mm` vs RTX 4090 SUPRIM X `336 x 142 x 78 mm` or RTX 4070 Ti SUPER `308 x 120 x 50 mm`) remain **provisional** until M4.1b/M4.1c formalizes axis mapping, mounting orientation (`horizontal` vs `vertical`), power-connector clearance (`GFX L`/`GFX H` incl. connector vs `GFX W`), and chassis datum measurement assumptions in `rigfit-core`.
- **GPU Body Dimensions (`gpu.length_mm`, `gpu.height_mm`, `gpu.thickness_mm`):** Manufacturer card body outer bounds along PCIe card lengthwise (`length_mm`, Z/front-to-back in horizontal desktop mount), vertical PCB+heatsink span from PCIe finger edge to top (`height_mm`, Y), and cooler shroud thickness (`thickness_mm`, X/vertical-slots). MSI's specification tables (`336 x 142 x 78 mm` and `308 x 120 x 50 mm`) report bare card body dimensions excluding flexible PCIe power cable bend clearance.
- **Horizontal Orientation (`gpu_orientation = "horizontal"`):**
  - `gpu.length_mm` compares against `case.gpu_max_length_mm` (`GFX L: 330 mm` on NR200P, explicitly connector-inclusive per Cooler Master).
  - `gpu.height_mm` compares against `case.gpu_max_height_mm` (`GFX H: 156 mm` on NR200P, explicitly connector-inclusive).
  - `gpu.thickness_mm` compares against `case.gpu_max_thickness_mm` (`GFX W: 60 mm` triple-slot on NR200P; bare card thickness vs chassis bay width).
- **Vertical Orientation (`gpu_orientation = "vertical"`, via riser):**
  - Rotates the card `+90°` around Z so GPU thickness (`thickness_mm`, X) now extends laterally toward the side panel (`60 mm` triple-slot bay limit / CPU-side trade-off limiting cooler height to `76 mm`), while `height_mm` sits vertically above the bottom bay (`GFX H: 156 mm`) and `length_mm` remains front-to-back (`GFX L: 330 mm`). Exact vertical thickness vs bottom-fan interaction remains bounded by NR200P's published `60 mm` `W` ceiling in M4.1c (and never inferred as cable-bend safety, which remains `NOT_MODELLED`).

### 8.3 MSI RTX 4090 SUPRIM X 24G (`gpu-msi-rtx-4090-suprim-x`)

**Source:** `https://www.msi.com/Graphics-Card/GeForce-RTX-4090-SUPRIM-X-24G/Specification` (checked `2026-12-01` & re-verified `2026-12-02` via search grounding).

| Spec / Attr Key | Recorded Value | Source Basis | State |
| --- | --- | --- | --- |
| `length_mm` / `height_mm` / `thickness_mm` | `336.0` / `142.0` / `78.0 mm` | `336 x 142 x 78 mm` | Known |
| `power_w` | `480.0 W` | `Silent mode: 450W / Gaming mode: 480W` | Known |
| `psu_rec_w` / `psu_min_w` | `1000.0 W` / `850.0 W` | `RECOMMENDED PSU: 1000W (Min. 850W)` | Known |
| `power_connector_label` / `power_connector` | `16-pin x 1` (`12vhpwr` ledger key) | `Power Connectors: 16-pin x 1` *(do not claim `12V-2x6` unless SKU page states it)* | Known |
| `pcie_gen` | `4.0` | `Interface: PCI Express Gen 4` | Known |

### 8.4 MSI RTX 4070 Ti SUPER 16G VENTUS 3X (`gpu-msi-rtx-4070-ti-super-ventus-3x`)

**Source:** `https://www.msi.com/Graphics-Card/GeForce-RTX-4070-Ti-SUPER-16G-VENTUS-3X/Specification` (checked `2026-12-01` & re-verified `2026-12-02`).

| Spec / Attr Key | Recorded Value | Source Basis | State |
| --- | --- | --- | --- |
| `length_mm` / `height_mm` / `thickness_mm` | `308.0` / `120.0` / `50.0 mm` | `308 x 120 x 50 mm` *(note: MSI regional Ventus 3X OC batch sheets list 52 mm on some variants; pinned SKU stays 50.0 mm)* | Known |
| `power_w` | `285.0 W` | `Power Consumption: 285 W` | Known |
| `psu_rec_w` | `700.0 W` | `Recommended PSU: 700 W` | Known |
| `psu_min_w` | **`unknown`** (`null`) | MSI's reviewed specification page lists `700 W` recommended PSU and does not provide a separate minimum figure | **Unprovided (`unknown`)** (no minimum figure invented for Check B) |
| `power_connector_label` / `pcie_gen` | `16-pin x 1` / `4.0` | `16-pin x 1`, `PCI Express Gen 4` | Known |

### 8.5 Existing Cases Dimensional Re-Audit (`Q58`, `A4-H2O`, `O11 Vision`)

Live Lian Li specification pages (`https://lian-li.com/product/q58/`, `https://lian-li.com/product/a4h2o/`, `https://lian-li.com/product/o11-vision/`) were re-read on `2026-12-02`:
- **`case-lian-li-q58`:** Confirms `gpu_max_length_mm = 320.0`, `cooler_max_height_mm = 67.0`, `psu_max_length_mm = 160.0`, `expansion_slots = 3`. Supports up to **three-slot-thick GPUs** in its vertical mounting configuration, and ships with either a **PCIe 3.0 riser** (`Q58X3` / `Q58W3`) or **PCIe 4.0 riser** (`Q58X4` / `Q58W4`) depending on exact SKU (`riser_included = true`, `riser_possible_pcie_gens = "3.0,4.0"`). Per Lian Li's official Q58 documentation, pairing the PCIe 3.0 `Q58X3`/`Q58W3` variant with PCIe 4.0 GPU/motherboard hardware can fail POST/display until the motherboard BIOS PCIEX16 slot speed is manually changed from `Auto`/`Gen 4` to `Gen 3 Mode`. **Do not convert slot-based measurements (3-slot) into invented millimetre values:** `gpu_max_height_mm` and `gpu_max_thickness_mm` remain recorded as **`unknown`** (`null`).
- **`case-lian-li-a4-h2o`:** Confirms `gpu_max_length_mm = 322.0`, `cooler_max_height_mm = 55.0`, `psu_max_length_mm = unknown`, `expansion_slots = 3` (`riser_included = true`, `riser_possible_pcie_gens = "3.0,4.0,5.0"`). Original/earlier A4-H2O SKUs and production batches shipped with **PCIe 3.0** (requiring BIOS Gen3 configuration with Gen4 hardware) and **PCIe 4.0** (16 GT/s) riser cables; current Lian Li product listings (`A4H20 X5 / A5`) include a **PCIe 5.0** riser cable (32 GT/s) which is **backward compatible** with PCIe 4.0, 3.0, and older GPUs/motherboards. Because the generic catalog entry does not pin a single SKU/revision, `riser_pcie_gen` remains omitted. Slot-based GPU support is not converted into invented mm limits: `gpu_max_height_mm` and `gpu_max_thickness_mm` remain **`unknown`** (`null`).
- **`case-lian-li-o11-vision`:** Confirms `gpu_max_length_mm = 430.0`, `cooler_max_height_mm = 174.0`, `psu_max_length_mm = 232.0`, `expansion_slots = 6+1`. O11 Vision's vertical GPU riser kit (`VG4-5-V4X` / `VG4-5-V4W`) is an **optional accessory and is not included with the base case** (`riser_included = false`). Slot counts (`6+1` / optional 4-slot kit) are never converted into invented millimetre clearances: `gpu_max_height_mm` and `gpu_max_thickness_mm` remain **`unknown`** (`null`).
- **Motherboard PCIe Gen Verified (`2026-12-02`):** `mb-asus-rog-strix-b650e-i` (`pcie_x16_gen = "5.0"` per `rog.asus.com`) and `mb-msi-mag-b650-tomahawk` (`pcie_x16_gen = "4.0"` per `msi.com`).

### 8.6 Typed `BoolFact` Schema (Implemented in M4.1b)

String booleans (`"true"` / `"false"` in `attrs`) are rejected by `Catalog::validate()`. `Component.facts` (`BTreeMap<String, BoolFact>`) pairs `Option<bool>` with `Provenance` via `check_bool_fact`:
- `Confidence::Manufacturer | Verified` requires `value: Some(bool)`, `https://` `source_url`, and non-`unverified` status.
- `Confidence::Unknown` requires `value: None` and a written explanatory `note`.
- Populated M4.1b keys:
  - `Case`: `riser_included` (`case-cm-nr200p: true`, `case-lian-li-q58: true`, `case-lian-li-a4-h2o: true`, `case-lian-li-o11-vision: false`); plus `case-cm-nr200p`-only `riser_bios_gen3_required: true` (never generalized to aftermarket risers or other cases).
  - `Motherboard`: `supports_pcie_link_downgrade` (**Unverified / `value: null`** — preserved unverified until official ASUS/MSI BIOS manual PDFs are checked).

### 8.7 Required Minimal Additions Queued (Strict `Not Yet Verified` Status)

To avoid shipping an unusable slot or dead test path in M4, the following minimal catalog additions are queued (kept **out** of `catalog.json` until verified from primary OEM pages in a pre-M4.1b/M4.2 audit commit):
1. **LGA1700 Motherboard** (`Not Yet Audited`): pairs with existing `cpu-intel-i5-14600k` (e.g., an audited Mini-ITX LGA1700 board compatible with NR200P / Q58 so M4 builder users picking `i5-14600K` have at least one valid build path).
2. **DIMM-Overhanging Air Cooler & Compliant Alternate PSU (`>= 850 W` SFX / SFX-L `<= 130 mm`)** (`Not Yet Audited`): needed so M4 users inspecting NR200P + RTX 4090 SUPRIM X (`Check B: 850 W min`) or `ram_clearance` numeric comparisons have audited non-failing alternatives beyond RM1000x (`ATX`).
3. **Cooler `155 mm` / `153 mm` Glass Context Specimen** (`Not Yet Audited`, optional): `cooler-noctua-nh-u12s` (`158 mm`) already tests steel/glass/vertical exceedance cleanly against NR200P (`155 / 153 / 76 mm`).

---

## 9. M4.1c Rule Migration & Policy Boundaries

M4.1c migrates the compatibility engine to these approved rules and product-boundary semantics without changing `ENGINE_PROTOCOL_VERSION` or TS bindings (queued for M4.1d):
- **Option A Multi-Axis GPU Clearance (`gpu_height`, `gpu_thickness`):** Evaluated in millimetres strictly when the case + selected orientation declare a verified mm model (`gpu_horiz_height_mm_modelled` / `gpu_horiz_thickness_mm_modelled` on horizontal mounts; NR200P `156 mm` / `60 mm`). Those modelling-coverage flags record `Confidence::Derived` / `SourceKind::Derived` (RigFit authored model-boundary decisions, enforced against `Manufacturer` attribution in `Catalog::validate()`). Slot-based cases (`Q58`, `A4-H2O`, `O11 Vision`) and `NR200P` vertical height/thickness emit `NotModelledDisclosure` entries in `BuildEvaluation.not_modelled` (never a 5th verdict, and never converted into fake mm limits or passing physical ticks).
- **Power Rule Split (`psu_load_estimate` & `mfg_psu_requirement`):** Retires legacy `psu_headroom` and the arbitrary 80% load warning while preserving the Ryzen 5 7600 65 W TDP fallback and 100 W platform allowance. `mfg_psu_requirement` evaluates `psu_min_w` and `psu_rec_w` independently without inventing missing minimums (e.g. RTX 4070 Ti SUPER `700 W` rec with `source_accessed` unprovided `psu_min_w`), emits `NotModelledDisclosure` when both OEM thresholds are explicitly `source_accessed` + unprovided, and returns `INSUFFICIENT_DATA` when both are `unverified`.
- **Cooler Clearance Policy:** Replaces global `TIGHT_CLEARANCE_MM = 5.0` with `COOLER_TIGHT_MARGIN_MM = 2.0` (`RigFit-defined conservative warning policy, not an OEM tolerance`) and switches limits between `cooler_max_height_mm` (`Steel`), `cooler_max_height_glass_mm` (`TemperedGlass`), and `cooler_max_height_vertical_gpu_mm` (`Vertical`).
- **Riser Topology & SKU Generation (`riser_generation`):** Separates standard-layout risers (`standard_mount_requires_riser`: `true` on sandwich `Q58` and `A4-H2O`; `false` on direct-slot `NR200P` and `O11 Vision`) from optional vertical risers (`vertical_mount_requires_riser`: `true` across all 4 cases), box inclusion (`riser_included`: `true` on `NR200P`/`Q58`/`A4-H2O`, `false` on `O11 Vision`), and active installation (`build.uses_riser`). `GpuOrientation::Horizontal` (default) vs `GpuOrientation::Vertical` selects the case's **standard** vs **optional vertical** mounting configuration slot (not a physical description of sandwich-bay PCB posture), so sandwich cases evaluate `standard_mount_requires_riser` under default builds while `NR200P` and `O11 Vision` direct horizontal installs omit the riser rule. Generic `Q58` (`riser_possible_pcie_gens = "3.0,4.0"`) and generic `A4-H2O` (`riser_possible_pcie_gens = "3.0,4.0,5.0"`) remain unpinned and never invent a SKU generation: `riser_generation` evaluates the effective PCIe link ceiling per possible variant. Under `Auto`/`Unknown` BIOS with a Gen4 GPU (or any time a possible variant falls below the configured link), `InsufficientData` is preserved cleanly; with BIOS explicitly set to `Gen3`, if motherboard downgrade support is unverified then `InsufficientData` is preserved, if verified `false` then `Incompatible`, and if verified `true` while every documented variant supports `>= Gen3` then `CompatibleWithDisclaimers` (`riser_variant_gen3_downgrade_ok`) is emitted with the PCIe 3.0 bandwidth limitation. `riser_bios_gen3_required` stays strictly `case-cm-nr200p`-specific.
- **Deterministic Aggregation & Demonstration Geometry:** Replaces raw cross-unit `delta.abs()` tie-breaking in `primary_violation()` with deterministic rule-priority tiers (spatial mm Tier 0 -> structural Tier 1 -> electrical Tier 2), fixes `DemoInput::build()` (`overshoot_mm == 0.0` on `Seat`/`Tight`; `travel_mm` stops at `actual_mm` when seated), and emits `DemoKind::Seat` for passing spatial rules (`gpu_length`, `gpu_height`, `gpu_thickness`, `cooler_height`, `psu_length`, numeric `ram_clearance`).