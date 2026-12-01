# M3.3 (Revised) — The Persistent 3D Construction Bench: Design Brief

- **Status:** Planning & specification only (no implementation in this checkpoint).
- **Branch baseline:** `m3/design-system` at approved M3.2 commit `4f69940`.
- **Archived provisional M3.3 work:** Preserved untouched on local-only branch `archive/m3-3-selection-wip` (`023c844`), not merged or pushed.
- **Provisional hero case:** Original **Cooler Master MasterBox NR200P** (`MCB-NR200P-KGNN-S00`) — explicitly distinct from NR200P V2 and NR200P V3 (subject to catalog audit & geometry validation before M4).
- **Regression / reference cases retained:** **Lian Li Q58** (verified 2 mm cooler tight-fit warning) and **Lian Li A4-H2O** (`INSUFFICIENT_DATA` unknown PSU length).

---

## 1. Product Thesis & Non-Goals

> **"RigFit doesn't help you choose parts for a PC. It lets you construct a PC and proves whether your construction works."**
>
> - **The 3D workshop is the product.**
> - **Compatibility is the physics of the workshop.**
> - **The WHY receipt is how it earns trust.**

Nothing in the interface may contradict that thesis. Compatibility is not a separate report tab or post-hoc form validation—it is the physical and logical behaviour of the construction bench itself, backed by audited manufacturer receipts.

### Non-Goals
- **No separate `Build / Fit / Why` dashboard pages.** The bench, fit overlay, tray, and anchored WHY drawer operate as layers inside one persistent workspace.
- **No ecommerce catalogue or storefront mechanics.** No affiliate checkout links, retailer price scraping, or speculative live pricing; INR figures remain explicitly `indicative`.
- **No photorealistic game lighting or decorative RGB.** Engineering clarity over visual spectacle.
- **No TypeScript or Three.js compatibility calculations.** Rust (`rigfit-core`) remains the single authority for every verdict, delta, collision boundary, and fix.
- **No fabricated specs or silent guesses.** Unknown or unverified dimensions remain `INSUFFICIENT_DATA` (`not verified`), and unmodelled constraints are stated explicitly as *Not modelled*.

---

## 2. Preserving Provisional M3.3 Components (Salvage Map)

The provisional M3.3 components preserved on `archive/m3-3-selection-wip` (`023c844`) are **not discarded**; they stop being standalone catalog pages and become the **Component Tray** and **Anchored WHY Evidence Drawer** around the persistent 3D bench:

| Archived Provisional Component (`archive/m3-3-selection-wip`) | Target Role in Bench Architecture |
| --- | --- |
| `CategoryRail.tsx` | **Slot Selector Strip** inside the Component Tray (7 slots: `CPU`, `Motherboard`, `Memory`, `GPU`, `Cooler`, `PSU`, `Case`), displaying selected, populated, and empty states. |
| `ControlsBar.tsx` | **Tray Search, Verdict Filter & Sort Strip** (preserving `44px` minimum mobile touch targets and keeping incompatible parts visible). |
| `ProductCard.tsx` + `ProductCarousel.tsx` | **Tray Physical Object Cards** in a horizontal snap-scroll track (`272–296px`), displaying trial engine verdicts directly at the foot of the bench. |
| `HardwareSchematic.tsx` | Lightweight CAD vector icons for tray cards, empty-bay legends, and the first-class **2D Blueprint fallback**. |
| `ProductDetailPanel.tsx` (+ existing `DimensionDiagram.tsx`, `WhyReceipt.tsx`, `DataSheet.tsx`, `Disclosures.tsx`) | Core building blocks of the **Anchored WHY Evidence Drawer** (`Verdict`, spatial/logical findings, 2D rulers, provenance citations, and verified `Fix` swaps). |

---

## 3. Persistent Bench Composition & Responsive Wireframes

There is **one continuous workspace** uniting three synchronized surfaces:
1. **Persistent Construction Bench (3D Canvas + Documented Clearance Envelope):** Centered on the active chassis. Instead of waiting for an unlicensed full-case OEM CAD mesh, the bench renders the case's **documented clearance envelope** as a labelled 3D wireframe with seated component geometry inside it.
2. **Always-Available Fit Geometry Overlay (HUD Layer):** Toggleable/contextual 3D dimension lines, contact planes, hatched overshoot volumes, and logical/electrical port nodes driven strictly by Rust outputs.
3. **Component Tray (Docked) & Anchored WHY Evidence Drawer:** Integrated directly into the bench so picking, probing, colliding, and reading manufacturer proof happen without leaving the assembly.

### 3.1 Layers, Not Pages
| Layer | Trigger | Visual & Functional Effect |
| --- | --- | --- |
| **Build** | Default workspace state | Documented chassis envelope, seated components, empty bay wireframes, and 7-slot Component Tray. |
| **Fit** | Always-available toggle (`Fit: ON/OFF`), slot hover/focus, or hold `Space` | Projects 3D measurement lines, context-dependent bay limit planes (e.g., `330 mm` GPU GFX L; `155 mm` steel / `153 mm` glass / `76 mm` vertical GPU cooler ceiling), signed deltas, and rule-specific tight-clearance zones onto the bench. |
| **Why** | Click a 3D pin, verdict pill, or rule row | Opens/focuses the Anchored WHY Evidence Drawer at that exact `rule_id` without closing the bench or losing camera pose. |

### 3.2 Desktop (`>= 1280px`) — Tri-Surface Persistent Bench
```text
+---------------------------------------------------------------------------------------------------+
| [RIGFIT]  Bench: MasterBox NR200P  |  [Verdict Pill: Engine-Computed]            | [Fit: ON]     |
|           Goal: Compact 1440p      |  ₹2,84,200 INDICATIVE · Est. Load | PSU Min | [2D] [Reset]  |
+-------------------------------------------------------------------+-------------------------------+
|                                                                   | ANCHORED WHY EVIDENCE DRAWER  |
|   3D CONSTRUCTION BENCH + ALWAYS-AVAILABLE FIT OVERLAY            | (360px docked right rail)     |
|                                                                   |                               |
|     [Shot: GPU Bay]   [Panel: Steel (155) | Glass (153)]          | 01 VERDICT (from Rust)        |
|     [Mount: Horizontal | Vertical (76mm Cooler)]                  | 02 PRIMARY PROOF (Spatial)    |
|                                                                   |    gpu_length (provisional)   |
|       +-----------------------------------------------+           |    [2D DimensionDiagram]      |
|       |   NR200P Envelope (active config limits)      |           |                               |
|       |   +---------------------------+///////+       |           | 03 SPATIAL FINDINGS           |
|       |   | 4090 SUPRIM Proxy         | +Δ mm | <-Pin |           |    - gpu_length (provisional) |
|       |   +---------------------------+///////+       |           |    - gpu_thickness (provis.)  |
|       |   |<------ 336 mm body ------>|       |       |           | 04 LOGICAL / ELECTRICAL       |
|       +-----------------------------------------------+           |    - load vs PSU (estimate)   |
|                                                                   |    - mfg PSU min (850W/1000W) |
|   [Logical Port Nodes: AM5 Socket ✓ | 16-pin ✓ | Riser: N/A]      |    - gpu_power (16-pin × 1)   |
+-------------------------------------------------------------------+ 05 VERIFIED FIXES             |
| COMPONENT TRAY (Docked Bottom)                                    |    -> 4070 Ti SUPER (provis.) |
| [01 CPU ✓] [02 MB ✓] [03 RAM ✓] [04 GPU ✕] [05 CLR ○] [PSU] [CASE]| 06 PROVENANCE & NOT MODELLED  |
| [Search GPU…] [Filter: All | Fits | Warn | Fail | Unknown] [Sort] |    coolermaster.com · msi.com |
| [Card: 4090 (PROVIS.)] [Card: 4070 Ti (PROVIS.)] [Card: Ref]      |    Not modelled: cable bend   |
+-------------------------------------------------------------------+-------------------------------+
```

### 3.3 Tablet (`640px – 1279px`) — Full-Width Bench + Slide-Over WHY Drawer
```text
+-----------------------------------------------------------------------+
| [RIGFIT]  NR200P  |  [Verdict: Engine-Computed]  | [Fit] [WHY Drawer] |
+-----------------------------------------------------------------------+
|  3D CONSTRUCTION BENCH + FIT OVERLAY (~52dvh, full width)             |
|  - Tap 3D pin or bay -> updates Fit Overlay & opens WHY slide-over    |
+-----------------------------------------------------------------------+
|  COMPONENT TRAY (Horizontal Category Strip + Controls + Card Track)   |
|  [CPU ✓] [MB ✓] [RAM ✓] [GPU ✕] [CLR ○] ->                            |
|  [Card: 4090 (PROVIS.)] [Card: 4070 Ti (PROVIS.)] ->                  |
+-----------------------------------------------------------------------+
  * WHY Drawer slides over from the right (360px) without unmounting the 3D canvas.
```

### 3.4 Mobile (`< 640px`, e.g. `390 × 844`) — Adaptive Bench / 2D Blueprint + Bottom Tray + WHY Sheet
```text
+---------------------------------------+
| [RIGFIT]     [Verdict: Engine-Driven] |
| [Fit: ON]  [WHY Drawer] [2D Blueprint]|
+---------------------------------------+
|  BENCH VIEWPORT (~38dvh)              |
|  - Adaptive 3D (DPR<=1.5, on-demand)  |
|    OR 2D CAD Elevation Blueprint      |
|  - Single active pin / delta callout  |
+---------------------------------------+
|  COMPONENT TRAY (44px+ touch targets) |
|  [01 CPU ✓] [02 MB ✓] [04 GPU ✕] ->   |
|  [Search…]  [Verdict Filter Chips]    |
|  [Card: 272px snap] [Peek next card]  |
+---------------------------------------+
  * Tapping [WHY Drawer] or a 3D pin opens the Anchored WHY Bottom Sheet (~65dvh, single scroll)
    with 2D DimensionDiagram rulers, findings, sources, and Fix buttons. Zero outer overflow.
```

---

## 4. Component Tray & Interaction Grammar

### Component Tray Rules
- Always displays all 7 categories (`CPU`, `Motherboard`, `Memory`, `GPU`, `Cooler`, `PSU`, `Case`).
- Selecting a category frames the 3D camera (`DemonstrationSpec.shot` / bay shot), highlights the target bay envelope, and opens that slot's candidate cards.
- **Incompatible and unknown-data cards are never hidden by default.** A rejected card with its signed millimeter delta or electrical fault is RigFit's highest-value proof.
- Trial evaluations for tray cards are computed by Rust WASM per category on tray open (never per animation frame).

### Six-Verb Interaction Grammar
| Verb | Input | Engine Interaction | Visual & Spatial Behaviour |
| --- | --- | --- | --- |
| **Pick** | Hover / focus / tap candidate in Tray | Trial `evaluate({ ...build, [slot]: candidateId })` | Card highlights; bench spawns a translucent **Ghost Preview** at the slot's `anchor_id`. |
| **Approach** | Pointer near bay / preview active | Reads bay limit from evaluation | Relevant envelope face illuminates with its published limit (e.g., `330 mm`) and tentative signed delta. |
| **Place / Carry** | Click *"Place"* / tap-to-commit / drop | Commits `BuildRequest` state; runs full `evaluate()` | Triggers `DemonstrationSpec` motion (`300–600 ms`) along `Axis::X \| Y \| Z`. |
| **Collide** | Spatial rule returns `INCOMPATIBLE` | Reads `travel_mm`, `overshoot_mm`, `contact_surface` | Part halts at physical limit; protruding geometry renders red hatched overshoot (`delta_mm > 0` / `overshoot_mm > 0`) with an anchored red pin. **Never snaps back or disappears.** |
| **Seat** | Rule returns `COMPATIBLE` or `COMPATIBLE_WITH_DISCLAIMERS` | Reads `gap_mm`, `kind` (`seat` vs `tight`), `outcome` | Part seats at datum; renders quiet graphite/green if `COMPATIBLE`, or amber tolerance bracket when Rust emits a rule-specific tight-clearance disclaimer. |
| **Inspect** | Click 3D pin, part, or WHY row | Selects `rule_id` + `anchor_id` | Anchored WHY Drawer scrolls/opens to that rule's `2D DimensionDiagram`, findings, sources, and verified `Fix` swaps. |

*Keyboard & Touch Parity:* Drag-and-drop is optional desktop enhancement only. Every action works via `Tab`, Arrow keys, `Enter`/`Space`, and single/double tap (`>= 44px` targets).

---

## 5. Component Lifecycle & Compatibility State Model

### Bench Lifecycle States
1. **`EMPTY_BAY`:** Dashed neutral wireframe socket + anchor reticle + limit boundary (when published).
2. **`GHOST_PREVIEW`:** Translucent blueprint silhouette (`opacity: 0.45`) with live tentative Fit Overlay delta.
3. **`IN_TRANSIT`:** Deterministic `300–600 ms` slide along `Axis` (`0 ms` / instant pose under `prefers-reduced-motion`).
4. **`TERMINAL_POSE`:** `SEATED`, `TIGHT`, `REJECTED_COLLISION`, `LOGICAL_FAULT`, or `UNVERIFIED`.

### Visual State Matrix (4 Engine Verdicts + Separate `NOT_MODELLED` Boundary)
`NOT_MODELLED` is **not** a fifth engine `Verdict`—it is strictly separated from the four Rust verdicts (`COMPATIBLE`, `COMPATIBLE_WITH_DISCLAIMERS`, `INSUFFICIENT_DATA`, `INCOMPATIBLE`) and indicates an unmodelled product constraint rather than a verified pass, warning, or failure:

| State | Token & Glyph | 3D Bench & Overlay Behaviour | Meaning & Rules |
| --- | --- | --- | --- |
| **`COMPATIBLE`** *(Engine Verdict)* | Green (`#5ec79a`) / neutral ink + `Check` | Solid seated mesh; brief green confirmation pulse on placement, quiet graphite at rest. | Every checked rule passed on sourced numbers. |
| **`COMPATIBLE_WITH_DISCLAIMERS`** *(Engine Verdict)* | Amber (`#e0b354`) + `AlertTriangle` | Seated mesh + amber gap bracket (e.g., `Q58` 2 mm cooler clearance) or amber configuration/estimate badge (`riser_generation`, disclosed power estimates). | Works physically/logically, but a real compromise or BIOS/estimate condition exists. |
| **`INCOMPATIBLE`** *(Engine Verdict)* | Red (`#eb7366`) + `XOctagon` | **Spatial:** Stops at limit with red hatched overshoot volume. **Logical/Electrical:** Sits in bay with a red fault halo on the mismatched socket/form-factor/power port—never simulated as a physical wall collision. | Proven physical, logical, or electrical failure. |
| **`INSUFFICIENT_DATA`** *(Engine Verdict)* | Cool Slate Grey (`#8ca8c7`) + `HelpCircle` | Desaturated grey dashed proxy + `?` pin (`Measurement unavailable`). Never wears a green tick or solid seat. | Required spec was looked for and is `unknown` / unpublished (e.g., A4-H2O `psu_max_length_mm`). |
| **`NOT_MODELLED`** *(Separate Product Boundary)* | Faint Hairline (`#3c4652`) + boundary bracket | Unshaded faint hairline boundary brackets around unmodelled regions (never green, amber, red, or grey-unknown proxy fill) + explicit drawer line: *"Not modelled — check physically."* | Unmodelled physical constraint (e.g., dynamic GPU 16-pin cable bend radius, airflow turbulence, AIO tube routing). **Never** a verified pass, warning, or failure. |

---

## 6. Two Truth Layers: Spatial vs Logical / Electrical

| Truth Layer | Checks (`rigfit-core` Existing vs Proposed M4+) | Bench & Fit Overlay Representation | WHY Drawer Representation |
| --- | --- | --- | --- |
| **SPATIAL** *(Physical Geometry, `Unit::Mm`)* | **Existing:** `gpu_length`, `cooler_height`, `psu_length`, `ram_clearance`.<br>**Proposed M4+:** `gpu_thickness`, `gpu_height`, panel-mode cooler limit (`steel` vs `glass` vs `vertical_gpu`), radiator/fan stack clearance. | Broad-phase envelope faces + component-specific oriented proxies + 3D calipers (`actual vs limit`) + red overshoot volumes. | `SPATIAL` domain tag + typed `SpatialEvidence` (`actual`, `limit`, `delta`, `unit`) + `DimensionDiagram` (SVG / mobile rulers). |
| **LOGICAL / ELECTRICAL** *(Discrete, Power & Graph Rules)* | **Existing:** `cpu_socket`, `cooler_socket`, `mb_form_factor`, `psu_form_factor`, `gpu_power`, plus power load estimation.<br>**Proposed M4+:** Split power checks (**A.** Estimated system load vs rated PSU output with `is_estimate` & assumptions; **B.** Component manufacturer PSU minimum/recommended requirements with provenance — without inventing a universal `80%` threshold), `riser_generation` (§8.3), RAM generation (DDR4/DDR5), chipset/BIOS CPU support, and port capacity (`PortKind`). | Highlighted socket pads, standoff markers, split electrical HUD readouts (estimated load vs mfg PSU floor), and `ConnectionGraph` port nodes/links—never fake spatial collisions. | `LOGICAL` / `ELECTRICAL` domain tag + typed `LogicalEvidence` (`actual_value` vs `required_value`, no mm delta) or `ElectricalEvidence` (separating load budget, mfg PSU minimum/recommended, and connector supply/demand). |

---

## 7. Geometry Refinements & Engine Output Contract

### 7.1 Visual Mesh vs Oriented / Component-Specific Collision Proxies
Visual meshes (`.glb` or procedural CAD silhouettes) are strictly cosmetic and anchored to a verified mounting datum. Collision & clearance checks must never rely solely on naive single-AABB bounds where orientation or stepped profiles matter:

- **Broad-Phase Envelope (AABB):** Used for outer chassis bay bounds (`case.gpu_bay`, `case.psu_bay`) and quick spatial bounds checks.
- **Oriented Bounding Box (OBB) & Mode-Dependent Axes:** Used for **GPUs** (`horizontal` vs `vertical` rotation swaps height and thickness against distinct case ceilings) and **Power Header Clearance Zone** (distinguishing bare card body `length_mm` / `height_mm` from plug/cable clearance where the case spec explicitly includes connectors, as NR200P GFX L/H do).
- **Cylindrical / Stepped Tower Profiles:** Used for **CPU Coolers** (`radius_mm` / `diameter_mm` from `width_mm` + `height_mm`, plus stepped fin-stack overhang keep-out offset above `mb.dimm_bank` for `ram_clearance`).
- **Planar PCB + Keep-Out Zones:** Used for **Motherboards** (`width_mm × depth_mm` footprint with mounted socket datum `mb.cpu_socket`, `mb.dimm_bank`, and `mb.pcie_x16_primary`).
- **Truthfulness Guard:** Every proxy parameter must reference an audited `Spec` key in `catalog.json`. If any required axis or parameter is `unknown`, the proxy status becomes `partial`/`unknown` and renders as dashed grey `INSUFFICIENT_DATA`.

### 7.2 Coordinate Frame, Mounting Datums & Signed Measurement Conventions
- **Canonical Chassis Frame (`chassis_world`):** Right-handed Y-up in millimetres (`1 engine unit = 1 mm`; Three.js scene scale `0.01`, so `1 scene unit = 100 mm`):
  - Origin `[0, 0, 0]`: interior rear-bottom-left corner of the chassis motherboard/expansion datum plane.
  - `+X`: chassis width (left side → right side / motherboard tray → side panel).
  - `+Y`: chassis height (bottom floor → top panel).
  - `+Z`: chassis depth (rear I/O wall → front bezel).
- **Parent-to-Chassis Transform Composition (Resolved by Rust):**
  Each anchor declares its parent component (`case` or installed `motherboard`) and its offset/orientation in `parent_component_local` millimetres. Rust traverses the static assembly tree (`case` root at `chassis_world` `[0, 0, 0]` → `case.mb_tray` → `motherboard` → `mb.*` anchors, or `case` → `case.*` anchors) and computes the exact composed `chassis_world` pose for every anchor and part datum:
  ```text
  T_parent_to_chassis = T_parent_anchor_in_chassis * T_parent_part_datum
  T_part_in_chassis   = T_parent_to_chassis * T(anchor.position_in_parent_mm, anchor.rotation_in_parent_deg) * T(part.mounting_datum_offset_mm)
  ```
  The engine emits both the parent-relative descriptor (`parent_frame`, `position_in_parent_mm`) and the pre-composed `chassis_world_pose` (`position_mm`, `rotation_deg`). Three.js applies those engine-resolved transforms directly and **never computes kinematics, bounding intersections, or verdicts independently**.
- **Consistent Signed Measurement Conventions (Engine-Owned):**
  - **`delta` (`actual - limit`):** Negative (`< 0`) = spare clearance; `0` = flush; positive (`> 0`) = physical interference/exceedance.
  - **`gap_mm` (`limit - actual = -delta`):** Positive (`> 0`) = spare clearance gap; `0` = flush; negative (`< 0`) = interference.
  - **`overshoot_mm` (`max(0, actual - limit)`):** Strictly non-negative (`> 0` only when rejected; `0` when seated). Never overloaded with spare clearance magnitude.
- **Context-Dependent Limits:** Rust selects active clearance limits from the build's `gpu_orientation` (`horizontal` vs `vertical`) and `side_panel_mode` (`steel` vs `tempered_glass`), and the Fit Overlay renders **only** the limit applicable to the active configuration (never displaying a generic `155 mm` steel-panel cooler limit when `tempered_glass` (`153 mm`) or `vertical` GPU (`76 mm`) is active).

### 7.3 Stable Anchor & Proxy Descriptor Contract
Canonical stable `AnchorId`s shared between Rust (`rigfit-core`) and the Three.js workshop:
- `case.gpu_bay.horizontal` / `case.gpu_bay.vertical`
- `case.cooler_bay`
- `case.psu_bay`
- `case.mb_tray`
- `case.radiator_side`
- `mb.cpu_socket`
- `mb.dimm_bank`
- `mb.pcie_x16_primary`
- `gpu.power_header`
- `psu.modular_face`

Proposed additive anchor and proxy descriptor (`AnchorProxyDescriptor`):

```ts
type RuleDomain = "spatial" | "logical" | "electrical";

type AnchorId =
  | "case.gpu_bay.horizontal"
  | "case.gpu_bay.vertical"
  | "case.cooler_bay"
  | "case.psu_bay"
  | "case.mb_tray"
  | "case.radiator_side"
  | "mb.cpu_socket"
  | "mb.dimm_bank"
  | "mb.pcie_x16_primary"
  | "gpu.power_header"
  | "psu.modular_face";

type ParentFrame = "chassis_world" | "parent_component_local";

type ProxyShapeParams =
  | { shape: "aabb"; extents_mm: [number, number, number] }
  | { shape: "obb"; extents_mm: [number, number, number]; axes_mapping: ["X" | "Y" | "Z", "X" | "Y" | "Z", "X" | "Y" | "Z"] }
  | { shape: "cylinder_stepped"; diameter_mm: number; height_mm: number; overhang_offset_mm: [number, number, number] | null }
  | { shape: "planar_pcb"; width_mm: number; depth_mm: number; thickness_mm: number | null };

interface ContactSurface {
  axis: "x" | "y" | "z";
  contact_plane_mm: number;           // Coordinate in chassis_world where collision/limit occurs
  normal: [number, number, number];   // Outward unit normal of limiting bay face
  overshoot_mm: number;               // max(0, actual - limit); 0 when not rejected
}

interface WorldPoseMm {
  position_mm: [number, number, number];
  rotation_deg: [number, number, number];
}

interface AnchorProxyDescriptor {
  anchor_id: AnchorId;
  parent_component_id: string;        // e.g. "case-cm-nr200p" or "mb-asus-rog-strix-b650e-i"
  parent_frame: ParentFrame;          // Frame in which position_in_parent_mm is defined
  position_in_parent_mm: [number, number, number];
  rotation_in_parent_deg: [number, number, number];
  chassis_world_pose: WorldPoseMm;    // Pre-composed by Rust for direct 3D placement
  mounting_datum: string;             // e.g. "pcie_bracket_rear_inner_corner"
  provenance: SourceCitation;         // Source & confidence of datum/extents
  proxy: ProxyShapeParams | null;     // Null when required dimensions are unknown
  contact_surface: ContactSurface | null;
}
```

### 7.4 Domain-Specific Discriminated Evidence & Engine Output Contract (v4+ Proposal, Design Only)
Rust (`rigfit-core`) remains the sole compatibility authority. Evidence is strictly **discriminated by domain** so consumers can never mistake logical or electrical payloads for millimetre measurements:

```ts
interface SourceCitation {
  component_id: string;
  spec_key: string;
  source_url: string | null;
  confidence: "manufacturer" | "verified" | "derived" | "estimated" | "unknown";
  last_checked: string;
}

// Discriminated domain-specific evidence union:
type RuleEvidence =
  | {
      kind: "spatial";
      actual: number;
      limit: number;
      delta: number;                  // actual - limit (positive exceeds)
      unit: "mm";
      part_id: string;
      slot: Category;
      disputed: boolean;
    }
  | {
      kind: "logical";
      attribute_key: string;          // e.g. "socket", "form_factor", "riser_pcie_gen"
      actual_value: string;           // e.g. "LGA1700"
      required_value: string;         // e.g. "AM5" or "Gen3 BIOS setting"
      part_id: string;
      slot: Category;
      // Deliberately NO numeric delta on logical mismatches
    }
  | {
      kind: "electrical_load_estimate";
      estimated_load_w: number;
      rated_psu_w: number;
      is_estimate: true;              // Always explicitly flagged
      assumptions: string[];          // e.g. CPU TDP fallback + 100W authored platform allowance
      missing_inputs: string[];
      part_id: string;
      slot: Category;
    }
  | {
      kind: "electrical_mfg_psu_requirement";
      rated_psu_w: number;
      mfg_minimum_psu_w: number | null;
      mfg_recommended_psu_w: number | null;
      source_component_id: string;    // e.g. GPU declaring PSU minimum/recommended wattage
      part_id: string;
      slot: Category;
    }
  | {
      kind: "electrical_connector";
      port_kind: PortKind;
      required_count: number;
      supplied_count: number;
      provider_component_id: string | null;
      part_id: string;
      slot: Category;
    };

interface RuleEvaluationV4 {
  rule_id: string;
  outcome: Verdict;
  reason_code: string;
  domain: RuleDomain;
  anchor_id: AnchorId | null;
  affected_component_ids: string[];
  evidence: RuleEvidence | null;
  findings: Finding[];
  sources: SourceCitation[];
  demonstration: DemonstrationSpecV4 | null;
  related_fix_ids: string[];
}

interface DemonstrationSpecV4 extends DemonstrationSpec {
  domain: RuleDomain;
  anchor_id: AnchorId;
  placement: AnchorProxyDescriptor;
}
```

*Note:* Existing `rigfit-core` currently omits `DemonstrationSpec` on `psu_length` and `ram_clearance`; M4/M5 will extend those rules to emit `DemonstrationSpecV4` and emit logical anchor highlights for `cpu_socket`, `mb_form_factor`, `psu_form_factor`, `gpu_power`, and `riser_generation`.

---

## 8. MVP Environment, Power Evidence, Data Plan & `riser_generation` Rule

### 8.1 Provisional Hero Case: Original Cooler Master MasterBox NR200P (`MCB-NR200P-KGNN-S00`)
- **Explicit Model Distinction:** This brief specifies the **original Cooler Master MasterBox NR200P (`MCB-NR200P-KGNN-S00`)** only. It is **explicitly distinct from NR200P V2 and NR200P V3** (which alter the chassis layout to vertical-only GPU orientation, ATX/SFX-L PSU placement, and radiator clearances). V2/V3 specifications must never be mixed into the original NR200P entry.
- **Asset & CAD Finding:** Cooler Master's official 3D files link on the NR200P page (`coolermaster.egnyte.com/fl/1iQXav2kWV`, checked 1 Dec 2026) contains only 3D-printable case feet and an ATX PSU bracket—no usable full chassis CAD mesh or licence. Therefore, the documented clearance-envelope wireframe is both cleaner and legally/technically sound.
- **Manufacturer Specifications to Audit & Pin (Cooler Master MasterBox NR200P Official Spec Table):**
  - **GPU Clearance:**
    - **GFX L:** `330 mm`, including power connector.
    - **GFX H:** `156 mm`, including power connector.
    - **GFX W:** `60 mm`, triple-slot clearance *(do not assume or state that width includes the power connector)*.
  - **CPU Cooler Clearance:** `155 mm` (vented steel side panel), `153 mm` (tempered glass side panel), `76 mm` (with GPU mounted vertically).
  - **Included Riser:** `PCIe 3.0 x16` riser cable included in the box; Cooler Master's specification notes instruct setting PCIe link speed to **Gen3 in BIOS** when pairing with PCIe 4.0 boards/GPUs.
  - **PSU Support:** `SFX`, `SFX-L`, max length `130 mm`.
  - **Motherboard Support:** `Mini-ITX`, `Mini-DTX` (max `244 × 226 mm`), `3` expansion slots.
  - **Radiator Support (future spatial rules):** Side `120/140/240/280 mm`, Rear `92 mm`, Bottom `120/240 mm`.

### 8.2 Multi-Axis Spatial Rejection & Separate Power Checks
- **Multi-Axis Spatial Rejection Candidate (`MSI RTX 4090 SUPRIM X 24G`):**
  - Published dimensions: **`336 × 142 × 78 mm`** (length × height × thickness).
  - Against the original NR200P (`330 × 156 × 60 mm`), this card is a candidate for a multi-axis spatial rejection demonstration (exceeding bay length and triple-slot width/thickness, while height clears).
  - **Provisional Status & Validation Gate:** All GPU dimensional exceedances against the NR200P remain **provisional** until axis orientation (`horizontal` vs `vertical`), chassis datum, and measurement definitions (MSI's bare card-body dimensions vs Cooler Master's connector-inclusive GFX L/H limits and triple-slot GFX W limit) are audited and verified in `docs/CATALOG-AUDIT.md` before pinning exact collision deltas in `catalog.json` and `crates/rigfit-core/tests/verdicts.rs`.
- **Two Separate Power-Compatibility Checks & Verdict Semantics (M4 Reconciliation Plan):**
  - MSI officially specifies for the **RTX 4090 SUPRIM X 24G**:
    - **`480 W`** maximum listed gaming-mode power consumption (`450 W` silent mode).
    - **`1000 W`** recommended PSU.
    - **`850 W`** minimum PSU.
    - **`16-pin × 1`** power connector *(published SKU phrasing; do not claim `12V-2x6` unless SKU documentation states it)*.
  - The illustrative `645 W / 750 W` estimated load calculation must **never** be presented as complete power-compatibility evidence on its own. Power compatibility must expose **two distinct, non-overlapping checks** so the WHY receipt renders both clearly:
    - **Check A — Estimated System Load vs Rated PSU Output (`psu_load_estimate` / `electrical_load_estimate`):**
      - Compares estimated system draw (`CPU + GPU + 100 W authored platform allowance`) against the selected PSU's continuous wattage rating, always displaying `is_estimate: true` and all underlying assumptions/caveats (including the Ryzen 5 7600 `65 W` TDP fallback).
      - **Verdict semantics:**
        - **Missing estimation inputs** (missing CPU/GPU wattage or PSU rating): **`INSUFFICIENT_DATA`** — RigFit refuses to size against an incomplete floor.
        - **Estimated load exceeding rated PSU output** (`estimated_load_w > rated_psu_w`): **`INCOMPATIBLE`**.
        - **Estimated load within rated PSU output** (`estimated_load_w <= rated_psu_w`): **`COMPATIBLE`** (or `COMPATIBLE_WITH_DISCLAIMERS` only if an explicit, documented, justified rule policy applies—never via an arbitrary universal `80%` threshold).
    - **Check B — Component Manufacturer PSU Minimum / Recommended Requirements (`mfg_psu_requirement` / `electrical_mfg_psu_requirement`):**
      - Evaluates the selected PSU's rated wattage against component-manufacturer PSU guidance (`850 W` minimum / `1000 W` recommended for MSI RTX 4090 SUPRIM X) with full source provenance (`msi.com`), completely separate from estimated load math.
      - **Verdict semantics:**
        - **Below manufacturer PSU minimum** (`rated_psu_w < mfg_minimum_psu_w`): **`INCOMPATIBLE`**.
        - **At/above minimum but below recommendation** (`mfg_minimum_psu_w <= rated_psu_w < mfg_recommended_psu_w`): **`COMPATIBLE_WITH_DISCLAIMERS`** (disclosing both minimum and recommended manufacturer figures).
        - **Meeting or exceeding recommendation** (`rated_psu_w >= mfg_recommended_psu_w`): **`COMPATIBLE`**.
        - **Missing / unpublished requirement or PSU rating**: **`INSUFFICIENT_DATA`** (if a component declares unknown) or not applicable when no PSU guidance is published.
    - **Reconciling Existing `psu_headroom` in M4:** The existing `rigfit-core` `electrical::psu_headroom` rule (which currently applies `TIGHT_HEADROOM_RATIO = 0.80`) will be audited and refactored in M4 into **Check A (`psu_load_estimate`)** alongside **Check B (`mfg_psu_requirement`)** so there are zero duplicate or contradictory power rules. Until those M4 Rust rule semantics are implemented, no final power verdict is hardcoded for this example.
- **Tight-Clearance Semantics & Retained Tight-Fit Warning (`Lian Li Q58`):**
  - Remove `gap <= 5 mm` as a universal warning threshold across all rules/cases. Tight-fit disclaimers in Rust must use a **rule-specific, justified tolerance policy** rather than a single arbitrary global cutoff.
  - **Retain the existing `Lian Li Q58` + `Noctua NH-L9x65` (`65 mm` vs `67 mm`, `2.0 mm` margin)** scenario as RigFit's verified spatial tight-fit warning (`COMPATIBLE_WITH_DISCLAIMERS`) demonstration.
- **Retained Insufficient-Data Demonstration (`Lian Li A4-H2O`):**
  - **Retain `Lian Li A4-H2O`** (`psu_max_length_mm` genuinely unpublished) as RigFit's verified `INSUFFICIENT_DATA` demonstration.
- **Existing 14-Part Catalog + Minimal Planned Additions (Post-Audit in M4):**
  - Keep all 14 existing audited parts as the foundation. Add `MasterBox NR200P` (after full `CATALOG-AUDIT.md` entry) and only minimal audited additions where needed to exercise missing states (e.g., an LGA1700 board for the existing `i5-14600K`, or an overhanging cooler/tall RAM pair to test numeric `ram_clearance`).

### 8.3 Proposed `riser_generation` Compatibility Rule (M4 Rust Spec — Design Only)
Evaluated **exclusively by Rust (`rigfit-core`)**, never by TypeScript or Three.js (do not implement during this planning checkpoint):

1. **Applicability (Mounting Orientation & Riser Usage):**
   - Applies **only** when the selected GPU mounting configuration uses the case's vertical riser (`build.gpu_orientation == Vertical` and `build.uses_riser == true`).
   - When mounted horizontally directly in the motherboard PCIe x16 slot (`Horizontal`), the rule is not applicable and returns `None`.
2. **Explicitly Modelled Fields (Catalog Provenance + Build State):**
   - **Case / Riser:**
     - `riser_included` (`bool | unknown`) — whether the case ships with a riser in the box.
     - `riser_pcie_gen` (`"3.0" | "4.0" | "5.0" | "unknown"`) — published PCIe generation of the riser.
     - `riser_fallback_doc` (`Option<ManufacturerFallbackSpec>`) — **case-specific** manufacturer-documented fallback configuration with `source_url` and `last_checked`. For the original **NR200P**, this records Cooler Master's official requirement to configure PCIe 3.0 in BIOS when pairing the included Gen3 riser with PCIe 4.0 boards/GPUs. This case-specific requirement is **never generalized** to all PCIe risers.
   - **Motherboard:**
     - `pcie_x16_gen` (`"3.0" | "4.0" | "5.0" | "unknown"`) — primary x16 slot capability.
     - `supports_pcie_link_downgrade` (`bool | unknown`) — whether BIOS link-speed configuration / downgrade fallback is supported.
   - **GPU:**
     - `pcie_gen` (`"3.0" | "4.0" | "5.0" | "unknown"`) — card PCIe interface generation.
   - **Build / Configuration State:**
     - `gpu_orientation` (`"horizontal" | "vertical"`)
     - `riser_installed` (`bool | unknown`) — whether the case riser is installed and used in the assembly.
     - `bios_pcie_link_speed` (`"auto" | "gen3" | "gen4" | "gen5" | "unknown"`) — configured BIOS link speed, explicitly modelling unconfirmed/`"unknown"` state separately from an explicitly confirmed `"gen3"` setting.
3. **Evaluation Semantics — Configuration Warning vs Genuine Incompatibility vs Unknown:**
   - **Missing / Unknown Data (`INSUFFICIENT_DATA`):** Returned whenever `uses_riser == true` and any required field (`riser_installed`, `riser_pcie_gen`, `mb.pcie_x16_gen`, `gpu.pcie_gen`, or `supports_pcie_link_downgrade` / `riser_fallback_doc` when a generation mismatch exists) is `unknown` or unverified.
   - **Genuine Incompatibility (`INCOMPATIBLE`):** Returned **only** when vertical mounting requires a riser and none is installed (`riser_installed == false`), OR when manufacturer documentation explicitly states fallback/downgrade is unsupported (or the user explicitly locks `bios_pcie_link_speed` above `riser_pcie_gen` without auto-negotiation). **A Gen4 GPU is never treated as automatically incompatible with a Gen3 riser.**
   - **Required Configuration Warning (`COMPATIBLE_WITH_DISCLAIMERS`):** Returned when `riser_pcie_gen < min(mb.pcie_x16_gen, gpu.pcie_gen)` and a manufacturer-documented fallback configuration is available:
     - When `bios_pcie_link_speed` is `"unknown"` or `"auto"` (unconfirmed): emits a configuration warning (`reason_code: "riser_bios_config_required"`) citing the case-specific manufacturer requirement (for NR200P: *"Cooler Master specifies setting PCIe link speed to Gen3 in BIOS when using the included PCIe 3.0 riser with PCIe 4.0 components."*).
     - When `bios_pcie_link_speed` is explicitly confirmed at or below `riser_pcie_gen` (e.g., `"gen3"`): resolves the setup warning while retaining a disclosed bandwidth disclaimer (`COMPATIBLE_WITH_DISCLAIMERS`, noting PCIe 3.0 link-speed cap per manufacturer guidance).
   - **Clean Pass (`COMPATIBLE`):** Returned only when `riser_installed == true` and `riser_pcie_gen >= min(mb.pcie_x16_gen, gpu.pcie_gen)` with verified specs.
4. **Domain & Anchor:** `domain: "logical"`, `anchor_id: "mb.pcie_x16_primary"`.

---

## 9. Goal-Led User Journey

1. **Arrive on the Bench:** User enters the NR200P construction bench (with a starter goal context, e.g., *"Compact 1440p — NR200P"*), seeing the 3D clearance envelope, 7-slot tray, and persistent Verdict Pill.
2. **Construct & Probe:** User clicks the GPU slot, hovers/focuses candidate GPUs in the tray to preview ghost bounds and tentative mm deltas, and places `MSI RTX 4090 SUPRIM X`.
3. **Witness Rejection Physics:** The GPU slides along its mounting axis, halts at the NR200P bay limit, and projects red collision overshoot with anchored pins—the Verdict Pill flips to `INCOMPATIBLE`.
4. **Verify Evidence in WHY Drawer:** User clicks a pin to open the anchored WHY drawer, inspecting the Spatial millimeter comparison, 2D `DimensionDiagram`, both separated power checks (estimated system load vs rated PSU with `is_estimate` assumptions, plus MSI's `850 W` minimum / `1000 W` recommended PSU requirement), and live manufacturer source links.
5. **Explore Coupled Trade-Offs & Resolve:** User swaps to `RTX 4070 Ti SUPER` *(provisional candidate pending full NR200P Rust evaluation)*, toggles side-panel / mounting configuration (`Steel 155 mm` ↔ `Glass 153 mm` ↔ `Vertical GPU 76 mm`, updating the active cooler limit and activating `riser_generation` BIOS Gen3 guidance), or tests **Lian Li Q58** (showing the verified `2.0 mm` cooler tight-fit warning) and **Lian Li A4-H2O** (showing honest `INSUFFICIENT_DATA`).

---

## 10. Mobile Fallback, Performance & Accessibility

### Performance Budgets (Carrying Forward M3.1 Requirements to M4–M10)
- **Zero expensive CSS:** No `backdrop-filter`, no large layered shadows, no `background-attachment: fixed`, no continuous looping animations.
- **Lightweight 3D:** Lazy-loaded Three.js / React Three Fiber chunk (`React.lazy`), capped `dpr={[1, 1.5]}`, `frameloop="demand"` (re-renders only on interaction or `300–600 ms` `DemonstrationSpec` playback), draw calls `< 40` (wireframe envelope + low-poly proxies).
- **Batched Trial Evaluations:** Tray candidate verdicts are evaluated via WASM once per category change (`<= 14–30` parts), never inside `useFrame` or pointer-move loops.

### First-Class Mobile & 2D Blueprint Fallback
- **Adaptive Rendering:** Devices without WebGL2, constrained mobile GPUs, or users toggling **`[2D Blueprint]`** render an interactive **2D CAD Elevation Blueprint** built from `HardwareSchematic` + `DimensionDiagram` + logical node badges. It delivers the exact same verdicts, measurements, and WHY receipts with zero WebGL overhead.
- **Mobile Ergonomics:** `390 × 844` layout with zero outer horizontal overflow, `snap-x` tray scrolling, `>= 44px` touch targets, and tap-to-preview / tap-to-place (no mandatory drag).

### Accessibility
- **Non-Colour Status:** Every compatibility state pairs colour with `StatusIcon` (`Check`, `AlertTriangle`, `XOctagon`, `HelpCircle`) and explicit text.
- **Contrast:** WCAG 2.2 AA (`>= 4.5:1` text, `>= 3.0:1` essential graphics & `:focus-visible` `#e58f3c` focus rings).
- **Keyboard & Screen Readers:** Full keyboard path (`Slot -> Tray Card -> Place -> Pin Button with aria-label delta -> WHY Drawer`); `prefers-reduced-motion: reduce` collapses `300–600 ms` animations to `0 ms` / instant pose with immediate delta text.

---

## 11. Acceptance Criteria Roadmap (M3.3 → M7)

| Milestone | Deliverable | Acceptance Criteria |
| --- | --- | --- |
| **M3.3 (Revised)** | Canonical Bench Design Brief (`docs/M3-3-BENCH-DESIGN.md`) + Archived Tray WIP (`archive/m3-3-selection-wip`) | All approved decisions incorporated; provisional M3.3 preserved on local archival branch; `m3/design-system` stays at `4f69940` with `docs/M3-3-BENCH-DESIGN.md` as the single intended untracked design document in the working tree; zero Rust/WASM/catalog/src modifications. |
| **M3.4** | Bench Shell & Tokenized Layout Primitives | Static/layout shell for Persistent Bench viewport, Fit Overlay HUD, Component Tray dock, and Anchored WHY drawer; verified responsive at `1280px`, `768px`, and `390px` with WCAG 2.2 AA contrast. |
| **M4** | Interactive Component Builder + NR200P & `riser_generation` Data/Rules | Audited NR200P (`MCB-NR200P-KGNN-S00`) entry + `CATALOG-AUDIT.md` trail + `riser_generation` rule in Rust; live editable `BuildRequest`, trial-evaluated Component Tray (reusing salvaged components), `Apply Fix`, and retained Q58 2mm / A4-H2O unknown scenarios; zero TS compatibility math. |
| **M5** | The 3D Workshop (Envelope + Oriented Proxies + 2D Fallback) | Lazy-loaded Three.js/R3F bench rendering documented envelopes and verified OBB/cylindrical/PCB proxies at Rust `AnchorId`s; capped DPR + `frameloop="demand"`; automatic & manual 2D Blueprint fallback; mobile smooth performance verified. |
| **M6** | Proof Animations & Always-On Fit Overlay | Deterministic `DemonstrationSpec` playback (`Seat` / `Tight` / `Reject`), camera `Shot` framing, 3D caliper annotations, hatched overshoot volumes, logical/electrical fault halos, and `prefers-reduced-motion` instant pose. |
| **M7** | Advanced WHY Receipt & Full Evidence Parity | Bidirectional 3D-pin ↔ WHY-drawer highlighting, Spatial vs Logical/Electrical rule grouping, per-rule `SourceCitation` links, `DataSheet`, and complete `Fix` provenance parity. |
