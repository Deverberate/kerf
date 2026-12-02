//! Compatibility rules.
//!
//! Every rule is a pure function `(&Catalog, &BuildState) -> Option<RuleEvaluation>`.
//! Returning `None` means the rule could not run because a required part is
//! missing — never that the build passed. Returning `Some` with
//! `Verdict::InsufficientData` means the parts are all there but the numbers
//! needed to answer the question are not, which is a result in its own right.

pub mod clearance;
pub mod electrical;
pub mod structural;

use crate::demo::{Axis, DemoInput, DemoKind, DemonstrationSpec, Shot};
use crate::evaluate::{Evidence, Finding, NotModelledDisclosure, RuleEvaluation, Severity};
use crate::model::{BuildState, Category, Component, Unit, Verdict};
use crate::Catalog;

/// Runs every evaluated rule and returns any product-boundary disclosures for
/// specifications intentionally left unmodelled (e.g. slot-only GPU axes).
pub fn run_all_with_boundaries(
    catalog: &Catalog,
    build: &BuildState,
) -> (Vec<RuleEvaluation>, Vec<NotModelledDisclosure>) {
    let mut rules = Vec::with_capacity(14);
    let mut not_modelled = Vec::new();

    rules.extend(clearance::gpu_length(catalog, build));

    let (gpu_h_rule, gpu_h_disc) = clearance::gpu_height(catalog, build);
    rules.extend(gpu_h_rule);
    not_modelled.extend(gpu_h_disc);

    let (gpu_t_rule, gpu_t_disc) = clearance::gpu_thickness(catalog, build);
    rules.extend(gpu_t_rule);
    not_modelled.extend(gpu_t_disc);

    rules.extend(clearance::cooler_height(catalog, build));
    rules.extend(clearance::psu_length(catalog, build));
    rules.extend(structural::cpu_socket(catalog, build));
    rules.extend(structural::cooler_socket(catalog, build));
    rules.extend(structural::mb_form_factor(catalog, build));
    rules.extend(structural::psu_form_factor(catalog, build));
    rules.extend(structural::ram_clearance(catalog, build));
    rules.extend(structural::riser_generation(catalog, build));
    rules.extend(electrical::psu_load_estimate(catalog, build));

    let (mfg_psu_rule, mfg_psu_disc) = electrical::mfg_psu_requirement(catalog, build);
    rules.extend(mfg_psu_rule);
    not_modelled.extend(mfg_psu_disc);

    rules.extend(electrical::gpu_power(catalog, build));

    (rules, not_modelled)
}

/// Runs every rule that has enough information to produce a verdict.
pub fn run_all(catalog: &Catalog, build: &BuildState) -> Vec<RuleEvaluation> {
    run_all_with_boundaries(catalog, build).0
}

pub(crate) fn evidence(
    actual: f64,
    limit: f64,
    unit: Unit,
    part_id: &str,
    slot: Category,
    disputed: bool,
) -> Evidence {
    Evidence {
        actual,
        limit,
        // One convention everywhere: actual minus limit. Positive exceeds.
        delta: actual - limit,
        unit,
        part_id: part_id.to_string(),
        slot,
        disputed,
    }
}

/// A rule that cannot compute an answer from sourced numbers.
///
/// This is a first-class result, not a skip: `INSUFFICIENT_DATA` outranks a
/// disclaimer and is never treated as a pass.
pub(crate) fn insufficient(rule_id: &str, component: &Component, key: &str) -> RuleEvaluation {
    let detail = if component.is_unknown(key) {
        "declares this figure unknown"
    } else if component.declares(key) {
        "records this figure without a usable number"
    } else {
        "does not declare this figure"
    };

    RuleEvaluation {
        rule_id: rule_id.to_string(),
        outcome: Verdict::InsufficientData,
        reason_code: "insufficient_data".to_string(),
        evidence: None,
        findings: vec![finding(
            Severity::Warning,
            format!(
                "{} {detail} ({key}). RigFit cannot verify this constraint, so it does not claim the component fits.",
                component.display_name()
            ),
        )],
        demonstration: None,
    }
}

/// The categorical counterpart of [`insufficient`]: a fact the comparison needs
/// (a socket, a form factor) was never declared.
pub(crate) fn insufficient_attr(
    rule_id: &str,
    component: &Component,
    key: &str,
) -> RuleEvaluation {
    RuleEvaluation {
        rule_id: rule_id.to_string(),
        outcome: Verdict::InsufficientData,
        reason_code: "insufficient_data".to_string(),
        evidence: None,
        findings: vec![finding(
            Severity::Warning,
            format!(
                "{} does not declare {key}. RigFit cannot verify this constraint, so it does not claim the component fits.",
                component.display_name()
            ),
        )],
        demonstration: None,
    }
}

pub(crate) fn finding(severity: Severity, message: impl Into<String>) -> Finding {
    Finding {
        severity,
        message: message.into(),
    }
}

/// Emits a warning when a component holds competing sources for a spec, or when
/// the value behind a verdict is not a plain manufacturer measurement.
pub(crate) fn source_findings(component: &Component, key: &str, label: &str) -> Vec<Finding> {
    let specs = component.all_specs(key);
    let mut findings = Vec::new();

    if specs.len() > 1 {
        let detail = specs
            .iter()
            .map(|s| match (&s.value, &s.provenance.source_url) {
                (Some(v), Some(url)) => format!("{v:.1} ({url})"),
                (Some(v), None) => format!("{v:.1} (no source URL)"),
                (None, _) => "unknown".to_string(),
            })
            .collect::<Vec<_>>()
            .join(" vs ");
        findings.push(finding(
            Severity::Warning,
            format!(
                "Sources disagree for {label} on {key}: {detail}. Both claims are kept and the most restrictive one is used."
            ),
        ));
    }

    if specs
        .iter()
        .any(|s| s.provenance.confidence == crate::model::Confidence::Unknown)
    {
        findings.push(finding(
            Severity::Warning,
            format!(
                "{label}: {key} is explicitly unknown, and is treated as such rather than guessed."
            ),
        ));
    } else if let Some(spec) = specs.first() {
        if spec.provenance.confidence.is_weak() {
            let note = spec
                .provenance
                .note
                .as_deref()
                .unwrap_or("no further detail recorded");
            findings.push(finding(
                Severity::Warning,
                format!(
                    "{label}: {key} is {} rather than a manufacturer measurement ({note}).",
                    spec.provenance.confidence.label()
                ),
            ));
        }
    }

    findings
}

/// A clean pass is not allowed when the number that produced it is uncertain.
pub(crate) fn uncertainty_outcome(component: &Component, key: &str, outcome: Verdict) -> Verdict {
    if outcome != Verdict::Compatible {
        return outcome;
    }
    let weak = component
        .weakest_confidence(key)
        .map(|c| c.is_weak())
        .unwrap_or(false);
    if weak || component.is_disputed(key) {
        Verdict::CompatibleWithDisclaimers
    } else {
        outcome
    }
}

/// Emits spatial demonstrations for passing (Seat), tight-fit (Tight), and failed (Reject) fits.
#[allow(clippy::too_many_arguments)]
pub(crate) fn demonstration(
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
) -> Option<DemonstrationSpec> {
    let kind = match outcome {
        Verdict::InsufficientData => return None,
        Verdict::Compatible => DemoKind::Seat,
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
