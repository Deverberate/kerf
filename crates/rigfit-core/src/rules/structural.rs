//! Structural rules: sockets, form factors and memory interference.
//!
//! These are categorical comparisons. They carry no numeric evidence, so the
//! receipt has to explain them in words rather than a delta. A missing fact is
//! never read as a mismatch: an absent socket is `INSUFFICIENT_DATA`.

use super::{finding, source_findings};
use crate::evaluate::{RuleEvaluation, Severity};
use crate::model::{BuildState, Category, Unit, Verdict, TIGHT_CLEARANCE_MM};
use crate::Catalog;

pub fn cpu_socket(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let cpu = catalog.resolve(build, Category::Cpu)?;
    let mb = catalog.resolve(build, Category::Motherboard)?;

    let Some(cpu_socket) = cpu.attr("socket") else {
        return Some(super::insufficient_attr("cpu_socket", cpu, "socket"));
    };
    let Some(mb_socket) = mb.attr("socket") else {
        return Some(super::insufficient_attr("cpu_socket", mb, "socket"));
    };

    let matches = cpu_socket.eq_ignore_ascii_case(mb_socket);
    let outcome = if matches {
        Verdict::Compatible
    } else {
        Verdict::Incompatible
    };

    let mut findings = vec![if matches {
        finding(
            Severity::Info,
            format!(
                "{} and {} both use socket {}.",
                cpu.model,
                mb.model,
                cpu_socket.to_uppercase()
            ),
        )
    } else {
        finding(
            Severity::Blocker,
            format!(
                "{} needs socket {}; {} provides {}. There is no adapter — the CPU cannot be installed.",
                cpu.display_name(),
                cpu_socket.to_uppercase(),
                mb.display_name(),
                mb_socket.to_uppercase()
            ),
        )
    }];
    findings.extend(source_findings(cpu, "socket", &cpu.model));

    Some(RuleEvaluation {
        rule_id: "cpu_socket".to_string(),
        outcome,
        reason_code: if matches {
            "cpu_socket_ok"
        } else {
            "cpu_socket_mismatch"
        }
        .to_string(),
        evidence: None,
        findings,
        demonstration: None,
    })
}

pub fn cooler_socket(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let cooler = catalog.resolve(build, Category::Cooler)?;
    let cpu = catalog.resolve(build, Category::Cpu)?;

    let Some(cpu_socket) = cpu.attr("socket") else {
        return Some(super::insufficient_attr("cooler_socket", cpu, "socket"));
    };
    if cooler.attr("socket_support").is_none() {
        return Some(super::insufficient_attr(
            "cooler_socket",
            cooler,
            "socket_support",
        ));
    }

    let supported = cooler.supports_attr_list("socket_support", cpu_socket);
    let outcome = if supported {
        Verdict::Compatible
    } else {
        Verdict::Incompatible
    };

    Some(RuleEvaluation {
        rule_id: "cooler_socket".to_string(),
        outcome,
        reason_code: if supported {
            "cooler_socket_ok"
        } else {
            "cooler_socket_unsupported"
        }
        .to_string(),
        evidence: None,
        findings: vec![if supported {
            finding(
                Severity::Info,
                format!(
                    "{} is supplied with the {} mounting hardware.",
                    cooler.display_name(),
                    cpu_socket.to_uppercase()
                ),
            )
        } else {
            finding(
                Severity::Blocker,
                format!(
                    "{} does not list socket {} in its mounting kit ({}).",
                    cooler.display_name(),
                    cpu_socket.to_uppercase(),
                    cooler.attr("socket_support").unwrap_or("none")
                ),
            )
        }],
        demonstration: None,
    })
}

pub fn mb_form_factor(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let mb = catalog.resolve(build, Category::Motherboard)?;

    let Some(form_factor) = mb.attr("form_factor") else {
        return Some(super::insufficient_attr(
            "mb_form_factor",
            mb,
            "form_factor",
        ));
    };
    if case.attr("mb_support").is_none() {
        return Some(super::insufficient_attr(
            "mb_form_factor",
            case,
            "mb_support",
        ));
    }

    let supported = case.supports_attr_list("mb_support", form_factor);

    Some(RuleEvaluation {
        rule_id: "mb_form_factor".to_string(),
        outcome: if supported {
            Verdict::Compatible
        } else {
            Verdict::Incompatible
        },
        reason_code: if supported {
            "mb_form_factor_ok"
        } else {
            "mb_form_factor_unsupported"
        }
        .to_string(),
        evidence: None,
        findings: vec![if supported {
            finding(
                Severity::Info,
                format!(
                    "{} accepts {} boards.",
                    case.display_name(),
                    form_factor.to_uppercase()
                ),
            )
        } else {
            finding(
                Severity::Blocker,
                format!(
                    "{} is {} but {} accepts only {}.",
                    mb.display_name(),
                    form_factor.to_uppercase(),
                    case.display_name(),
                    case.attr("mb_support").unwrap_or("nothing")
                ),
            )
        }],
        demonstration: None,
    })
}

pub fn psu_form_factor(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let psu = catalog.resolve(build, Category::Psu)?;

    let Some(form_factor) = psu.attr("form_factor") else {
        return Some(super::insufficient_attr(
            "psu_form_factor",
            psu,
            "form_factor",
        ));
    };
    if case.attr("psu_support").is_none() {
        return Some(super::insufficient_attr(
            "psu_form_factor",
            case,
            "psu_support",
        ));
    }

    let supported = case.supports_attr_list("psu_support", form_factor);

    Some(RuleEvaluation {
        rule_id: "psu_form_factor".to_string(),
        outcome: if supported {
            Verdict::Compatible
        } else {
            Verdict::Incompatible
        },
        reason_code: if supported {
            "psu_form_factor_ok"
        } else {
            "psu_form_factor_unsupported"
        }
        .to_string(),
        evidence: None,
        findings: vec![if supported {
            finding(
                Severity::Info,
                format!(
                    "{} mounts {} form-factor power supplies.",
                    case.display_name(),
                    form_factor.to_uppercase()
                ),
            )
        } else {
            finding(
                Severity::Blocker,
                format!(
                    "{} is {} but {} mounts only {}.",
                    psu.display_name(),
                    form_factor.to_uppercase(),
                    case.display_name(),
                    case.attr("psu_support").unwrap_or("nothing")
                ),
            )
        }],
        demonstration: None,
    })
}

pub fn ram_clearance(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let cooler = catalog.resolve(build, Category::Cooler)?;
    let memory = catalog.resolve(build, Category::Memory)?;

    let Some(height) = memory.dim("height_mm") else {
        return Some(super::insufficient("ram_clearance", memory, "height_mm"));
    };
    let Some(clearance) = cooler.attr("ram_clearance") else {
        return Some(super::insufficient_attr(
            "ram_clearance",
            cooler,
            "ram_clearance",
        ));
    };

    // "full" means the cooler does not overhang the DIMM slots at all.
    if clearance.eq_ignore_ascii_case("full") {
        return Some(RuleEvaluation {
            rule_id: "ram_clearance".to_string(),
            outcome: Verdict::Compatible,
            reason_code: "ram_clearance_ok".to_string(),
            evidence: None,
            findings: vec![finding(
                Severity::Info,
                format!(
                    "{} does not overhang the memory slots, so {:.0} mm modules clear.",
                    cooler.display_name(),
                    height
                ),
            )],
            demonstration: None,
        });
    }

    let Ok(limit) = clearance.parse::<f64>() else {
        return Some(super::insufficient_attr(
            "ram_clearance",
            cooler,
            "ram_clearance",
        ));
    };

    let gap = limit - height;
    let base = if gap < 0.0 {
        Verdict::Incompatible
    } else if gap <= TIGHT_CLEARANCE_MM {
        Verdict::CompatibleWithDisclaimers
    } else {
        Verdict::Compatible
    };
    let outcome = super::uncertainty_outcome(
        memory,
        "height_mm",
        super::uncertainty_outcome(cooler, "ram_clearance", base),
    );

    let mut findings = source_findings(memory, "height_mm", &memory.display_name());
    findings.push(match outcome {
        Verdict::Incompatible => finding(
            Severity::Blocker,
            format!(
                "{} allows {:.0} mm of memory height; {} is {:.0} mm tall and will foul the cooler.",
                cooler.display_name(),
                limit,
                memory.display_name(),
                height
            ),
        ),
        Verdict::CompatibleWithDisclaimers => finding(
            Severity::Warning,
            format!(
                "{} allows {:.0} mm of memory height against {:.0} mm modules: {:.0} mm of margin.",
                cooler.display_name(),
                limit,
                height,
                gap
            ),
        ),
        _ => finding(
            Severity::Info,
            format!(
                "{} allows {:.0} mm of memory height against {:.0} mm modules.",
                cooler.display_name(),
                limit,
                height
            ),
        ),
    });

    Some(RuleEvaluation {
        rule_id: "ram_clearance".to_string(),
        outcome,
        reason_code: match outcome {
            Verdict::Incompatible => "ram_clearance_exceeded",
            Verdict::CompatibleWithDisclaimers => "ram_clearance_tight",
            Verdict::Compatible => "ram_clearance_ok",
            Verdict::InsufficientData => "insufficient_data",
        }
        .to_string(),
        evidence: Some(super::evidence(
            height,
            limit,
            Unit::Mm,
            &memory.id,
            Category::Memory,
            memory.is_disputed("height_mm"),
        )),
        findings,
        demonstration: None,
    })
}
