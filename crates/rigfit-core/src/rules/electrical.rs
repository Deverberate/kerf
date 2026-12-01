//! Electrical rules: power headroom and connector availability.

use super::{evidence, finding, source_findings};
use crate::evaluate::{RuleEvaluation, Severity};
use crate::model::{BuildState, Category, Unit, Verdict, TIGHT_HEADROOM_RATIO};
use crate::Catalog;

pub fn psu_headroom(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let psu = catalog.resolve(build, Category::Psu)?;

    let Some(watts) = psu.dim("wattage_w") else {
        return Some(super::insufficient("psu_headroom", psu, "wattage_w"));
    };

    let power = crate::power::estimate(catalog, build);

    // A total built on missing inputs is a floor, not an estimate. Sizing
    // headroom against it would be a fabricated answer.
    if !power.missing.is_empty() {
        return Some(RuleEvaluation {
            rule_id: "psu_headroom".to_string(),
            outcome: Verdict::InsufficientData,
            reason_code: "insufficient_data".to_string(),
            evidence: None,
            findings: vec![finding(
                Severity::Warning,
                format!(
                    "The load estimate is incomplete: {}. RigFit will not measure headroom against a floor.",
                    power.missing.join("; ")
                ),
            )],
            demonstration: None,
        });
    }

    if power.total_w <= 0.0 {
        return Some(super::insufficient("psu_headroom", psu, "wattage_w"));
    }

    let load = power.total_w;
    let ratio = load / watts;
    let outcome = if ratio > 1.0 {
        Verdict::Incompatible
    } else if ratio >= TIGHT_HEADROOM_RATIO {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };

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
                "Estimated load is about {:.0} W against a {:.0} W supply ({:.0}% of capacity). The system will shut down under load.",
                load,
                watts,
                ratio * 100.0
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "Estimated load is about {:.0} W against {:.0} W ({:.0}% of capacity). Only {:.0} W of headroom remains, which leaves no room for transient spikes or upgrades.",
                load,
                watts,
                ratio * 100.0,
                watts - load
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "Estimated load is about {:.0} W against {:.0} W ({:.0}% of capacity).",
                load,
                watts,
                ratio * 100.0
            ),
        ),
    });

    Some(RuleEvaluation {
        rule_id: "psu_headroom".to_string(),
        outcome,
        reason_code: match outcome {
            Verdict::Incompatible => "psu_capacity_exceeded",
            Verdict::CompatibleWithDisclaimers => "psu_headroom_low",
            Verdict::Compatible => "psu_headroom_ok",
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
