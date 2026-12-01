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

/// Scenario 2 — tight fit: the cooler clears the side panel by 2 mm.
fn tight_fit() -> BuildState {
    BuildState::default()
        .with(Category::Case, "case-lian-li-q58")
        .with(Category::Motherboard, "mb-asus-rog-strix-b650e-i")
        .with(Category::Cpu, "cpu-amd-ryzen-5-7600")
        .with(Category::Cooler, "cooler-noctua-nh-l9x65")
        .with(Category::Memory, "mem-gskill-trident-z5-32gb")
        .with(Category::Gpu, "gpu-msi-rtx-4070-ti-super-ventus-3x")
        .with(Category::Psu, "psu-corsair-sf750")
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
    assert_eq!(e.verdict, Verdict::CompatibleWithDisclaimers);
    assert_eq!(e.primary_rule_id.as_deref(), Some("cooler_height"));

    let cooler = rule(&e, "cooler_height");
    assert_eq!(cooler.outcome, Verdict::CompatibleWithDisclaimers);
    assert_eq!(cooler.reason_code, "cooler_height_tight");

    let evidence = cooler.evidence.as_ref().unwrap();
    assert_eq!(evidence.actual, 65.0);
    assert_eq!(evidence.limit, 67.0);
    assert_eq!(evidence.delta, -2.0);

    // The GPU clears comfortably, so this scenario has exactly one disclaimer.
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
    assert_eq!(fix.to_part_id, "gpu-msi-rtx-4070-ti-super-ventus-3x");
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

    assert_eq!(value["schema_version"], rigfit_core::SCHEMA_VERSION);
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
    assert_eq!(ENGINE_PROTOCOL_VERSION, 3);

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
