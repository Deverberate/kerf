//! Scenario fixtures and engine invariants.
//!
//! These tests are the contract for the four verdict states. They run natively
//! (no wasm, no browser) because `rigfit-core` has no wasm dependency.
//!
//! Two of them matter more than the rest: `scenario_3_rejection_is_exactly_
//! sixteen_millimetres` proves the headline rejection comes from real published
//! dimensions, and `undeclared_gpu_length_is_insufficient_not_compatible`
//! proves missing data can never be reported as a pass.

use rigfit_core::demo::DemoKind;
use rigfit_core::evaluate::evaluate;
use rigfit_core::model::{
    BiosPcieLinkSpeed, BoolFact, BuildState, Category, Confidence, GpuOrientation, PanelMode,
    Provenance, SourceKind, Spec, Unit, VerificationStatus, Verdict,
};
use rigfit_core::{Catalog, CATALOG_SCHEMA_VERSION, ENGINE_PROTOCOL_VERSION};

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/// Scenario 1 — clean fit in a panoramic mid-tower.
fn clean_fit() -> BuildState {
    BuildState::default()
        .with(Category::Case, "case-lian-li-o11-vision")
        .with(Category::Motherboard, "mb-msi-mag-b650-tomahawk")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-noctua-nh-u12s")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4090-suprim-x")
        .with(Category::Psu, "psu-corsair-rm1000x")
}

/// Scenario 2 — tight fit (assembled Q58 build): the cooler clears the side panel by 2 mm.
fn tight_fit() -> BuildState {
    BuildState::default()
        .with(Category::Case, "case-lian-li-q58")
        .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-noctua-nh-l9x65")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
        .with(Category::Psu, "psu-corsair-sf750")
        .with_uses_riser(Some(true))
}

/// Scenario 3 — physical rejection: a 336 mm card in a 320 mm case.
fn rejected_fit() -> BuildState {
    let mut build = tight_fit();
    build.set(
        Category::Gpu,
        Some("gpu-msi-rtx-4090-suprim-x".to_string()),
    );
    build
}

fn eval(build: &BuildState) -> rigfit_core::BuildEvaluation {
    evaluate(&Catalog::embedded(), build)
}

fn rule<'a>(
    e: &'a rigfit_core::BuildEvaluation,
    id: &str,
) -> &'a rigfit_core::evaluate::RuleEvaluation {
    e.rule(id).unwrap_or_else(|| panic!("rule {id} did not run"))
}

// ---------------------------------------------------------------------------
// Catalog integrity
// ---------------------------------------------------------------------------

#[test]
fn catalog_is_internally_valid() {
    let catalog = Catalog::embedded();
    let issues = catalog.validate();
    assert!(
        issues.is_empty(),
        "catalog integrity failed:\n{}",
        issues
            .iter()
            .map(|i| format!("  [{}] {}", i.component_id, i.message))
            .collect::<Vec<_>>()
            .join("\n")
    );
}

#[test]
fn catalog_covers_every_slot() {
    let catalog = Catalog::embedded();
    for category in Category::ALL {
        assert!(
            !catalog.by_category(category).is_empty(),
            "no components for {category:?}"
        );
    }
    assert!(
        catalog.all().len() >= 14,
        "expected at least 14 components, found {}",
        catalog.all().len()
    );

    // No component puts an approximation where a measurement belongs. Declared
    // unknowns are not approximations and are excluded on purpose.
    assert_eq!(
        catalog.weak_confidence_count(),
        0,
        "no dimensional spec may carry a weak confidence and a number"
    );

    // Prices are the only estimated values in this catalog, and they live
    // outside the spec map so they can never feed a clearance rule.
    assert!(catalog.all().iter().all(|c| {
        c.price_inr
            .as_ref()
            .map(|p| p.provenance.confidence == Confidence::Estimated && p.provenance.note.is_some())
            .unwrap_or(false)
    }));

    // Every cited figure must name a document somebody actually opened.
    for c in catalog.all() {
        for (key, specs) in &c.specs {
            for s in specs {
                if matches!(
                    s.provenance.confidence,
                    Confidence::Manufacturer | Confidence::Verified
                ) {
                    assert!(
                        s.provenance.source_url.is_some(),
                        "{} {key}: exact values need a source URL",
                        c.id
                    );
                }
                assert!(s.value.is_some() || s.provenance.confidence == Confidence::Unknown);
            }
        }
    }
}

// ---------------------------------------------------------------------------
// The four verdict states
// ---------------------------------------------------------------------------

#[test]
fn scenario_1_clean_fit_is_compatible() {
    let e = eval(&clean_fit());
    assert_eq!(e.verdict, Verdict::Compatible);
    assert_eq!(e.missing_slots.len(), 0);
    assert_eq!(e.primary_rule_id, None, "a clean build has nothing to lead with");

    for r in &e.rules {
        assert_eq!(
            r.outcome,
            Verdict::Compatible,
            "rule {} produced {:?}: {:?}",
            r.rule_id,
            r.outcome,
            r.findings
        );
    }

    // 336 mm card in a 430 mm bay.
    let gpu = rule(&e, "gpu_length");
    let evidence = gpu.evidence.as_ref().unwrap();
    assert_eq!(evidence.actual, 336.0);
    assert_eq!(evidence.limit, 430.0);
    assert_eq!(evidence.delta, -94.0);
    assert!(!evidence.disputed);

    // 65 + 480 + 100 platform allowance.
    assert_eq!(e.totals.load_w, 645.0);
    assert_eq!(e.totals.psu_w, Some(1000.0));
    assert!(e.totals.load_is_estimate);
    assert_eq!(e.totals.usd_inr_rate, rigfit_core::fx::USD_INR_RATE);
    assert!(e.power.missing.is_empty());
}

#[test]
fn scenario_2_tight_fit_is_a_disclaimer_not_a_tick() {
    let e = eval(&tight_fit());

    // Cooler height still reports a single tight-fit disclaimer (2 mm gap, DemoKind::Tight).
    let cooler = rule(&e, "cooler_height");
    assert_eq!(cooler.outcome, Verdict::CompatibleWithDisclaimers);
    assert_eq!(cooler.reason_code, "cooler_height_tight");

    let evidence = cooler.evidence.as_ref().unwrap();
    assert_eq!(evidence.actual, 65.0);
    assert_eq!(evidence.limit, 67.0);
    assert_eq!(evidence.delta, -2.0);

    // The GPU length clears comfortably, leaving cooler_height as the single disclaimer.
    assert_eq!(rule(&e, "gpu_length").outcome, Verdict::Compatible);
    let disclaimers: Vec<_> = e
        .rules
        .iter()
        .filter(|r| r.outcome == Verdict::CompatibleWithDisclaimers)
        .collect();
    assert_eq!(
        disclaimers.len(),
        1,
        "unexpected disclaimers: {disclaimers:#?}"
    );

    let demo = cooler
        .demonstration
        .as_ref()
        .expect("tight fit must be showable");
    assert_eq!(demo.kind, DemoKind::Tight);
    assert_eq!(demo.gap_mm, 2.0);
    assert!((300..=600).contains(&demo.duration_ms));

    // Standard-layout riser on unpinned generic Q58 (Q58X3 PCIe 3.0 vs Q58X4 PCIe 4.0)
    // cannot be silently skipped in M4.1c and lifts the unpinned verdict to InsufficientData.
    let riser = rule(&e, "riser_generation");
    assert_eq!(riser.outcome, Verdict::InsufficientData);
    assert_eq!(e.verdict, Verdict::InsufficientData);
    assert_eq!(e.primary_rule_id.as_deref(), Some("riser_generation"));
}

#[test]
fn scenario_3_rejection_is_exactly_sixteen_millimetres() {
    let e = eval(&rejected_fit());
    assert_eq!(e.verdict, Verdict::Incompatible);

    let gpu = rule(&e, "gpu_length");
    assert_eq!(gpu.outcome, Verdict::Incompatible);
    assert_eq!(gpu.reason_code, "gpu_length_exceeds_clearance");

    let evidence = gpu.evidence.as_ref().unwrap();
    assert_eq!(evidence.actual, 336.0);
    assert_eq!(evidence.limit, 320.0);
    assert_eq!(
        evidence.delta, 16.0,
        "the brief's +16 mm must come from real data"
    );
    assert_eq!(evidence.unit, Unit::Mm);

    let demo = gpu
        .demonstration
        .as_ref()
        .expect("a rejection must be showable");
    assert_eq!(demo.kind, DemoKind::Reject);
    assert_eq!(demo.overshoot_mm, 16.0);
    assert_eq!(demo.travel_mm, 320.0);
    assert!(demo
        .labels
        .iter()
        .any(|l| l.critical && l.text.contains("16")));

    // The primary violation is the one the receipt should lead with, and the
    // engine publishes it so the interface cannot choose differently.
    let primary = e.primary_violation().expect("a violation must be primary");
    assert_eq!(primary.rule_id, "gpu_length");
    assert_eq!(e.primary_rule_id.as_deref(), Some("gpu_length"));
}

#[test]
fn scenario_3_recommends_a_card_that_actually_fits() {
    let e = eval(&rejected_fit());
    assert!(!e.fixes.is_empty(), "a rejection must come with a fix");

    let fix = e
        .fixes
        .iter()
        .find(|f| f.slot == Category::Gpu)
        .expect("expected a GPU fix");
    assert_ne!(fix.to_part_id, "gpu-msi-rtx-4090-suprim-x");
    assert!(
        e.fixes
            .iter()
            .any(|f| f.slot == Category::Gpu && f.to_part_id == "gpu-msi-rtx-4070-ti-super-ventus-3x"),
        "expected Ventus 3X among recommended fitting GPUs"
    );
    assert!(
        fix.price_delta_inr.unwrap() < 0.0,
        "the fix should be cheaper"
    );
    assert!(
        fix.resulting_verdict.rank() < Verdict::Incompatible.rank(),
        "the recommended part must actually improve the verdict"
    );
}

#[test]
fn every_catalog_part_has_at_least_one_compatible_build() {
    let catalog = Catalog::embedded();
    let cases = catalog.by_category(Category::Case);
    let boards = catalog.by_category(Category::Motherboard);
    let cpus = catalog.by_category(Category::Cpu);
    let coolers = catalog.by_category(Category::Cooler);
    let mems = catalog.by_category(Category::Memory);
    let gpus = catalog.by_category(Category::Gpu);
    let psus = catalog.by_category(Category::Psu);

    for part in catalog.all() {
        let mut found_valid = false;
        'search: for cs in &cases {
            if part.category == Category::Case && cs.id != part.id { continue; }
            for mb in &boards {
                if part.category == Category::Motherboard && mb.id != part.id { continue; }
                for cpu in &cpus {
                    if part.category == Category::Cpu && cpu.id != part.id { continue; }
                    for clr in &coolers {
                        if part.category == Category::Cooler && clr.id != part.id { continue; }
                        for mem in &mems {
                            if part.category == Category::Memory && mem.id != part.id { continue; }
                            for gpu in &gpus {
                                if part.category == Category::Gpu && gpu.id != part.id { continue; }
                                for psu in &psus {
                                    if part.category == Category::Psu && psu.id != part.id { continue; }
                                    let mut b = BuildState::default()
                                        .with(Category::Case, &cs.id)
                                        .with(Category::Motherboard, &mb.id)
                                        .with(Category::Cpu, &cpu.id)
                                        .with(Category::Cooler, &clr.id)
                                        .with(Category::Memory, &mem.id)
                                        .with(Category::Gpu, &gpu.id)
                                        .with(Category::Psu, &psu.id);
                                    b.gpu_orientation = Some(GpuOrientation::Horizontal);
                                    b.panel_mode = Some(rigfit_core::model::PanelMode::TemperedGlass);
                                    b.uses_riser = Some(
                                        cs.facts.get("standard_mount_requires_riser")
                                            .and_then(|f| f.value)
                                            .unwrap_or(false),
                                    );
                                    let res = eval(&b);
                                    if res.verdict != Verdict::Incompatible {
                                        found_valid = true;
                                        break 'search;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        assert!(found_valid, "Part {} ({:?}) has zero compatible builds in catalog", part.id, part.category);
    }
}

#[test]
fn undeclared_gpu_length_is_insufficient_not_compatible() {
    // Remove the card's length and the case cannot answer the question. The
    // honest outcome is INSUFFICIENT_DATA, never a green tick.
    let case = Catalog::embedded()
        .get("case-lian-li-q58")
        .unwrap()
        .clone();
    let mut gpu = Catalog::embedded()
        .get("gpu-msi-rtx-4070-ti-super-ventus-3x")
        .unwrap()
        .clone();
    gpu.specs.remove("length_mm");

    let catalog = Catalog::from_slice(vec![case, gpu]);
    let build = BuildState::default()
        .with(Category::Case, "case-lian-li-q58")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x");

    let e = evaluate(&catalog, &build);
    let gpu_rule = e.rule("gpu_length").unwrap();

    assert_eq!(gpu_rule.outcome, Verdict::InsufficientData);
    assert_eq!(gpu_rule.reason_code, "insufficient_data");
    assert!(gpu_rule.evidence.is_none(), "there is no delta to report");
    assert_eq!(e.verdict, Verdict::InsufficientData);
}

#[test]
fn a_declared_unknown_clearance_is_insufficient() {
    // The A4-H2O publishes SFX/SFX-L support but no maximum PSU body length.
    // That must surface as missing evidence, not as a silent pass.
    let build = BuildState::default()
        .with(Category::Case, "case-lian-li-a4-h2o")
        .with(Category::Psu, "psu-corsair-sf750");

    let e = eval(&build);
    let psu = rule(&e, "psu_length");

    assert_eq!(psu.outcome, Verdict::InsufficientData);
    assert!(psu.findings[0].message.contains("psu_max_length_mm"));
    assert_eq!(e.verdict, Verdict::InsufficientData);
}

#[test]
fn insufficient_data_outranks_a_disclaimer() {
    assert!(
        Verdict::InsufficientData.rank() > Verdict::CompatibleWithDisclaimers.rank(),
        "a missing answer must never be masked by a softer verdict"
    );
    assert!(Verdict::Incompatible.rank() > Verdict::InsufficientData.rank());
}

// ---------------------------------------------------------------------------
// Invariants
// ---------------------------------------------------------------------------

#[test]
fn socket_mismatch_is_incompatible() {
    let mut build = clean_fit();
    build.set(Category::Cpu, Some("cpu-intel-i5-14600k".to_string()));
    let e = eval(&build);

    assert_eq!(e.verdict, Verdict::Incompatible);
    let socket = rule(&e, "cpu_socket");
    assert_eq!(socket.outcome, Verdict::Incompatible);
    assert_eq!(socket.reason_code, "cpu_socket_mismatch");
    assert!(
        socket.evidence.is_none(),
        "a categorical mismatch has no delta"
    );
}

#[test]
fn conflicting_sources_downgrade_a_clean_pass() {
    // Two independent manufacturers' sources disagree about the GPU bay. The
    // engine keeps both, uses the tighter limit and refuses a bare COMPATIBLE.
    let mut case = Catalog::embedded()
        .get("case-lian-li-o11-vision")
        .unwrap()
        .clone();
    case.specs
        .entry("gpu_max_length_mm".to_string())
        .or_default()
        .push(Spec {
            value: Some(455.0),
            unit: Unit::Mm,
            provenance: Provenance {
                source_url: Some("https://example-manufacturer.test/o11-vision".to_string()),
                source_kind: SourceKind::ManufacturerPage,
                confidence: Confidence::Verified,
                verification: VerificationStatus::SourceAccessed,
                last_checked: "2026-11-30".to_string(),
                note: Some("second manufacturer document disagrees".to_string()),
            },
        });

    let gpu = Catalog::embedded()
        .get("gpu-msi-rtx-4070-ti-super-ventus-3x")
        .unwrap()
        .clone();
    let catalog = Catalog::from_slice(vec![case, gpu]);

    let build = BuildState::default()
        .with(Category::Case, "case-lian-li-o11-vision")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x");

    let e = evaluate(&catalog, &build);
    let gpu_rule = e.rule("gpu_length").unwrap();
    let evidence = gpu_rule.evidence.as_ref().unwrap();

    assert_eq!(
        gpu_rule.outcome,
        Verdict::CompatibleWithDisclaimers,
        "uncertain sources must not yield a clean pass"
    );
    assert!(evidence.disputed, "both claims must be flagged");
    assert_eq!(evidence.limit, 430.0, "the more restrictive claim wins");
    assert!(gpu_rule
        .findings
        .iter()
        .any(|f| f.message.contains("Sources disagree")));
}

#[test]
fn a_cpu_without_a_package_power_limit_discloses_its_fallback() {
    // AMD publishes a 65 W TDP but no package ceiling. RigFit must say so and
    // must not invent a number.
    let e = eval(&clean_fit());
    assert!(e
        .power
        .caveats
        .iter()
        .any(|c| c.contains("TDP") && c.contains("Ryzen 5 7600")));
    assert_eq!(e.power.cpu_w, 65.0);
}

#[test]
fn delta_sign_convention_holds() {
    // delta is always actual - limit. Positive exceeds, negative clears.
    let clean = eval(&clean_fit());
    let c = clean
        .rule("cooler_height")
        .unwrap()
        .evidence
        .clone()
        .unwrap();
    assert_eq!(c.delta, c.actual - c.limit);
    assert!(c.delta < 0.0);

    let rejected = eval(&rejected_fit());
    let r = rejected
        .rule("gpu_length")
        .unwrap()
        .evidence
        .clone()
        .unwrap();
    assert_eq!(r.delta, r.actual - r.limit);
    assert!(r.delta > 0.0);
}

#[test]
fn json_boundary_roundtrip() {
    let build_json = r#"{"case":"case-lian-li-q58","gpu":"gpu-msi-rtx-4090-suprim-x","coupling":"ignored"}"#;
    // Unknown keys are ignored by serde, which is what makes the TS/Rust
    // contract tolerant during development.
    let out = rigfit_core::evaluate_json(build_json).expect("evaluate_json must succeed");
    let value: serde_json::Value = serde_json::from_str(&out).unwrap();

    assert_eq!(value["schema_version"], ENGINE_PROTOCOL_VERSION);
    assert_eq!(value["verdict"], "INCOMPATIBLE");
    assert_eq!(value["rules"][0]["evidence"]["delta"], 16.0);
}

#[test]
fn gpu_power_connector_is_tracked() {
    let e = eval(&clean_fit());
    let power = rule(&e, "gpu_power");
    assert_eq!(power.outcome, Verdict::Compatible);

    let connection = e
        .connections
        .connections
        .iter()
        .find(|c| c.consumer == "gpu-msi-rtx-4090-suprim-x")
        .expect("the GPU connection must be planned");
    assert!(connection.satisfied);
    assert_eq!(connection.provider.as_deref(), Some("psu-corsair-rm1000x"));
}

#[test]
fn a_build_with_no_psu_cannot_claim_the_card_is_unpowered() {
    // No PSU means no declared 12V-2x6 output, which is missing data rather
    // than proof the card cannot run.
    let build = BuildState::default()
        .with(Category::Case, "case-lian-li-q58")
        .with(Category::Gpu, "gpu-msi-rtx-4090-suprim-x");

    let e = eval(&build);
    assert_eq!(rule(&e, "gpu_power").outcome, Verdict::InsufficientData);
    assert_ne!(e.verdict, Verdict::Compatible);
}

// ---------------------------------------------------------------------------
// Audit manifest
// ---------------------------------------------------------------------------

/// Every figure below was read from the manufacturer page cited in the catalog
/// on 2026-12-01 and is recorded in `docs/CATALOG-AUDIT.md`.
///
/// Pinning them here means an accidental edit to `catalog.json` fails the build
/// instead of quietly changing a verdict. When a manufacturer revises a page,
/// update the catalog, the audit table and this list together.
#[test]
fn catalog_matches_the_audited_manifest() {
    let catalog = Catalog::embedded();

    let figures: &[(&str, &str, f64)] = &[
        ("case-lian-li-q58", "gpu_max_length_mm", 320.0),
        ("case-lian-li-q58", "cooler_max_height_mm", 67.0),
        ("case-lian-li-q58", "psu_max_length_mm", 160.0),
        ("case-cm-nr200p", "gpu_max_length_mm", 330.0),
        ("case-cm-nr200p", "gpu_max_height_mm", 156.0),
        ("case-cm-nr200p", "gpu_max_thickness_mm", 60.0),
        ("case-cm-nr200p", "cooler_max_height_mm", 155.0),
        ("case-cm-nr200p", "cooler_max_height_glass_mm", 153.0),
        ("case-cm-nr200p", "cooler_max_height_vertical_gpu_mm", 76.0),
        ("case-cm-nr200p", "psu_max_length_mm", 130.0),
        ("case-lian-li-a4-h2o", "gpu_max_length_mm", 322.0),
        ("case-lian-li-a4-h2o", "cooler_max_height_mm", 55.0),
        ("case-lian-li-o11-vision", "gpu_max_length_mm", 430.0),
        ("case-lian-li-o11-vision", "cooler_max_height_mm", 174.0),
        ("case-lian-li-o11-vision", "psu_max_length_mm", 232.0),
        ("cpu-amd-ryzen-5-7600", "tdp_w", 65.0),
        ("cpu-intel-i5-14600k", "tdp_w", 125.0),
        ("cpu-intel-i5-14600k", "max_power_w", 181.0),
        ("cooler-noctua-nh-l9x65", "height_mm", 65.0),
        ("cooler-noctua-nh-u12s", "height_mm", 158.0),
        ("gpu-msi-rtx-4090-suprim-x", "length_mm", 336.0),
        ("gpu-msi-rtx-4090-suprim-x", "height_mm", 142.0),
        ("gpu-msi-rtx-4090-suprim-x", "thickness_mm", 78.0),
        ("gpu-msi-rtx-4090-suprim-x", "power_w", 480.0),
        ("gpu-msi-rtx-4090-suprim-x", "psu_min_w", 850.0),
        ("gpu-msi-rtx-4090-suprim-x", "psu_rec_w", 1000.0),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "length_mm", 308.0),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "height_mm", 120.0),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "thickness_mm", 50.0),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "power_w", 285.0),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "psu_rec_w", 700.0),
        ("mem-gskill-trident-z5-32gb", "height_mm", 44.0),
        ("psu-corsair-sf750", "wattage_w", 750.0),
        ("psu-corsair-sf750", "length_mm", 100.0),
        ("psu-corsair-rm1000x", "wattage_w", 1000.0),
        ("psu-corsair-rm1000x", "length_mm", 160.0),
    ];

    for (id, key, expected) in figures {
        let component = catalog.get(id).unwrap_or_else(|| panic!("{id} missing"));
        assert_eq!(
            component.dim(key),
            Some(*expected),
            "{id}: {key} has drifted from the audited value"
        );
    }

    // Port capacities corrected during the 2026-12-01 audit.
    let fan_headers = |id: &str| -> u32 {
        catalog
            .get(id)
            .unwrap()
            .ports
            .iter()
            .filter(|p| p.kind == rigfit_core::model::PortKind::FanHeader)
            .map(|p| p.capacity)
            .sum()
    };
    assert_eq!(fan_headers("mb-asus-rog-strix-b650e-i"), 3);
    assert_eq!(fan_headers("mb-msi-mag-b650-tomahawk"), 8);

    // Admitted unknowns must stay admitted across M4.1a audit updates.
    for (id, key) in [
        ("cpu-amd-ryzen-5-7600", "max_power_w"),
        ("case-lian-li-a4-h2o", "psu_max_length_mm"),
        ("case-lian-li-q58", "gpu_max_height_mm"),
        ("case-lian-li-q58", "gpu_max_thickness_mm"),
        ("case-lian-li-a4-h2o", "gpu_max_height_mm"),
        ("case-lian-li-a4-h2o", "gpu_max_thickness_mm"),
        ("case-lian-li-o11-vision", "gpu_max_height_mm"),
        ("case-lian-li-o11-vision", "gpu_max_thickness_mm"),
        ("gpu-msi-rtx-4070-ti-super-ventus-3x", "psu_min_w"),
    ] {
        assert!(
            catalog
                .get(id)
                .unwrap_or_else(|| panic!("{id} missing"))
                .is_unknown(key),
            "{id}: {key} must remain explicitly unknown"
        );
    }
}

// ---------------------------------------------------------------------------
// M4.1b model, typed BoolFact & versioning tests
// ---------------------------------------------------------------------------

#[test]
fn typed_bool_fact_preserves_values_and_provenance_across_roundtrip() {
    let verified_true = BoolFact::known(
        true,
        Provenance::manufacturer("https://example.com/spec", "2026-12-02"),
    );
    let verified_false = BoolFact::known(
        false,
        Provenance::manufacturer("https://example.com/spec", "2026-12-02")
            .with_verification(VerificationStatus::CrossChecked),
    );
    let unpublished_checked = BoolFact::unknown(Provenance {
        source_url: Some("https://example.com/manual".to_string()),
        source_kind: SourceKind::DatasheetPdf,
        confidence: Confidence::Unknown,
        verification: VerificationStatus::SourceAccessed,
        last_checked: "2026-12-02".to_string(),
        note: Some("Checked official datasheet; capability omitted by OEM.".to_string()),
    });
    let not_yet_verified = BoolFact::unknown(Provenance::unknown(
        "Not yet verified against BIOS manual PDF.",
        "2026-12-02",
    ));

    let payload = serde_json::to_string(&vec![
        &verified_true,
        &verified_false,
        &unpublished_checked,
        &not_yet_verified,
    ])
    .expect("serialize BoolFact");

    // Booleans must be native JSON booleans/null, never strings.
    let raw: serde_json::Value = serde_json::from_str(&payload).unwrap();
    assert_eq!(raw[0]["value"], serde_json::Value::Bool(true));
    assert_eq!(raw[1]["value"], serde_json::Value::Bool(false));
    assert_eq!(raw[2]["value"], serde_json::Value::Null);
    assert_eq!(raw[3]["value"], serde_json::Value::Null);

    let decoded: Vec<BoolFact> = serde_json::from_str(&payload).expect("deserialize BoolFact");
    assert_eq!(decoded[0], verified_true);
    assert_eq!(decoded[1], verified_false);
    assert_eq!(decoded[2], unpublished_checked);
    assert_eq!(decoded[3], not_yet_verified);

    assert!(decoded[0].is_verified());
    assert!(decoded[1].is_verified());
    assert!(!decoded[2].is_verified());
    assert!(!decoded[3].is_verified());
    assert_eq!(
        decoded[2].provenance.verification,
        VerificationStatus::SourceAccessed
    );
    assert_eq!(
        decoded[3].provenance.verification,
        VerificationStatus::Unverified
    );
}

#[test]
fn embedded_catalog_separates_riser_inclusion_and_preserves_unverified_mb_downgrade() {
    let catalog = Catalog::embedded();

    let nr200p = catalog.get("case-cm-nr200p").expect("nr200p present");
    assert_eq!(nr200p.bool_fact("riser_included"), Some(true));
    assert_eq!(nr200p.bool_fact("riser_bios_gen3_required"), Some(true));

    let o11 = catalog.get("case-lian-li-o11-vision").expect("o11 present");
    assert_eq!(o11.bool_fact("riser_included"), Some(false));
    assert_eq!(o11.fact("riser_bios_gen3_required"), None);

    for mb_id in ["mb-asus-rog-strix-b650e-i", "mb-msi-mag-b650-tomahawk"] {
        let mb = catalog.get(mb_id).unwrap();
        let downgrade = mb
            .fact("supports_pcie_link_downgrade")
            .expect("motherboard declares downgrade fact");
        assert!(mb.is_fact_unknown("supports_pcie_link_downgrade"));
        assert_eq!(mb.bool_fact("supports_pcie_link_downgrade"), None);
        assert_eq!(downgrade.provenance.confidence, Confidence::Unknown);
        assert_eq!(
            downgrade.provenance.verification,
            VerificationStatus::Unverified
        );
    }
}

#[test]
fn build_state_config_enums_and_optional_uses_riser_roundtrip() {
    // Legacy minimal JSON keeps optional config fields unset; missing uses_riser stays None,
    // and missing bios_pcie_link_speed collapses to the single canonical Unknown state.
    let legacy: BuildState =
        serde_json::from_str(r#"{"case":"case-cm-nr200p","gpu":"gpu-msi-rtx-4090-suprim-x"}"#)
            .unwrap();
    let explicit_unknown: BuildState = serde_json::from_str(
        r#"{"case":"case-cm-nr200p","gpu":"gpu-msi-rtx-4090-suprim-x","bios_pcie_link_speed":"unknown"}"#,
    )
    .unwrap();
    assert_eq!(legacy, explicit_unknown);
    assert_eq!(legacy.gpu_orientation, None);
    assert_eq!(legacy.panel_mode, None);
    assert_eq!(legacy.uses_riser, None);
    assert_eq!(legacy.bios_pcie_link_speed, BiosPcieLinkSpeed::Unknown);
    assert_eq!(legacy.effective_gpu_orientation(), GpuOrientation::Horizontal);
    assert_eq!(legacy.effective_panel_mode(), PanelMode::Steel);

    // Every BiosPcieLinkSpeed variant serializes and roundtrips distinctly.
    for (variant, expected_json) in [
        (BiosPcieLinkSpeed::Auto, "auto"),
        (BiosPcieLinkSpeed::Gen3, "gen3"),
        (BiosPcieLinkSpeed::Gen4, "gen4"),
        (BiosPcieLinkSpeed::Gen5, "gen5"),
    ] {
        let state = BuildState::default().with_bios_pcie_link_speed(variant);
        let serialized: serde_json::Value =
            serde_json::from_str(&serde_json::to_string(&state).unwrap()).unwrap();
        assert_eq!(serialized["bios_pcie_link_speed"], expected_json);
        let roundtripped: BuildState =
            serde_json::from_value(serialized).expect("roundtrip link speed");
        assert_eq!(roundtripped.bios_pcie_link_speed, variant);
    }

    let configured = BuildState::default()
        .with(Category::Case, "case-cm-nr200p")
        .with(Category::Gpu, "gpu-msi-rtx-4090-suprim-x")
        .with_gpu_orientation(GpuOrientation::Vertical)
        .with_panel_mode(PanelMode::TemperedGlass)
        .with_uses_riser(Some(false))
        .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen3);

    let json = serde_json::to_string(&configured).unwrap();
    let value: serde_json::Value = serde_json::from_str(&json).unwrap();
    assert_eq!(value["gpu_orientation"], "vertical");
    assert_eq!(value["panel_mode"], "tempered_glass");
    assert_eq!(value["uses_riser"], false);
    assert_eq!(value["bios_pcie_link_speed"], "gen3");

    let parsed: BuildState = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed, configured);
    assert_eq!(parsed.uses_riser, Some(false));
}

#[test]
fn catalog_validation_rejects_string_booleans_and_bad_bool_facts() {
    let mut case_part = Catalog::embedded()
        .get("case-cm-nr200p")
        .unwrap()
        .clone();
    case_part
        .attrs
        .insert("legacy_flag".to_string(), "true".to_string());
    case_part.facts.insert(
        "bad_unknown".to_string(),
        BoolFact {
            value: Some(true),
            provenance: Provenance::unknown("Should fail", "2026-12-02"),
        },
    );

    let issues = Catalog::from_slice(vec![case_part]).validate();
    assert!(issues
        .iter()
        .any(|i| i.message.contains("encodes a boolean string")));
    assert!(issues
        .iter()
        .any(|i| i.message.contains("unknown boolean fact must not carry true/false")));
}

#[test]
fn catalog_schema_versions_and_migration_are_independent_of_engine_protocol() {
    assert_ne!(CATALOG_SCHEMA_VERSION, ENGINE_PROTOCOL_VERSION);
    assert_eq!(CATALOG_SCHEMA_VERSION, 2);
    assert_eq!(ENGINE_PROTOCOL_VERSION, 4);

    // Embedded array format migrates cleanly with source version 1, while v2 envelope reports 2.
    let embedded = Catalog::embedded();
    assert_eq!(embedded.schema_version(), 1);
    assert!(embedded.validate().is_empty());

    let envelope = format!(
        r#"{{"catalog_schema_version": {CATALOG_SCHEMA_VERSION}, "components": {}}}"#,
        rigfit_core::CATALOG_JSON
    );
    let parsed_v2 = Catalog::from_json(&envelope).expect("v2 envelope parses");
    assert_eq!(parsed_v2.schema_version(), CATALOG_SCHEMA_VERSION);
    assert!(parsed_v2.validate().is_empty());

    // Unsupported future schema version is rejected cleanly.
    let future = r#"{"catalog_schema_version": 99, "components": []}"#;
    let err = Catalog::from_json(future).expect_err("future catalog schema must fail");
    assert!(err.contains("unsupported catalog schema version"));

    // Legacy v1 bare component missing BoolFact facts must fail validation rather than fabricating true/false.
    let v1_missing_facts = r#"[{
      "id": "mb-minimal",
      "category": "motherboard",
      "brand": "Test",
      "model": "Test Board",
      "provenance": {
        "source_url": "https://example.com/board",
        "source_kind": "manufacturer_page",
        "confidence": "manufacturer",
        "verification": "source_accessed",
        "last_checked": "2026-12-02"
      },
      "specs": {},
      "attrs": { "socket": "am5", "form_factor": "mini-itx" },
      "ports": [],
      "notes": []
    }]"#;
    let migrated = Catalog::from_json(v1_missing_facts).expect("legacy array parses");
    let validation = migrated.validate();
    assert!(validation
        .iter()
        .any(|i| i.message.contains("supports_pcie_link_downgrade")));
}

fn verified_spec(value: f64, unit: Unit) -> Spec {
    Spec {
        value: Some(value),
        unit,
        provenance: Provenance::manufacturer("https://example.com/test-spec", "2026-12-02"),
    }
}

fn verified_bool_fact(value: bool) -> BoolFact {
    BoolFact {
        value: Some(value),
        provenance: Provenance::manufacturer("https://example.com/test-fact", "2026-12-02"),
    }
}

fn unpublished_spec(unit: Unit, note: &str) -> Spec {
    Spec {
        value: None,
        unit,
        provenance: Provenance {
            source_url: Some("https://example.com/oem-spec".to_string()),
            source_kind: SourceKind::ManufacturerPage,
            confidence: Confidence::Unknown,
            verification: VerificationStatus::SourceAccessed,
            last_checked: "2026-12-02".to_string(),
            note: Some(note.to_string()),
        },
    }
}

fn unverified_missing_spec(unit: Unit, note: &str) -> Spec {
    Spec {
        value: None,
        unit,
        provenance: Provenance::unknown(note, "2026-12-02"),
    }
}

#[test]
fn power_rules_split_and_three_oem_states_behave_accurately() {
    let base_catalog = Catalog::embedded();

    // 1. Legacy psu_headroom rule is retired; psu_load_estimate + mfg_psu_requirement run.
    let s1 = eval(&clean_fit());
    assert!(s1.rule("psu_headroom").is_none());
    let load_s1 = s1.rule("psu_load_estimate").expect("load estimate present");
    let mfg_s1 = s1.rule("mfg_psu_requirement").expect("mfg PSU rule present");
    assert_eq!(load_s1.outcome, Verdict::Compatible);
    assert_eq!(mfg_s1.outcome, Verdict::Compatible);

    // 2. Arbitrary 80% cutoff is retired: 645 W on 750 W SF750 (86%) is COMPATIBLE on load estimate.
    let s3 = eval(&rejected_fit());
    let load_s3 = s3.rule("psu_load_estimate").unwrap();
    assert_eq!(load_s3.outcome, Verdict::Compatible);
    let mfg_s3 = s3.rule("mfg_psu_requirement").unwrap();
    assert_eq!(mfg_s3.outcome, Verdict::Incompatible);
    assert_eq!(mfg_s3.reason_code, "psu_below_mfg_minimum");
    assert_eq!(s3.primary_rule_id.as_deref(), Some("gpu_length"));

    // 3. 4070 Ti SUPER publishes 700 W rec without minimum: SF750 passes without inventing a min.
    let s2 = eval(&tight_fit());
    let mfg_s2 = s2.rule("mfg_psu_requirement").unwrap();
    assert_eq!(mfg_s2.outcome, Verdict::Compatible);
    assert!(s2.rule("psu_load_estimate").unwrap().outcome == Verdict::Compatible);

    // 4. Test PSU between min (850 W) and rec (1000 W) for 4090 -> disclaimer, not incompatible.
    let mut parts_850 = base_catalog.all().to_vec();
    let mut psu_850 = base_catalog.get("psu-corsair-sf750").unwrap().clone();
    psu_850.id = "psu-test-850w".to_string();
    psu_850
        .specs
        .insert("wattage_w".to_string(), vec![verified_spec(850.0, Unit::Watt)]);
    parts_850.push(psu_850);

    // 5. Explicitly unpublished OEM PSU min & rec -> NOT_MODELLED disclosure, not INSUFFICIENT_DATA.
    let mut gpu_unpub = base_catalog
        .get("gpu-msi-rtx-4070-ti-super-ventus-3x")
        .unwrap()
        .clone();
    gpu_unpub.id = "gpu-test-oem-unpublished".to_string();
    gpu_unpub.specs.insert(
        "psu_min_w".to_string(),
        vec![unpublished_spec(Unit::Watt, "OEM page omits min PSU")],
    );
    gpu_unpub.specs.insert(
        "psu_rec_w".to_string(),
        vec![unpublished_spec(Unit::Watt, "OEM page omits rec PSU")],
    );
    parts_850.push(gpu_unpub);

    // 6. Unverified OEM PSU min & rec -> INSUFFICIENT_DATA.
    let mut gpu_unver = base_catalog
        .get("gpu-msi-rtx-4070-ti-super-ventus-3x")
        .unwrap()
        .clone();
    gpu_unver.id = "gpu-test-oem-unverified".to_string();
    gpu_unver.specs.insert(
        "psu_min_w".to_string(),
        vec![unverified_missing_spec(Unit::Watt, "Not yet audited")],
    );
    gpu_unver.specs.insert(
        "psu_rec_w".to_string(),
        vec![unverified_missing_spec(Unit::Watt, "Not yet audited")],
    );
    parts_850.push(gpu_unver);

    let test_cat = Catalog::from_slice(parts_850);

    let eval_850 = evaluate(
        &test_cat,
        &clean_fit().with(Category::Psu, "psu-test-850w"),
    );
    let mfg_850 = eval_850.rule("mfg_psu_requirement").unwrap();
    assert_eq!(mfg_850.outcome, Verdict::CompatibleWithDisclaimers);
    assert_eq!(mfg_850.reason_code, "psu_below_mfg_recommended");

    let eval_unpub = evaluate(
        &test_cat,
        &clean_fit().with(Category::Gpu, "gpu-test-oem-unpublished"),
    );
    assert_eq!(eval_unpub.verdict, Verdict::Compatible);
    assert!(eval_unpub.rule("mfg_psu_requirement").is_none());
    assert!(eval_unpub
        .not_modelled
        .iter()
        .any(|d| d.scope == "mfg_psu_requirement"));

    let eval_unver = evaluate(
        &test_cat,
        &clean_fit().with(Category::Gpu, "gpu-test-oem-unverified"),
    );
    assert_eq!(eval_unver.verdict, Verdict::InsufficientData);
    assert_eq!(
        eval_unver.rule("mfg_psu_requirement").unwrap().outcome,
        Verdict::InsufficientData
    );
}

#[test]
fn option_a_multi_axis_gpu_clearance_and_boundaries() {
    // O11 Vision + Q58 disclose slot-based height/thickness via not_modelled while preserving fit.
    let s1 = eval(&clean_fit());
    assert_eq!(s1.verdict, Verdict::Compatible);
    assert!(s1.rule("gpu_height").is_none());
    assert!(s1.rule("gpu_thickness").is_none());
    assert!(s1.not_modelled.iter().any(|d| d.scope == "gpu_height"));
    assert!(s1.not_modelled.iter().any(|d| d.scope == "gpu_thickness"));
    assert_eq!(
        s1.rule("psu_length").unwrap().demonstration.as_ref().unwrap().kind,
        DemoKind::Seat
    );
    assert_eq!(
        s1.rule("psu_length").unwrap().demonstration.as_ref().unwrap().overshoot_mm,
        0.0
    );

    // NR200P Horizontal evaluates gpu_length, gpu_height, and gpu_thickness in mm.
    let nr200p_ok = BuildState::default()
        .with(Category::Case, "case-cm-nr200p")
        .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-noctua-nh-l9x65")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
        .with(Category::Psu, "psu-corsair-sf750");
    let res_ok = eval(&nr200p_ok);
    assert_eq!(res_ok.verdict, Verdict::Compatible);
    assert_eq!(res_ok.rule("gpu_length").unwrap().outcome, Verdict::Compatible);
    assert_eq!(res_ok.rule("gpu_height").unwrap().outcome, Verdict::Compatible);
    assert_eq!(
        res_ok.rule("gpu_thickness").unwrap().outcome,
        Verdict::Compatible
    );
    assert!(res_ok.not_modelled.is_empty());

    // NR200P Horizontal + RTX 4090 SUPRIM X fails length (+6 mm) AND thickness (+18 mm), passes height (-14 mm).
    let nr200p_4090 = nr200p_ok
        .clone()
        .with(Category::Gpu, "gpu-msi-rtx-4090-suprim-x");
    let res_4090 = eval(&nr200p_4090);
    assert_eq!(res_4090.verdict, Verdict::Incompatible);
    assert_eq!(
        res_4090.rule("gpu_length").unwrap().outcome,
        Verdict::Incompatible
    );
    assert_eq!(
        res_4090.rule("gpu_height").unwrap().outcome,
        Verdict::Compatible
    );
    assert_eq!(
        res_4090.rule("gpu_thickness").unwrap().outcome,
        Verdict::Incompatible
    );

    // NR200P Vertical switches height/thickness to explicit not_modelled boundary disclosures.
    let nr200p_vert = nr200p_ok
        .with_gpu_orientation(GpuOrientation::Vertical)
        .with_uses_riser(Some(true));
    let res_vert = eval(&nr200p_vert);
    assert!(res_vert.rule("gpu_height").is_none());
    assert!(res_vert.rule("gpu_thickness").is_none());
    assert!(res_vert
        .not_modelled
        .iter()
        .any(|d| d.scope == "gpu_height"));
    assert!(res_vert
        .not_modelled
        .iter()
        .any(|d| d.scope == "gpu_thickness"));
}

#[test]
fn nr200p_cooler_context_switching_and_no_arbitrary_five_mm_cutoff() {
    let base = Catalog::embedded();
    let mut parts = base.all().to_vec();

    // 152 mm test cooler:
    // - NR200P Steel (155 mm) -> 3 mm gap -> COMPATIBLE (no 5 mm cutoff!)
    // - NR200P Tempered Glass (153 mm) -> 1 mm gap <= 2 mm -> COMPATIBLE_WITH_DISCLAIMERS
    // - NR200P Vertical GPU (76 mm) -> +76 mm over -> INCOMPATIBLE
    let mut cooler_152 = base.get("cooler-noctua-nh-l9x65").unwrap().clone();
    cooler_152.id = "cooler-test-152mm".to_string();
    cooler_152
        .specs
        .insert("height_mm".to_string(), vec![verified_spec(152.0, Unit::Mm)]);
    parts.push(cooler_152);

    // Also add 42 mm RAM vs NH-U12S-like 45 mm clearance (3 mm gap -> COMPATIBLE, no 5 mm cutoff).
    let mut cooler_ram45 = base.get("cooler-noctua-nh-u12s").unwrap().clone();
    cooler_ram45.id = "cooler-test-ram45".to_string();
    cooler_ram45
        .attrs
        .insert("ram_clearance".to_string(), "45".to_string());
    parts.push(cooler_ram45);

    let test_cat = Catalog::from_slice(parts);
    let template = BuildState::default()
        .with(Category::Case, "case-cm-nr200p")
        .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-test-152mm")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
        .with(Category::Psu, "psu-corsair-sf750");

    let steel = evaluate(&test_cat, &template.clone().with_panel_mode(PanelMode::Steel));
    let steel_rule = steel.rule("cooler_height").unwrap();
    assert_eq!(steel_rule.outcome, Verdict::Compatible);
    let steel_demo = steel_rule.demonstration.as_ref().unwrap();
    assert_eq!(steel_demo.kind, DemoKind::Seat);
    assert_eq!(steel_demo.overshoot_mm, 0.0);
    assert_eq!(steel_demo.travel_mm, 152.0);

    let glass = evaluate(
        &test_cat,
        &template
            .clone()
            .with_panel_mode(PanelMode::TemperedGlass),
    );
    let glass_rule = glass.rule("cooler_height").unwrap();
    assert_eq!(glass_rule.outcome, Verdict::CompatibleWithDisclaimers);
    assert_eq!(glass_rule.reason_code, "cooler_height_tight");
    let glass_demo = glass_rule.demonstration.as_ref().unwrap();
    assert_eq!(glass_demo.kind, DemoKind::Tight);
    assert_eq!(glass_demo.overshoot_mm, 0.0);
    assert_eq!(glass_demo.travel_mm, 152.0);

    let vert = evaluate(
        &test_cat,
        &template
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_panel_mode(PanelMode::TemperedGlass)
            .with_uses_riser(Some(true)),
    );
    let vert_rule = vert.rule("cooler_height").unwrap();
    assert_eq!(vert_rule.outcome, Verdict::Incompatible);
    assert_eq!(vert_rule.evidence.as_ref().unwrap().limit, 76.0);
    let vert_demo = vert_rule.demonstration.as_ref().unwrap();
    assert_eq!(vert_demo.kind, DemoKind::Reject);
    assert_eq!(vert_demo.travel_mm, 76.0);
    assert_eq!(vert_demo.overshoot_mm, 76.0);

    // Numeric ram_clearance with 1 mm gap (45 - 44) -> Compatible + Seat demo (no 5 mm cutoff).
    let ram_eval = evaluate(
        &test_cat,
        &clean_fit().with(Category::Cooler, "cooler-test-ram45"),
    );
    let ram_rule = ram_eval.rule("ram_clearance").unwrap();
    assert_eq!(ram_rule.outcome, Verdict::Compatible);
    let ram_demo = ram_rule.demonstration.as_ref().unwrap();
    assert_eq!(ram_demo.kind, DemoKind::Seat);
    assert_eq!(ram_demo.overshoot_mm, 0.0);
    assert_eq!(ram_demo.travel_mm, 44.0);
}

#[test]
fn riser_generation_and_motherboard_downgrade_matrix() {
    let base = Catalog::embedded();

    // 1. Direct horizontal cases (NR200P, O11 Vision) do not require a riser rule.
    assert!(eval(&clean_fit()).rule("riser_generation").is_none());
    let nr200p_horiz = BuildState::default()
        .with(Category::Case, "case-cm-nr200p")
        .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-noctua-nh-l9x65")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
        .with(Category::Psu, "psu-corsair-sf750");
    assert!(eval(&nr200p_horiz).rule("riser_generation").is_none());

    // 2. Vertical mount with uses_riser = None -> InsufficientData; Some(false) -> Incompatible.
    let v_none = eval(
        &tight_fit()
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_uses_riser(None),
    );
    assert_eq!(
        v_none.rule("riser_generation").unwrap().outcome,
        Verdict::InsufficientData
    );
    let v_false = eval(
        &tight_fit()
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_uses_riser(Some(false)),
    );
    assert_eq!(
        v_false.rule("riser_generation").unwrap().outcome,
        Verdict::Incompatible
    );
    assert_eq!(
        v_false.rule("riser_generation").unwrap().reason_code,
        "vertical_riser_missing"
    );

    // 3. O11 Vision (riser_included = false) + Vertical -> optional kit required and unknown gen.
    let o11_vert_missing = eval(
        &clean_fit()
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_uses_riser(Some(false)),
    );
    assert_eq!(
        o11_vert_missing.rule("riser_generation").unwrap().outcome,
        Verdict::Incompatible
    );
    let o11_vert = eval(
        &clean_fit()
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_uses_riser(Some(true)),
    );
    assert_eq!(
        o11_vert.rule("riser_generation").unwrap().outcome,
        Verdict::InsufficientData
    );

    // 4. Real catalog MB on NR200P Vertical + Gen4 GPU preserves INSUFFICIENT_DATA.
    let nr200p_real_mb = nr200p_horiz
        .with_gpu_orientation(GpuOrientation::Vertical)
        .with_uses_riser(Some(true))
        .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen3);
    assert_eq!(
        eval(&nr200p_real_mb)
            .rule("riser_generation")
            .unwrap()
            .outcome,
        Verdict::InsufficientData
    );

    // 5. Test-only fixtures for verified true / verified false / unknown supports_pcie_link_downgrade.
    let mut parts = base.all().to_vec();
    let mut mb_true = base.get("mb-asus-rog-strix-b650e-i").unwrap().clone();
    mb_true.id = "mb-test-downgrade-true".to_string();
    mb_true.facts.insert(
        "supports_pcie_link_downgrade".to_string(),
        verified_bool_fact(true),
    );
    parts.push(mb_true);

    let mut mb_false = base.get("mb-asus-rog-strix-b650e-i").unwrap().clone();
    mb_false.id = "mb-test-downgrade-false".to_string();
    mb_false.facts.insert(
        "supports_pcie_link_downgrade".to_string(),
        verified_bool_fact(false),
    );
    parts.push(mb_false);

    let mut generic_gen3_case = base.get("case-lian-li-q58").unwrap().clone();
    generic_gen3_case.id = "case-test-generic-gen3-riser".to_string();
    generic_gen3_case
        .attrs
        .insert("riser_pcie_gen".to_string(), "3.0".to_string());
    parts.push(generic_gen3_case);

    let test_cat = Catalog::from_slice(parts);

    // Verified false -> Incompatible.
    let res_false = evaluate(
        &test_cat,
        &nr200p_real_mb
            .clone()
            .with(Category::Motherboard, "mb-test-downgrade-false"),
    );
    assert_eq!(
        res_false.rule("riser_generation").unwrap().outcome,
        Verdict::Incompatible
    );
    assert_eq!(
        res_false.rule("riser_generation").unwrap().reason_code,
        "pcie_link_downgrade_unsupported"
    );

    // Verified true + BiosPcieLinkSpeed::Unknown -> InsufficientData.
    let res_unknown_bios = evaluate(
        &test_cat,
        &nr200p_real_mb
            .clone()
            .with(Category::Motherboard, "mb-test-downgrade-true")
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Unknown),
    );
    assert_eq!(
        res_unknown_bios.rule("riser_generation").unwrap().outcome,
        Verdict::InsufficientData
    );

    // Verified true + BiosPcieLinkSpeed::Gen4 -> Incompatible.
    let res_gen4_bios = evaluate(
        &test_cat,
        &nr200p_real_mb
            .clone()
            .with(Category::Motherboard, "mb-test-downgrade-true")
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen4),
    );
    assert_eq!(
        res_gen4_bios.rule("riser_generation").unwrap().outcome,
        Verdict::Incompatible
    );

    // Verified true + Auto -> CompatibleWithDisclaimers.
    let res_auto = evaluate(
        &test_cat,
        &nr200p_real_mb
            .clone()
            .with(Category::Motherboard, "mb-test-downgrade-true")
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Auto),
    );
    assert_eq!(
        res_auto.rule("riser_generation").unwrap().outcome,
        Verdict::CompatibleWithDisclaimers
    );

    // Verified true + Gen3 -> CompatibleWithDisclaimers (never auto-rejects Gen4 GPU on Gen3 riser).
    let res_gen3 = evaluate(
        &test_cat,
        &nr200p_real_mb
            .with(Category::Motherboard, "mb-test-downgrade-true")
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen3),
    );
    assert_eq!(
        res_gen3.rule("riser_generation").unwrap().outcome,
        Verdict::CompatibleWithDisclaimers
    );

    // Non-NR200P generic Gen3 riser + Gen4 GPU -> bandwidth negotiation disclaimer, never auto-rejected.
    let generic_res = evaluate(
        &test_cat,
        &tight_fit()
            .with(Category::Case, "case-test-generic-gen3-riser")
            .with_gpu_orientation(GpuOrientation::Vertical)
            .with_uses_riser(Some(true)),
    );
    assert_eq!(
        generic_res.rule("riser_generation").unwrap().outcome,
        Verdict::CompatibleWithDisclaimers
    );
    assert_eq!(
        generic_res.rule("riser_generation").unwrap().reason_code,
        "riser_bandwidth_downgrade"
    );
}

#[test]
fn standard_vs_vertical_riser_topology_and_model_boundary_provenance() {
    let base = Catalog::embedded();

    // Generic Q58 and A4-H2O must never claim a pinned riser_pcie_gen.
    assert!(base.get("case-lian-li-q58").unwrap().attr("riser_pcie_gen").is_none());
    assert!(base.get("case-lian-li-a4-h2o").unwrap().attr("riser_pcie_gen").is_none());

    // 1. Q58 standard GPU config evaluates its riser regardless of Horizontal default.
    let q58_std_missing = eval(&tight_fit().with_uses_riser(Some(false)));
    let q58_std_missing_rule = q58_std_missing.rule("riser_generation").unwrap();
    assert_eq!(q58_std_missing_rule.outcome, Verdict::Incompatible);
    assert_eq!(q58_std_missing_rule.reason_code, "standard_riser_missing");

    let q58_std_confirmed = eval(&tight_fit().with_uses_riser(Some(true)));
    let q58_std_rule = q58_std_confirmed.rule("riser_generation").unwrap();
    assert_eq!(q58_std_rule.outcome, Verdict::InsufficientData);
    assert!(q58_std_rule.findings[0].message.contains("PCIe 3.0 / PCIe 4.0"));

    // 2. A4-H2O standard GPU config evaluates its riser and never claims PCIe 5.0 generically.
    let a4_std = BuildState::default()
        .with(Category::Case, "case-lian-li-a4-h2o")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x");
    assert_eq!(
        eval(&a4_std).rule("riser_generation").unwrap().outcome,
        Verdict::InsufficientData
    );
    assert_eq!(
        eval(&a4_std.clone().with_uses_riser(Some(false)))
            .rule("riser_generation")
            .unwrap()
            .reason_code,
        "standard_riser_missing"
    );
    let a4_confirmed = eval(&a4_std.with_uses_riser(Some(true)));
    let a4_rule = a4_confirmed.rule("riser_generation").unwrap();
    assert_eq!(a4_rule.outcome, Verdict::InsufficientData);
    assert!(a4_rule.findings[0]
        .message
        .contains("PCIe 3.0 / PCIe 4.0 / PCIe 5.0"));

    // 3. NR200P and O11 Vision direct horizontal installs require no riser; vertical installs do.
    for case_id in ["case-cm-nr200p", "case-lian-li-o11-vision"] {
        let direct = BuildState::default()
            .with(Category::Case, case_id)
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x");
        assert!(
            eval(&direct).rule("riser_generation").is_none(),
            "{case_id} direct horizontal mount must not require a riser"
        );
        let vertical_no_riser = eval(
            &direct
                .with_gpu_orientation(GpuOrientation::Vertical)
                .with_uses_riser(Some(false)),
        );
        assert_eq!(
            vertical_no_riser.rule("riser_generation").unwrap().outcome,
            Verdict::Incompatible
        );
    }

    // 4. Unpinned variant case + PCIe 3.0 GPU where all variants >= 3.0 -> CompatibleWithDisclaimers.
    let mut parts = base.all().to_vec();
    let mut gpu_gen3 = base
        .get("gpu-msi-rtx-4070-ti-super-ventus-3x")
        .unwrap()
        .clone();
    gpu_gen3.id = "gpu-test-pcie-gen3".to_string();
    gpu_gen3
        .attrs
        .insert("pcie_gen".to_string(), "3.0".to_string());
    parts.push(gpu_gen3);
    let test_cat = Catalog::from_slice(parts);

    let q58_with_gen3_gpu = evaluate(
        &test_cat,
        &tight_fit()
            .with(Category::Gpu, "gpu-test-pcie-gen3")
            .with_uses_riser(Some(true)),
    );
    let q58_gen3_rule = q58_with_gen3_gpu.rule("riser_generation").unwrap();
    assert_eq!(q58_gen3_rule.outcome, Verdict::CompatibleWithDisclaimers);
    assert_eq!(q58_gen3_rule.reason_code, "riser_variant_unpinned_ok");

    // 5. Modelling-coverage flags use Derived/authored provenance (never Manufacturer) and validation enforces it.
    for case in base.by_category(Category::Case) {
        for key in [
            "gpu_horiz_height_mm_modelled",
            "gpu_horiz_thickness_mm_modelled",
        ] {
            let fact = case.fact(key).expect("required modelling flag");
            assert_eq!(fact.provenance.confidence, Confidence::Derived);
            assert_eq!(fact.provenance.source_kind, SourceKind::Derived);
        }
    }

    let mut bad_case = base.get("case-cm-nr200p").unwrap().clone();
    bad_case.facts.insert(
        "gpu_horiz_height_mm_modelled".to_string(),
        verified_bool_fact(true),
    );
    let issues = Catalog::from_slice(vec![bad_case]).validate();
    assert!(issues
        .iter()
        .any(|i| i.message.contains("modelling-coverage flag")));
}

#[test]
fn uses_riser_none_is_insufficient_data_without_inferring_from_riser_included() {
    // Even when a case includes a riser in the box (riser_included = true),
    // arbitrary user builds with uses_riser = None must never assume one is installed.
    let builds = [
        // Q58 standard configuration (uses_riser omitted -> None)
        BuildState::default()
            .with(Category::Case, "case-lian-li-q58")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x"),
        // A4-H2O standard configuration (uses_riser omitted -> None)
        BuildState::default()
            .with(Category::Case, "case-lian-li-a4-h2o")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x"),
        // NR200P optional vertical configuration (uses_riser omitted -> None)
        BuildState::default()
            .with(Category::Case, "case-cm-nr200p")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
            .with_gpu_orientation(GpuOrientation::Vertical),
        // O11 Vision optional vertical configuration (uses_riser omitted -> None)
        BuildState::default()
            .with(Category::Case, "case-lian-li-o11-vision")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
            .with_gpu_orientation(GpuOrientation::Vertical),
    ];

    for build in builds {
        assert_eq!(build.uses_riser, None);
        let res = eval(&build);
        let riser = res.rule("riser_generation").expect("riser rule must run");
        assert_eq!(riser.outcome, Verdict::InsufficientData);
        assert!(riser.findings[0].message.contains("uses_riser is unconfirmed"));
    }
}

#[test]
fn unpinned_q58_and_a4_h2o_risers_never_produce_unsupported_claims() {
    let base = Catalog::embedded();

    // Generic Q58 and A4-H2O remain unpinned in catalog.json with documented variant sets.
    let q58 = base.get("case-lian-li-q58").unwrap();
    let a4 = base.get("case-lian-li-a4-h2o").unwrap();
    assert!(q58.attr("riser_pcie_gen").is_none());
    assert_eq!(q58.attr("riser_possible_pcie_gens"), Some("3.0,4.0"));
    assert!(a4.attr("riser_pcie_gen").is_none());
    assert_eq!(a4.attr("riser_possible_pcie_gens"), Some("3.0,4.0,5.0"));

    // Build test catalog adding verified-true and verified-false MB downgrade fixtures
    // alongside the real unverified catalog MB.
    let mut parts = base.all().to_vec();
    let mut mb_true = base.get("mb-asus-rog-strix-b650e-i").unwrap().clone();
    mb_true.id = "mb-test-unpinned-downgrade-true".to_string();
    mb_true.facts.insert(
        "supports_pcie_link_downgrade".to_string(),
        verified_bool_fact(true),
    );
    parts.push(mb_true);

    let mut mb_false = base.get("mb-asus-rog-strix-b650e-i").unwrap().clone();
    mb_false.id = "mb-test-unpinned-downgrade-false".to_string();
    mb_false.facts.insert(
        "supports_pcie_link_downgrade".to_string(),
        verified_bool_fact(false),
    );
    parts.push(mb_false);

    // Hypothetical unpinned case with a 2.0 variant that cannot support configured Gen3.
    let mut case_sub_gen3 = base.get("case-lian-li-q58").unwrap().clone();
    case_sub_gen3.id = "case-test-unpinned-2-or-4".to_string();
    case_sub_gen3
        .attrs
        .insert("riser_possible_pcie_gens".to_string(), "2.0,4.0".to_string());
    parts.push(case_sub_gen3);

    let test_cat = Catalog::from_slice(parts);

    for case_id in ["case-lian-li-q58", "case-lian-li-a4-h2o"] {
        // 1. Auto/Unknown/Gen4 BIOS with Gen4 GPU must NEVER produce an unsupported compatibility claim.
        for mb_id in [
            "mb-asus-rog-strix-b650e-i",        // unverified downgrade
            "mb-test-unpinned-downgrade-true",  // verified downgrade true
            "mb-test-unpinned-downgrade-false", // verified downgrade false
        ] {
            for bios in [
                BiosPcieLinkSpeed::Unknown,
                BiosPcieLinkSpeed::Auto,
                BiosPcieLinkSpeed::Gen4,
            ] {
                let build = BuildState::default()
                    .with(Category::Case, case_id)
                    .with(Category::Motherboard, mb_id)
                    .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
                    .with(Category::Cooler, "cooler-noctua-nh-l9x65")
                    .with(Category::Memory, "mem-gskill-trident-z5-32gb")
                    .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x") // PCIe 4.0
                    .with(Category::Psu, "psu-corsair-sf750")
                    .with_uses_riser(Some(true))
                    .with_bios_pcie_link_speed(bios);

                let res = evaluate(&test_cat, &build);
                let riser = res.rule("riser_generation").expect("riser rule must run");
                assert_eq!(
                    riser.outcome,
                    Verdict::InsufficientData,
                    "unpinned {case_id} + {mb_id} + {bios:?} must preserve InsufficientData"
                );
            }
        }

        // 2. Explicit Gen3 BIOS across downgrade states:
        //    - unverified MB -> InsufficientData (never assumes downgrade support)
        //    - verified false MB -> Incompatible
        //    - verified true MB -> CompatibleWithDisclaimers with PCIe 3.0 bandwidth limit (every variant >= Gen3)
        let base_gen3 = BuildState::default()
            .with(Category::Case, case_id)
            .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
            .with(Category::Cooler, "cooler-noctua-nh-l9x65")
            .with(Category::Memory, "mem-gskill-trident-z5-32gb")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
            .with(Category::Psu, "psu-corsair-sf750")
            .with_uses_riser(Some(true))
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen3);

        let res_unver = evaluate(
            &test_cat,
            &base_gen3
                .clone()
                .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i"),
        );
        assert_eq!(
            res_unver.rule("riser_generation").unwrap().outcome,
            Verdict::InsufficientData
        );

        let res_false = evaluate(
            &test_cat,
            &base_gen3
                .clone()
                .with(Category::Motherboard, "mb-test-unpinned-downgrade-false"),
        );
        assert_eq!(
            res_false.rule("riser_generation").unwrap().outcome,
            Verdict::Incompatible
        );
        assert_eq!(
            res_false.rule("riser_generation").unwrap().reason_code,
            "pcie_link_downgrade_unsupported"
        );

        let res_true = evaluate(
            &test_cat,
            &base_gen3.with(Category::Motherboard, "mb-test-unpinned-downgrade-true"),
        );
        let riser_ok = res_true.rule("riser_generation").unwrap();
        assert_eq!(riser_ok.outcome, Verdict::CompatibleWithDisclaimers);
        assert_eq!(riser_ok.reason_code, "riser_variant_gen3_downgrade_ok");
        assert!(riser_ok.findings[0].message.contains("PCIe 3.0 bandwidth ceiling"));
    }

    // 3. If ANY possible variant sits below configured Gen3 (e.g. 2.0 vs 4.0), never claim compatibility.
    let sub_gen3 = evaluate(
        &test_cat,
        &BuildState::default()
            .with(Category::Case, "case-test-unpinned-2-or-4")
            .with(Category::Motherboard, "mb-test-unpinned-downgrade-true")
            .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
            .with_uses_riser(Some(true))
            .with_bios_pcie_link_speed(BiosPcieLinkSpeed::Gen3),
    );
    assert_eq!(
        sub_gen3.rule("riser_generation").unwrap().outcome,
        Verdict::InsufficientData
    );
}

#[test]
fn batch_candidate_evaluation_preserves_build_and_matches_direct_evaluations() {
    let catalog = Catalog::embedded();
    let original = rejected_fit();
    let snapshot = original.clone();

    let batch = rigfit_core::evaluate_candidates(&catalog, &original, Category::Gpu);
    // Supplied build is never mutated.
    assert_eq!(original, snapshot);
    assert_eq!(batch.schema_version, ENGINE_PROTOCOL_VERSION);
    assert_eq!(batch.slot, Category::Gpu);
    assert_eq!(
        batch.current_part_id.as_deref(),
        Some("gpu-msi-rtx-4090-suprim-x")
    );
    assert_eq!(batch.candidates.len(), catalog.by_category(Category::Gpu).len());

    for candidate in &batch.candidates {
        let trial = original.clone().with(Category::Gpu, &candidate.part_id);
        let direct = evaluate(&catalog, &trial);
        assert_eq!(candidate.verdict, direct.verdict);
        assert_eq!(candidate.primary_rule_id, direct.primary_rule_id);
        assert_eq!(candidate.not_modelled_count, direct.not_modelled.len());
        assert_eq!(
            candidate.selected,
            candidate.part_id == "gpu-msi-rtx-4090-suprim-x"
        );
    }

    let req_json = serde_json::json!({
        "build": original,
        "slot": "gpu"
    })
    .to_string();
    let raw = rigfit_core::evaluate_candidates_json(&req_json)
        .expect("evaluate_candidates_json must succeed");
    let parsed: serde_json::Value = serde_json::from_str(&raw).unwrap();
    assert_eq!(parsed["schema_version"], ENGINE_PROTOCOL_VERSION);
}

#[test]
fn json_boundary_rejects_malformed_and_invalid_build_configs() {
    let err_malformed = rigfit_core::evaluate_json("{not valid json").unwrap_err();
    assert!(err_malformed.contains("invalid build payload"));

    let err_enum = rigfit_core::evaluate_json(r#"{"gpu_orientation":"diagonal"}"#).unwrap_err();
    assert!(err_enum.contains("invalid build payload"));

    let err_unknown_id =
        rigfit_core::evaluate_json(r#"{"case":"case-nonexistent"}"#).unwrap_err();
    assert!(err_unknown_id.contains("unknown component id"));

    let err_wrong_slot =
        rigfit_core::evaluate_json(r#"{"case":"gpu-msi-rtx-4090-suprim-x"}"#).unwrap_err();
    assert!(err_wrong_slot.contains("not valid for slot"));

    let err_empty = rigfit_core::evaluate_json(r#"{"case":""}"#).unwrap_err();
    assert!(err_empty.contains("empty component id"));

    let err_batch = rigfit_core::evaluate_candidates_json(
        r#"{"build":{"case":"case-nonexistent"},"slot":"gpu"}"#,
    )
    .unwrap_err();
    assert!(err_batch.contains("unknown component id"));
}
