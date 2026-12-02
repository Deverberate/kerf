//! Electrical rules: load estimation, manufacturer PSU floors and connectors.

use super::{evidence, finding, source_findings, uncertainty_outcome};
use crate::evaluate::{NotModelledDisclosure, RuleEvaluation, Severity};
use crate::model::{BuildState, Category, Component, Confidence, Unit, Verdict, VerificationStatus};
use crate::Catalog;

/// Check A: estimated system load against rated PSU wattage.
///
/// Preserves the authorized Ryzen 5 7600 65 W TDP fallback and 100 W platform
/// allowance assumption while retiring the arbitrary 80% universal warning cutoff.
pub fn psu_load_estimate(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let psu = catalog.resolve(build, Category::Psu)?;

    let Some(watts) = psu.dim("wattage_w") else {
        return Some(super::insufficient("psu_load_estimate", psu, "wattage_w"));
    };

    let power = crate::power::estimate(catalog, build);

    // Return INSUFFICIENT_DATA only when neither a usable input nor an
    // authorized fallback is available.
    if !power.missing.is_empty() {
        return Some(RuleEvaluation {
            rule_id: "psu_load_estimate".to_string(),
            outcome: Verdict::InsufficientData,
            reason_code: "insufficient_data".to_string(),
            evidence: None,
            findings: vec![finding(
                Severity::Warning,
                format!(
                    "The load estimate is incomplete: {}. RigFit will not size capacity against an incomplete floor.",
                    power.missing.join("; ")
                ),
            )],
            demonstration: None,
        });
    }

    if power.total_w <= 0.0 {
        return Some(super::insufficient("psu_load_estimate", psu, "wattage_w"));
    }

    let load = power.total_w;
    let ratio = load / watts;
    let base = if load > watts {
        Verdict::Incompatible
    } else {
        Verdict::Compatible
    };
    let outcome = uncertainty_outcome(psu, "wattage_w", base);

    let mut findings = source_findings(psu, "wattage_w", &psu.display_name());
    findings.push(finding(
        Severity::Info,
        format!("Estimated load basis: {}.", power.basis),
    ));
    for caveat in &power.caveats {
        findings.push(finding(Severity::Info, caveat.clone()));
    }
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "Estimated load is about {:.0} W against a {:.0} W supply ({:.0}% of rated capacity). Estimated draw exceeds supply output.",
                load,
                watts,
                ratio * 100.0
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "Estimated load is about {:.0} W against a {:.0} W supply ({:.0}% of rated capacity), based on uncertain PSU rating data.",
                load,
                watts,
                ratio * 100.0
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "Estimated load is about {:.0} W against a {:.0} W supply ({:.0}% of rated capacity).",
                load,
                watts,
                ratio * 100.0
            ),
        ),
    });

    Some(RuleEvaluation {
        rule_id: "psu_load_estimate".to_string(),
        outcome,
        reason_code: match outcome {
            Verdict::Incompatible => "psu_capacity_exceeded",
            Verdict::CompatibleWithDisclaimers => "psu_load_estimate_uncertain",
            Verdict::Compatible => "psu_load_estimate_ok",
            Verdict::InsufficientData => "insufficient_data",
        }
        .to_string(),
        evidence: Some(evidence(
            load,
            watts,
            Unit::Watt,
            &psu.id,
            Category::Psu,
            psu.is_disputed("wattage_w"),
        )),
        findings,
        demonstration: None,
    })
}

enum ThresholdState {
    Published(f64),
    ExplicitlyUnpublished,
    NotYetVerified,
}

fn classify_psu_threshold(component: &Component, key: &str) -> ThresholdState {
    let specs = component.all_specs(key);
    if specs.is_empty() {
        return ThresholdState::NotYetVerified;
    }

    if let Some(val) = component.dim(key) {
        let all_verified = specs.iter().all(|s| {
            s.value.is_none() || s.provenance.verification != VerificationStatus::Unverified
        });
        if all_verified {
            return ThresholdState::Published(val);
        }
        return ThresholdState::NotYetVerified;
    }

    // `value == None`: distinguish checked OEM pages (SourceAccessed/CrossChecked
    // with https URL) from NotYetVerified.
    let explicitly_checked = specs.iter().any(|s| {
        s.provenance.confidence == Confidence::Unknown
            && s.provenance.verification != VerificationStatus::Unverified
            && s.provenance.source_url.is_some()
    });
    if explicitly_checked {
        ThresholdState::ExplicitlyUnpublished
    } else {
        ThresholdState::NotYetVerified
    }
}

/// Check B: component manufacturer minimum and recommended PSU requirements.
///
/// Evaluates independently published thresholds without inventing missing minimums.
pub fn mfg_psu_requirement(
    catalog: &Catalog,
    build: &BuildState,
) -> (Option<RuleEvaluation>, Option<NotModelledDisclosure>) {
    let Some(psu) = catalog.resolve(build, Category::Psu) else {
        return (None, None);
    };
    let Some(gpu) = catalog.resolve(build, Category::Gpu) else {
        return (None, None);
    };

    let Some(watts) = psu.dim("wattage_w") else {
        return (
            Some(super::insufficient("mfg_psu_requirement", psu, "wattage_w")),
            None,
        );
    };

    let min_state = classify_psu_threshold(gpu, "psu_min_w");
    let rec_state = classify_psu_threshold(gpu, "psu_rec_w");

    match (&min_state, &rec_state) {
        (ThresholdState::NotYetVerified, _) | (_, ThresholdState::NotYetVerified) => (
            Some(RuleEvaluation {
                rule_id: "mfg_psu_requirement".to_string(),
                outcome: Verdict::InsufficientData,
                reason_code: "psu_requirement_unverified".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Warning,
                    format!(
                        "{} has unverified manufacturer PSU requirement data. RigFit will not infer a requirement.",
                        gpu.display_name()
                    ),
                )],
                demonstration: None,
            }),
            None,
        ),
        (ThresholdState::ExplicitlyUnpublished, ThresholdState::ExplicitlyUnpublished) => (
            None,
            Some(NotModelledDisclosure {
                scope: "mfg_psu_requirement".to_string(),
                slot: Some(Category::Gpu),
                component_id: Some(gpu.id.clone()),
                message: format!(
                    "{} does not publish minimum or recommended PSU wattage on the reviewed specification page.",
                    gpu.display_name()
                ),
            }),
        ),
        (ThresholdState::Published(min_w), ThresholdState::Published(rec_w)) => {
            let mut findings = source_findings(psu, "wattage_w", &psu.display_name());
            findings.extend(source_findings(gpu, "psu_min_w", &gpu.display_name()));
            findings.extend(source_findings(gpu, "psu_rec_w", &gpu.display_name()));

            let (outcome, reason_code, target_w) = if watts < *min_w {
                findings.push(finding(
                    Severity::Blocker,
                    format!(
                        "{} ({:.0} W) is below {}'s published {:.0} W minimum PSU requirement (recommended {:.0} W).",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        min_w,
                        rec_w
                    ),
                ));
                (Verdict::Incompatible, "psu_below_mfg_minimum", *min_w)
            } else if watts < *rec_w {
                findings.push(finding(
                    Severity::Warning,
                    format!(
                        "{} ({:.0} W) meets {}'s {:.0} W minimum PSU requirement but sits below the {:.0} W recommended PSU.",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        min_w,
                        rec_w
                    ),
                ));
                (
                    Verdict::CompatibleWithDisclaimers,
                    "psu_below_mfg_recommended",
                    *rec_w,
                )
            } else {
                findings.push(finding(
                    Severity::Info,
                    format!(
                        "{} ({:.0} W) meets {}'s {:.0} W recommended PSU (minimum {:.0} W).",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        rec_w,
                        min_w
                    ),
                ));
                (
                    uncertainty_outcome(
                        gpu,
                        "psu_rec_w",
                        uncertainty_outcome(psu, "wattage_w", Verdict::Compatible),
                    ),
                    "psu_meets_mfg_recommended",
                    *rec_w,
                )
            };

            (
                Some(RuleEvaluation {
                    rule_id: "mfg_psu_requirement".to_string(),
                    outcome,
                    reason_code: reason_code.to_string(),
                    evidence: Some(evidence(
                        watts,
                        target_w,
                        Unit::Watt,
                        &psu.id,
                        Category::Psu,
                        psu.is_disputed("wattage_w") || gpu.is_disputed("psu_rec_w"),
                    )),
                    findings,
                    demonstration: None,
                }),
                None,
            )
        }
        (ThresholdState::ExplicitlyUnpublished, ThresholdState::Published(rec_w)) => {
            let mut findings = source_findings(psu, "wattage_w", &psu.display_name());
            findings.extend(source_findings(gpu, "psu_rec_w", &gpu.display_name()));

            let (outcome, reason_code) = if watts >= *rec_w {
                findings.push(finding(
                    Severity::Info,
                    format!(
                        "{} ({:.0} W) meets {}'s {:.0} W recommended PSU; OEM does not publish a separate minimum figure.",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        rec_w
                    ),
                ));
                (
                    uncertainty_outcome(
                        gpu,
                        "psu_rec_w",
                        uncertainty_outcome(psu, "wattage_w", Verdict::Compatible),
                    ),
                    "psu_meets_mfg_recommended",
                )
            } else {
                findings.push(finding(
                    Severity::Warning,
                    format!(
                        "{} ({:.0} W) is below {}'s {:.0} W recommended PSU; OEM does not publish a separate minimum figure.",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        rec_w
                    ),
                ));
                (
                    Verdict::CompatibleWithDisclaimers,
                    "psu_below_mfg_recommended_min_unpublished",
                )
            };

            (
                Some(RuleEvaluation {
                    rule_id: "mfg_psu_requirement".to_string(),
                    outcome,
                    reason_code: reason_code.to_string(),
                    evidence: Some(evidence(
                        watts,
                        *rec_w,
                        Unit::Watt,
                        &psu.id,
                        Category::Psu,
                        psu.is_disputed("wattage_w") || gpu.is_disputed("psu_rec_w"),
                    )),
                    findings,
                    demonstration: None,
                }),
                None,
            )
        }
        (ThresholdState::Published(min_w), ThresholdState::ExplicitlyUnpublished) => {
            let mut findings = source_findings(psu, "wattage_w", &psu.display_name());
            findings.extend(source_findings(gpu, "psu_min_w", &gpu.display_name()));

            let (outcome, reason_code) = if watts < *min_w {
                findings.push(finding(
                    Severity::Blocker,
                    format!(
                        "{} ({:.0} W) is below {}'s {:.0} W minimum PSU requirement.",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        min_w
                    ),
                ));
                (Verdict::Incompatible, "psu_below_mfg_minimum")
            } else {
                findings.push(finding(
                    Severity::Warning,
                    format!(
                        "{} ({:.0} W) meets {}'s {:.0} W minimum PSU requirement; OEM does not publish a separate recommended wattage.",
                        psu.display_name(),
                        watts,
                        gpu.display_name(),
                        min_w
                    ),
                ));
                (
                    Verdict::CompatibleWithDisclaimers,
                    "psu_meets_min_rec_unpublished",
                )
            };

            (
                Some(RuleEvaluation {
                    rule_id: "mfg_psu_requirement".to_string(),
                    outcome,
                    reason_code: reason_code.to_string(),
                    evidence: Some(evidence(
                        watts,
                        *min_w,
                        Unit::Watt,
                        &psu.id,
                        Category::Psu,
                        psu.is_disputed("wattage_w") || gpu.is_disputed("psu_min_w"),
                    )),
                    findings,
                    demonstration: None,
                }),
                None,
            )
        }
    }
}

pub fn gpu_power(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let gpu = catalog.resolve(build, Category::Gpu)?;
    let graph = crate::graph::plan(catalog, build);

    let Some(connection) = graph.connections.iter().find(|c| c.consumer == gpu.id) else {
        // No modelled demand means the card's connector was never declared or
        // is not a shape RigFit knows. That is missing data, not a pass.
        return Some(super::insufficient_attr(
            "gpu_power",
            gpu,
            "power_connector",
        ));
    };

    // Nothing in the build declares this kind of output at all, so we cannot
    // say the card is unpowerable — only that we do not know.
    if !connection.satisfied && graph.supplies.iter().all(|s| s.kind != connection.kind) {
        return Some(RuleEvaluation {
            rule_id: "gpu_power".to_string(),
            outcome: Verdict::InsufficientData,
            reason_code: "insufficient_data".to_string(),
            evidence: None,
            findings: vec![finding(
                Severity::Warning,
                format!(
                    "No selected component declares a {} output, so RigFit cannot confirm the card can be powered.",
                    connection.kind.label()
                ),
            )],
            demonstration: None,
        });
    }

    Some(RuleEvaluation {
        rule_id: "gpu_power".to_string(),
        outcome: if connection.satisfied {
            Verdict::Compatible
        } else {
            Verdict::Incompatible
        },
        reason_code: if connection.satisfied {
            "gpu_power_ok"
        } else {
            "gpu_power_connector_missing"
        }
        .to_string(),
        evidence: Some(evidence(
            connection.required as f64,
            connection.supplied as f64,
            Unit::Count,
            &gpu.id,
            Category::Gpu,
            false,
        )),
        findings: vec![if connection.satisfied {
            finding(
                Severity::Info,
                format!(
                    "{} needs {} {} connector(s); the selected PSU supplies them.",
                    gpu.display_name(),
                    connection.required,
                    connection.kind.label()
                ),
            )
        } else {
            finding(
                Severity::Blocker,
                format!(
                    "{} requires {} {} connector(s); no selected component can provide them.",
                    gpu.display_name(),
                    connection.required,
                    connection.kind.label()
                ),
            )
        }],
        demonstration: None,
    })
}
