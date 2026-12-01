//! Dimensional clearance rules: the geometric core of RigFit.
//!
//! Each rule needs two numbers. When either is missing or declared unknown the
//! rule returns `INSUFFICIENT_DATA` instead of silently dropping out, because a
//! dropped rule reads as a pass.

use super::{evidence, finding, source_findings, uncertainty_outcome};
use crate::demo::{Axis, DemoInput, DemoKind, Shot};
use crate::evaluate::{RuleEvaluation, Severity};
use crate::model::{BuildState, Category, Unit, Verdict, TIGHT_CLEARANCE_MM};
use crate::Catalog;

/// GPU length against the case's stated maximum.
///
/// `actual` is the card body from the GPU manufacturer; `limit` is the case's
/// stated maximum, which already accounts for the case's own obstructions.
pub fn gpu_length(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let gpu = catalog.resolve(build, Category::Gpu)?;

    let Some(limit) = case.limit("gpu_max_length_mm") else {
        return Some(super::insufficient(
            "gpu_length",
            case,
            "gpu_max_length_mm",
        ));
    };
    let Some(actual) = gpu.dim("length_mm") else {
        return Some(super::insufficient("gpu_length", gpu, "length_mm"));
    };

    let gap = limit - actual;
    let base = if gap < 0.0 {
        Verdict::Incompatible
    } else if gap <= TIGHT_CLEARANCE_MM {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };
    let outcome = uncertainty_outcome(
        case,
        "gpu_max_length_mm",
        uncertainty_outcome(gpu, "length_mm", base),
    );

    let reason_code = match outcome {
        Verdict::Incompatible => "gpu_length_exceeds_clearance",
        Verdict::CompatibleWithDisclaimers => "gpu_length_tight",
        Verdict::Compatible => "gpu_length_ok",
        Verdict::InsufficientData => "insufficient_data",
    };

    let mut findings = source_findings(case, "gpu_max_length_mm", &case.display_name());
    findings.extend(source_findings(gpu, "length_mm", &gpu.display_name()));
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "{} is {:.0} mm long. The {} accepts {:.0} mm. It is {:.0} mm too long and cannot enter the case.",
                gpu.display_name(),
                actual,
                case.display_name(),
                limit,
                gap.abs()
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "{} is {:.0} mm long against a {:.0} mm limit. Only {:.0} mm remains, which no other part may use.",
                gpu.display_name(),
                actual,
                limit,
                gap
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "{:.0} mm card in a {:.0} mm bay: {:.0} mm to spare.",
                actual, limit, gap
            ),
        ),
    });

    let demonstration = demonstration(
        outcome,
        &gpu.id,
        Category::Gpu,
        Axis::Z,
        Shot::GpuLength,
        actual,
        limit,
        gap,
        format!("GPU {:.0} mm", actual),
        format!("Limit {:.0} mm", limit),
    );

    Some(RuleEvaluation {
        rule_id: "gpu_length".to_string(),
        outcome,
        reason_code: reason_code.to_string(),
        evidence: Some(evidence(
            actual,
            limit,
            Unit::Mm,
            &gpu.id,
            Category::Gpu,
            case.is_disputed("gpu_max_length_mm") || gpu.is_disputed("length_mm"),
        )),
        findings,
        demonstration,
    })
}

/// CPU cooler height against the case's stated maximum.
pub fn cooler_height(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let cooler = catalog.resolve(build, Category::Cooler)?;

    let Some(limit) = case.limit("cooler_max_height_mm") else {
        return Some(super::insufficient(
            "cooler_height",
            case,
            "cooler_max_height_mm",
        ));
    };
    let Some(actual) = cooler.dim("height_mm") else {
        return Some(super::insufficient("cooler_height", cooler, "height_mm"));
    };

    let gap = limit - actual;
    let base = if gap < 0.0 {
        Verdict::Incompatible
    } else if gap <= TIGHT_CLEARANCE_MM {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };
    let outcome = uncertainty_outcome(
        case,
        "cooler_max_height_mm",
        uncertainty_outcome(cooler, "height_mm", base),
    );

    let reason_code = match outcome {
        Verdict::Incompatible => "cooler_height_exceeds_clearance",
        Verdict::CompatibleWithDisclaimers => "cooler_height_tight",
        Verdict::Compatible => "cooler_height_ok",
        Verdict::InsufficientData => "insufficient_data",
    };

    let mut findings = source_findings(case, "cooler_max_height_mm", &case.display_name());
    findings.extend(source_findings(cooler, "height_mm", &cooler.display_name()));
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "{} stands {:.0} mm tall against a {:.0} mm limit: {:.0} mm through the side panel.",
                cooler.display_name(),
                actual,
                limit,
                gap.abs()
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "{} stands {:.0} mm tall in a {:.0} mm space. {:.0} mm remains, so the side panel will sit close enough to affect noise.",
                cooler.display_name(),
                actual,
                limit,
                gap
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "{:.0} mm cooler in a {:.0} mm space: {:.0} mm to spare.",
                actual, limit, gap
            ),
        ),
    });

    let demonstration = demonstration(
        outcome,
        &cooler.id,
        Category::Cooler,
        Axis::Y,
        Shot::CoolerHeight,
        actual,
        limit,
        gap,
        format!("Cooler {:.0} mm", actual),
        format!("Limit {:.0} mm", limit),
    );

    Some(RuleEvaluation {
        rule_id: "cooler_height".to_string(),
        outcome,
        reason_code: reason_code.to_string(),
        evidence: Some(evidence(
            actual,
            limit,
            Unit::Mm,
            &cooler.id,
            Category::Cooler,
            case.is_disputed("cooler_max_height_mm") || cooler.is_disputed("height_mm"),
        )),
        findings,
        demonstration,
    })
}

/// PSU body length against the case's stated maximum.
pub fn psu_length(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let psu = catalog.resolve(build, Category::Psu)?;

    let Some(limit) = case.limit("psu_max_length_mm") else {
        return Some(super::insufficient(
            "psu_length",
            case,
            "psu_max_length_mm",
        ));
    };
    let Some(actual) = psu.dim("length_mm") else {
        return Some(super::insufficient("psu_length", psu, "length_mm"));
    };

    let gap = limit - actual;
    let base = if gap < 0.0 {
        Verdict::Incompatible
    } else if gap <= TIGHT_CLEARANCE_MM {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };
    let outcome = uncertainty_outcome(
        case,
        "psu_max_length_mm",
        uncertainty_outcome(psu, "length_mm", base),
    );

    let mut findings = source_findings(case, "psu_max_length_mm", &case.display_name());
    findings.extend(source_findings(psu, "length_mm", &psu.display_name()));
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "{} is {:.0} mm deep against a {:.0} mm bay: {:.0} mm too long.",
                psu.display_name(),
                actual,
                limit,
                gap.abs()
            ),
        ),
        Verdict::CompatibleWithDisclaimers => {
            finding(
                Severity::Warning,
                format!(
                    "{} leaves {:.0} mm of cable space in the PSU bay.",
                    psu.display_name(),
                    gap
                ),
            )
        }
        _ => finding(
            Severity::Info,
            format!(
                "{:.0} mm PSU in a {:.0} mm bay: {:.0} mm for cables.",
                actual, limit, gap
            ),
        ),
    });

    Some(RuleEvaluation {
        rule_id: "psu_length".to_string(),
        outcome,
        reason_code: match outcome {
            Verdict::Incompatible => "psu_length_exceeds_clearance",
            Verdict::CompatibleWithDisclaimers => "psu_length_tight",
            Verdict::Compatible => "psu_length_ok",
            Verdict::InsufficientData => "insufficient_data",
        }
        .to_string(),
        evidence: Some(evidence(
            actual,
            limit,
            Unit::Mm,
            &psu.id,
            Category::Psu,
            case.is_disputed("psu_max_length_mm") || psu.is_disputed("length_mm"),
        )),
        findings,
        demonstration: None,
    })
}

/// Builds the demo only for outcomes that need showing.
#[allow(clippy::too_many_arguments)]
fn demonstration(
    outcome: Verdict,
    part_id: &str,
    slot: Category,
    axis: Axis,
    shot: Shot,
    actual: f64,
    limit: f64,
    gap: f64,
    actual_label: String,
    limit_label: String,
) -> Option<crate::demo::DemonstrationSpec> {
    let kind = match outcome {
        Verdict::Compatible | Verdict::InsufficientData => return None,
        Verdict::CompatibleWithDisclaimers => DemoKind::Tight,
        Verdict::Incompatible => DemoKind::Reject,
    };

    Some(
        DemoInput {
            kind,
            part_id,
            slot,
            axis,
            shot,
            actual_mm: actual,
            limit_mm: limit,
            gap_mm: gap,
            actual_label: &actual_label,
            limit_label: &limit_label,
        }
        .build(),
    )
}
