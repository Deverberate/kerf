//! Dimensional clearance rules: the geometric core of RigFit.
//!
//! Each rule compares sourced millimetre dimensions. When an applicable case
//! limit or component dimension is unknown/unverified, the rule returns
//! `INSUFFICIENT_DATA`. When an axis/orientation is slot-based or unmodelled by
//! the OEM (e.g. horizontal slot counts without mm bounds, or vertical GPU height/
//! thickness on NR200P), a separate `NOT_MODELLED` boundary notice is emitted
//! instead of pretending the axis fits.

use super::{demonstration, evidence, finding, source_findings, uncertainty_outcome};
use crate::demo::{Axis, Shot};
use crate::evaluate::{NotModelledDisclosure, RuleEvaluation, Severity};
use crate::model::{
    BuildState, Category, Component, GpuOrientation, PanelMode, Unit, Verdict,
    COOLER_TIGHT_MARGIN_MM,
};
use crate::Catalog;

struct MmClearanceConfig<'a> {
    rule_id: &'a str,
    case: &'a Component,
    case_key: &'a str,
    part: &'a Component,
    part_key: &'a str,
    slot: Category,
    axis: Axis,
    shot: Shot,
    tight_margin_mm: Option<f64>,
    ok_code: &'a str,
    tight_code: &'a str,
    fail_code: &'a str,
    actual_prefix: &'a str,
}

fn eval_mm_clearance(cfg: MmClearanceConfig<'_>) -> RuleEvaluation {
    let Some(limit) = cfg.case.limit(cfg.case_key) else {
        return super::insufficient(cfg.rule_id, cfg.case, cfg.case_key);
    };
    let Some(actual) = cfg.part.dim(cfg.part_key) else {
        return super::insufficient(cfg.rule_id, cfg.part, cfg.part_key);
    };

    let gap = limit - actual;
    let base = if gap < 0.0 {
        Verdict::Incompatible
    } else if cfg.tight_margin_mm.is_some_and(|margin| gap <= margin) {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };

    let outcome = uncertainty_outcome(
        cfg.case,
        cfg.case_key,
        uncertainty_outcome(cfg.part, cfg.part_key, base),
    );

    let reason_code = match outcome {
        Verdict::Incompatible => cfg.fail_code,
        Verdict::CompatibleWithDisclaimers => cfg.tight_code,
        Verdict::Compatible => cfg.ok_code,
        Verdict::InsufficientData => "insufficient_data",
    };

    let mut findings = source_findings(cfg.case, cfg.case_key, &cfg.case.display_name());
    findings.extend(source_findings(
        cfg.part,
        cfg.part_key,
        &cfg.part.display_name(),
    ));
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "{} measures {:.0} mm against {}'s {:.0} mm limit ({:.0} mm over).",
                cfg.part.display_name(),
                actual,
                cfg.case.display_name(),
                limit,
                gap.abs()
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "{} measures {:.0} mm against a {:.0} mm limit: {:.0} mm margin remains.",
                cfg.part.display_name(),
                actual,
                limit,
                gap
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "{:.0} mm against a {:.0} mm limit: {:.0} mm to spare.",
                actual, limit, gap
            ),
        ),
    });

    let demonstration = demonstration(
        outcome,
        &cfg.part.id,
        cfg.slot,
        cfg.axis,
        cfg.shot,
        actual,
        limit,
        gap,
        format!("{} {:.0} mm", cfg.actual_prefix, actual),
        format!("Limit {:.0} mm", limit),
    );

    RuleEvaluation {
        rule_id: cfg.rule_id.to_string(),
        outcome,
        reason_code: reason_code.to_string(),
        evidence: Some(evidence(
            actual,
            limit,
            Unit::Mm,
            &cfg.part.id,
            cfg.slot,
            cfg.case.is_disputed(cfg.case_key) || cfg.part.is_disputed(cfg.part_key),
        )),
        findings,
        demonstration,
    }
}

/// GPU length against the case's stated maximum (no arbitrary 5 mm cutoff).
pub fn gpu_length(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let gpu = catalog.resolve(build, Category::Gpu)?;

    Some(eval_mm_clearance(MmClearanceConfig {
        rule_id: "gpu_length",
        case,
        case_key: "gpu_max_length_mm",
        part: gpu,
        part_key: "length_mm",
        slot: Category::Gpu,
        axis: Axis::Z,
        shot: Shot::GpuLength,
        tight_margin_mm: None,
        ok_code: "gpu_length_ok",
        tight_code: "gpu_length_disclaimed",
        fail_code: "gpu_length_exceeds_clearance",
        actual_prefix: "GPU",
    }))
}

struct GpuAxisSpec<'a> {
    rule_id: &'a str,
    modelled_fact_key: &'a str,
    case_limit_key: &'a str,
    gpu_dim_key: &'a str,
    axis: Axis,
    shot: Shot,
    axis_label: &'a str,
    ok_code: &'a str,
    tight_code: &'a str,
    fail_code: &'a str,
}

fn gpu_horizontal_axis(
    catalog: &Catalog,
    build: &BuildState,
    spec: GpuAxisSpec<'_>,
) -> (Option<RuleEvaluation>, Option<NotModelledDisclosure>) {
    let Some(case) = catalog.resolve(build, Category::Case) else {
        return (None, None);
    };
    let Some(gpu) = catalog.resolve(build, Category::Gpu) else {
        return (None, None);
    };

    // Vertical GPU mounting does not blindly reuse horizontal GFX height/thickness bounds.
    if build.effective_gpu_orientation() == GpuOrientation::Vertical {
        return (
            None,
            Some(NotModelledDisclosure {
                scope: spec.rule_id.to_string(),
                slot: Some(Category::Gpu),
                component_id: Some(case.id.clone()),
                message: format!(
                    "Vertical-mount GPU {} clearance is not modelled in mm for {}; horizontal envelope limits are not interchangeable.",
                    spec.axis_label,
                    case.display_name()
                ),
            }),
        );
    }

    match case.bool_fact(spec.modelled_fact_key) {
        Some(false) => (
            None,
            Some(NotModelledDisclosure {
                scope: spec.rule_id.to_string(),
                slot: Some(Category::Gpu),
                component_id: Some(case.id.clone()),
                message: format!(
                    "{} specifies expansion slots without a millimetre GPU {} limit (NOT_MODELLED — check physically).",
                    case.display_name(),
                    spec.axis_label
                ),
            }),
        ),
        None => (
            Some(super::insufficient_attr(
                spec.rule_id,
                case,
                spec.modelled_fact_key,
            )),
            None,
        ),
        Some(true) => (
            Some(eval_mm_clearance(MmClearanceConfig {
                rule_id: spec.rule_id,
                case,
                case_key: spec.case_limit_key,
                part: gpu,
                part_key: spec.gpu_dim_key,
                slot: Category::Gpu,
                axis: spec.axis,
                shot: spec.shot,
                tight_margin_mm: None,
                ok_code: spec.ok_code,
                tight_code: spec.tight_code,
                fail_code: spec.fail_code,
                actual_prefix: "GPU",
            })),
            None,
        ),
    }
}

/// GPU height against the case's horizontal envelope limit where modelled in mm.
pub fn gpu_height(
    catalog: &Catalog,
    build: &BuildState,
) -> (Option<RuleEvaluation>, Option<NotModelledDisclosure>) {
    gpu_horizontal_axis(
        catalog,
        build,
        GpuAxisSpec {
            rule_id: "gpu_height",
            modelled_fact_key: "gpu_horiz_height_mm_modelled",
            case_limit_key: "gpu_max_height_mm",
            gpu_dim_key: "height_mm",
            axis: Axis::Y,
            shot: Shot::GpuThickness,
            axis_label: "height",
            ok_code: "gpu_height_ok",
            tight_code: "gpu_height_disclaimed",
            fail_code: "gpu_height_exceeds_clearance",
        },
    )
}

/// GPU thickness against the case's horizontal envelope limit where modelled in mm.
pub fn gpu_thickness(
    catalog: &Catalog,
    build: &BuildState,
) -> (Option<RuleEvaluation>, Option<NotModelledDisclosure>) {
    gpu_horizontal_axis(
        catalog,
        build,
        GpuAxisSpec {
            rule_id: "gpu_thickness",
            modelled_fact_key: "gpu_horiz_thickness_mm_modelled",
            case_limit_key: "gpu_max_thickness_mm",
            gpu_dim_key: "thickness_mm",
            axis: Axis::X,
            shot: Shot::GpuThickness,
            axis_label: "thickness",
            ok_code: "gpu_thickness_ok",
            tight_code: "gpu_thickness_disclaimed",
            fail_code: "gpu_thickness_exceeds_clearance",
        },
    )
}

/// CPU cooler height against the context-dependent case limit (panel + GPU orientation).
///
/// Applies RigFit's rule-specific conservative 2 mm warning policy (`COOLER_TIGHT_MARGIN_MM`).
pub fn cooler_height(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let cooler = catalog.resolve(build, Category::Cooler)?;

    let case_key = match (
        build.effective_gpu_orientation(),
        build.effective_panel_mode(),
    ) {
        (GpuOrientation::Vertical, _) => {
            if case.declares("cooler_max_height_vertical_gpu_mm") {
                "cooler_max_height_vertical_gpu_mm"
            } else {
                // Sandwich cases (Q58/A4-H2O) specify their single CPU-side ceiling under `cooler_max_height_mm`,
                // whereas standard towers without vertical cooler specs would fail unknown if unmodelled.
                "cooler_max_height_mm"
            }
        }
        (GpuOrientation::Horizontal, PanelMode::TemperedGlass)
            if case.declares("cooler_max_height_glass_mm") =>
        {
            "cooler_max_height_glass_mm"
        }
        _ => "cooler_max_height_mm",
    };

    let mut rule = eval_mm_clearance(MmClearanceConfig {
        rule_id: "cooler_height",
        case,
        case_key,
        part: cooler,
        part_key: "height_mm",
        slot: Category::Cooler,
        axis: Axis::Y,
        shot: Shot::CoolerHeight,
        tight_margin_mm: Some(COOLER_TIGHT_MARGIN_MM),
        ok_code: "cooler_height_ok",
        tight_code: "cooler_height_tight",
        fail_code: "cooler_height_exceeds_clearance",
        actual_prefix: "Cooler",
    });

    if rule.outcome == Verdict::CompatibleWithDisclaimers && rule.reason_code == "cooler_height_tight"
    {
        if let Some(ev) = &rule.evidence {
            let gap = ev.limit - ev.actual;
            rule.findings.push(finding(
                Severity::Info,
                format!(
                    "RigFit conservative warning policy flags side-panel cooler clearances within {:.0} mm (remaining gap {:.0} mm; not an OEM tolerance).",
                    COOLER_TIGHT_MARGIN_MM, gap
                ),
            ));
        }
    }

    Some(rule)
}

/// PSU body length against the case's stated maximum (no arbitrary 5 mm cutoff).
pub fn psu_length(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let psu = catalog.resolve(build, Category::Psu)?;

    Some(eval_mm_clearance(MmClearanceConfig {
        rule_id: "psu_length",
        case,
        case_key: "psu_max_length_mm",
        part: psu,
        part_key: "length_mm",
        slot: Category::Psu,
        axis: Axis::Z,
        shot: Shot::PsuBay,
        tight_margin_mm: None,
        ok_code: "psu_length_ok",
        tight_code: "psu_length_disclaimed",
        fail_code: "psu_length_exceeds_clearance",
        actual_prefix: "PSU",
    }))
}
