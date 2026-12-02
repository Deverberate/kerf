//! Structural rules: sockets, form factors and memory interference.
//!
//! These are categorical comparisons. They carry no numeric evidence, so the
//! receipt has to explain them in words rather than a delta. A missing fact is
//! never read as a mismatch: an absent socket is `INSUFFICIENT_DATA`.

use super::{demonstration, finding, source_findings};
use crate::demo::{Axis, Shot};
use crate::evaluate::{RuleEvaluation, Severity};
use crate::model::{
    BiosPcieLinkSpeed, BuildState, Category, Component, GpuOrientation, Unit, Verdict,
};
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
                "{} allows {:.0} mm of memory height against {:.0} mm modules ({:.0} mm clearance).",
                cooler.display_name(),
                limit,
                height,
                gap
            ),
        ),
    });

    let demo = demonstration(
        outcome,
        &memory.id,
        Category::Memory,
        Axis::Y,
        Shot::CoolerHeight,
        height,
        limit,
        gap,
        format!("RAM {:.0} mm", height),
        format!("Cooler RAM limit {:.0} mm", limit),
    );

    Some(RuleEvaluation {
        rule_id: "ram_clearance".to_string(),
        outcome,
        reason_code: match outcome {
            Verdict::Incompatible => "ram_clearance_exceeded",
            Verdict::CompatibleWithDisclaimers => "ram_clearance_disclaimed",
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
        demonstration: demo,
    })
}

/// Evaluates standard-layout and optional-vertical PCIe riser requirements,
/// SKU/variant generation ambiguity, and NR200P-specific BIOS Gen3 requirements.
pub fn riser_generation(catalog: &Catalog, build: &BuildState) -> Option<RuleEvaluation> {
    let case = catalog.resolve(build, Category::Case)?;
    let gpu = catalog.resolve(build, Category::Gpu)?;

    // GpuOrientation selects the case's standard vs optional-vertical mounting configuration
    // (never conflated with OEM physical descriptions such as sandwich-bay card posture).
    let (mount_key, mount_label, missing_code) = match build.effective_gpu_orientation() {
        GpuOrientation::Horizontal => (
            "standard_mount_requires_riser",
            "standard GPU installation",
            "standard_riser_missing",
        ),
        GpuOrientation::Vertical => (
            "vertical_mount_requires_riser",
            "vertical GPU mounting",
            "vertical_riser_missing",
        ),
    };

    let Some(requires_riser) = case.bool_fact(mount_key) else {
        return Some(insufficient_riser(format!(
            "{} does not declare a verified {mount_key} topology fact; RigFit cannot confirm whether its {mount_label} requires a PCIe riser.",
            case.display_name()
        )));
    };

    if !requires_riser {
        // Direct motherboard PCIe x16 slot installation does not use a riser cable.
        return None;
    }

    match build.uses_riser {
        None => {
            return Some(insufficient_riser(format!(
                "{} requires a PCIe riser cable for {mount_label} ({mount_key}), and uses_riser is unconfirmed.",
                case.display_name()
            )));
        }
        Some(false) => {
            return Some(RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::Incompatible,
                reason_code: missing_code.to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Blocker,
                    format!(
                        "{} requires a PCIe riser cable for {mount_label}, but no riser is installed in this build (uses_riser = false).",
                        case.display_name()
                    ),
                )],
                demonstration: None,
            });
        }
        Some(true) => {}
    }

    let Some(riser_included) = case.bool_fact("riser_included") else {
        return Some(insufficient_riser(format!(
            "{} has an unverified riser_included fact; RigFit cannot determine whether an OEM or aftermarket riser is used.",
            case.display_name()
        )));
    };

    if !riser_included {
        return Some(insufficient_riser(format!(
            "{} does not include a riser cable (riser_included = false); an optional vertical kit or aftermarket riser's PCIe generation is unknown/unmodelled.",
            case.display_name()
        )));
    }

    let Some(gpu_gen_str) = gpu.attr("pcie_gen") else {
        return Some(super::insufficient_attr(
            "riser_generation",
            gpu,
            "pcie_gen",
        ));
    };
    let Ok(gpu_gen) = gpu_gen_str.parse::<f64>() else {
        return Some(super::insufficient_attr(
            "riser_generation",
            gpu,
            "pcie_gen",
        ));
    };

    let Some(riser_gen_str) = case.attr("riser_pcie_gen") else {
        return Some(eval_unpinned_riser_variants(
            catalog, build, case, gpu, gpu_gen,
        ));
    };
    let Ok(riser_gen) = riser_gen_str.parse::<f64>() else {
        return Some(insufficient_riser(format!(
            "{} records an unparseable riser_pcie_gen ({riser_gen_str}).",
            case.display_name()
        )));
    };

    let bios_gen3_required = case
        .bool_fact("riser_bios_gen3_required")
        .unwrap_or(false);

    if bios_gen3_required {
        let Some(mb) = catalog.resolve(build, Category::Motherboard) else {
            return Some(insufficient_riser(format!(
                "{}'s included PCIe {:.0}.0 riser requires BIOS Gen3 link configuration when paired with Gen4+ hardware, so a motherboard must be verified.",
                case.display_name(),
                riser_gen
            )));
        };

        let mb_gen = mb
            .attr("pcie_x16_gen")
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(gpu_gen);

        let needs_downgrade = gpu_gen > riser_gen || mb_gen > riser_gen;
        if !needs_downgrade {
            return Some(RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::Compatible,
                reason_code: "riser_generation_ok".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Info,
                    format!(
                        "{} GPU, {} slot and {} included PCIe {:.0}.0 riser match at PCIe {:.0}.0.",
                        gpu.display_name(),
                        mb.display_name(),
                        case.display_name(),
                        riser_gen,
                        riser_gen
                    ),
                )],
                demonstration: None,
            });
        }

        let Some(supports_downgrade) = mb.bool_fact("supports_pcie_link_downgrade") else {
            return Some(insufficient_riser(format!(
                "{} documents a manual BIOS PCIe Gen3 configuration requirement for its included PCIe {:.0}.0 riser (riser_bios_gen3_required), and {}'s supports_pcie_link_downgrade capability is unverified.",
                case.display_name(),
                riser_gen,
                mb.display_name()
            )));
        };

        if !supports_downgrade {
            return Some(RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::Incompatible,
                reason_code: "pcie_link_downgrade_unsupported".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Blocker,
                    format!(
                        "{} does not support PCIe x16 link-speed downgrade, preventing required BIOS Gen3 operation with {}'s included PCIe {:.0}.0 riser.",
                        mb.display_name(),
                        case.display_name(),
                        riser_gen
                    ),
                )],
                demonstration: None,
            });
        }

        return Some(match build.effective_bios_pcie_link_speed() {
            BiosPcieLinkSpeed::Unknown => insufficient_riser(format!(
                "{} supports PCIe link downgrade for {}'s included PCIe {:.0}.0 riser, but the build's BIOS PCIe link speed is unknown; confirm Auto or Gen3.",
                mb.display_name(),
                case.display_name(),
                riser_gen
            )),
            BiosPcieLinkSpeed::Gen4 | BiosPcieLinkSpeed::Gen5 => RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::Incompatible,
                reason_code: "riser_bios_gen_mismatch".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Blocker,
                    format!(
                        "BIOS PCIe link speed is forced above Gen3 on a PCIe {:.0}.0 GPU / PCIe {:.0}.0 slot, conflicting with {}'s BIOS Gen3 riser requirement.",
                        gpu_gen,
                        mb_gen,
                        case.display_name()
                    ),
                )],
                demonstration: None,
            },
            BiosPcieLinkSpeed::Auto => RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::CompatibleWithDisclaimers,
                reason_code: "riser_bios_gen3_setup_required".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Warning,
                    format!(
                        "{} supports PCIe link downgrade, and BIOS is currently Auto. Cooler Master requires manually setting PCIe x16 link speed to Gen3 in BIOS before booting vertically; GPU operates at PCIe {:.0}.0 bandwidth.",
                        mb.display_name(),
                        riser_gen
                    ),
                )],
                demonstration: None,
            },
            BiosPcieLinkSpeed::Gen3 => RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::CompatibleWithDisclaimers,
                reason_code: "riser_pcie_gen3_downgrade".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Warning,
                    format!(
                        "PCIe {:.0}.0 GPU operates at PCIe {:.0}.0 x16 bandwidth over {}'s included riser with BIOS set to Gen3.",
                        gpu_gen,
                        riser_gen,
                        case.display_name()
                    ),
                )],
                demonstration: None,
            },
        });
    }

    if gpu_gen > riser_gen {
        return Some(RuleEvaluation {
            rule_id: "riser_generation".to_string(),
            outcome: Verdict::CompatibleWithDisclaimers,
            reason_code: "riser_bandwidth_downgrade".to_string(),
            evidence: None,
            findings: vec![finding(
                Severity::Warning,
                format!(
                    "{} (PCIe {:.0}.0) exceeds {}'s included PCIe {:.0}.0 riser specification; PCIe negotiates at Gen{:.0} bandwidth and may require motherboard BIOS link-speed configuration.",
                    gpu.display_name(),
                    gpu_gen,
                    case.display_name(),
                    riser_gen,
                    riser_gen
                ),
            )],
            demonstration: None,
        });
    }

    Some(RuleEvaluation {
        rule_id: "riser_generation".to_string(),
        outcome: Verdict::Compatible,
        reason_code: "riser_generation_ok".to_string(),
        evidence: None,
        findings: vec![finding(
            Severity::Info,
            format!(
                "{} (PCIe {:.0}.0) is supported at full link generation by {}'s included PCIe {:.0}.0 riser.",
                gpu.display_name(),
                gpu_gen,
                case.display_name(),
                riser_gen
            ),
        )],
        demonstration: None,
    })
}

fn eval_unpinned_riser_variants(
    catalog: &Catalog,
    build: &BuildState,
    case: &Component,
    gpu: &Component,
    gpu_gen: f64,
) -> RuleEvaluation {
    let Some(possible_raw) = case.attr("riser_possible_pcie_gens") else {
        return insufficient_riser(format!(
            "{} includes a riser whose PCIe generation is not pinned to a single variant (riser_pcie_gen absent).",
            case.display_name()
        ));
    };

    let parsed: Option<Vec<f64>> = possible_raw
        .split(',')
        .map(|s| s.trim().parse::<f64>().ok())
        .collect();
    let Some(gens) = parsed.filter(|v| !v.is_empty()) else {
        return insufficient_riser(format!(
            "{} declares an unparseable riser_possible_pcie_gens ({possible_raw}).",
            case.display_name()
        ));
    };

    let min_gen = gens.iter().copied().fold(f64::INFINITY, f64::min);
    let max_gen = gens.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let formatted_variants = gens
        .iter()
        .map(|g| format!("PCIe {g:.0}.0"))
        .collect::<Vec<_>>()
        .join(" / ");

    match build.effective_bios_pcie_link_speed() {
        BiosPcieLinkSpeed::Gen3 => {
            // Every possible shipping riser variant must support at least Gen3.
            if min_gen < 3.0 {
                return insufficient_riser(format!(
                    "{} ships with unpinned riser variants ({formatted_variants}); variant PCIe {:.0}.0 cannot support an explicitly configured PCIe 3.0 link.",
                    case.display_name(),
                    min_gen
                ));
            }

            let mb = catalog.resolve(build, Category::Motherboard);
            let mb_gen = mb
                .and_then(|m| m.attr("pcie_x16_gen"))
                .and_then(|s| s.parse::<f64>().ok());
            let needs_downgrade = gpu_gen > 3.0 || mb_gen.is_some_and(|m| m > 3.0);

            if needs_downgrade {
                let Some(mb) = mb else {
                    return insufficient_riser(format!(
                        "{} has unpinned riser variants ({formatted_variants}) with BIOS set to Gen3; a motherboard is required to verify PCIe link-speed downgrade capability.",
                        case.display_name()
                    ));
                };

                match mb.bool_fact("supports_pcie_link_downgrade") {
                    None => {
                        return insufficient_riser(format!(
                            "{} has unpinned riser variants ({formatted_variants}) and BIOS is set to Gen3, but {}'s supports_pcie_link_downgrade capability is unverified.",
                            case.display_name(),
                            mb.display_name()
                        ));
                    }
                    Some(false) => {
                        return RuleEvaluation {
                            rule_id: "riser_generation".to_string(),
                            outcome: Verdict::Incompatible,
                            reason_code: "pcie_link_downgrade_unsupported".to_string(),
                            evidence: None,
                            findings: vec![finding(
                                Severity::Blocker,
                                format!(
                                    "{} does not support PCIe link-speed downgrade, preventing explicit BIOS Gen3 operation across {}'s riser variants ({formatted_variants}).",
                                    mb.display_name(),
                                    case.display_name()
                                ),
                            )],
                            demonstration: None,
                        };
                    }
                    Some(true) => {}
                }
            }

            let ceiling_note = if gpu_gen > 3.0 {
                format!(
                    "{} (PCIe {:.0}.0) will operate at a PCIe 3.0 bandwidth ceiling.",
                    gpu.display_name(),
                    gpu_gen
                )
            } else {
                "Effective PCIe link ceiling is PCIe 3.0.".to_string()
            };

            RuleEvaluation {
                rule_id: "riser_generation".to_string(),
                outcome: Verdict::CompatibleWithDisclaimers,
                reason_code: "riser_variant_gen3_downgrade_ok".to_string(),
                evidence: None,
                findings: vec![finding(
                    Severity::Warning,
                    format!(
                        "{} ships with unpinned riser variants ({formatted_variants}). All documented variants support the explicitly configured PCIe 3.0 link with verified motherboard downgrade support. {ceiling_note}",
                        case.display_name()
                    ),
                )],
                demonstration: None,
            }
        }
        BiosPcieLinkSpeed::Gen4 | BiosPcieLinkSpeed::Gen5 => {
            let configured_gen = if build.effective_bios_pcie_link_speed() == BiosPcieLinkSpeed::Gen4
            {
                4.0
            } else {
                5.0
            };

            if max_gen < configured_gen {
                return RuleEvaluation {
                    rule_id: "riser_generation".to_string(),
                    outcome: Verdict::Incompatible,
                    reason_code: "riser_bios_gen_mismatch".to_string(),
                    evidence: None,
                    findings: vec![finding(
                        Severity::Blocker,
                        format!(
                            "BIOS PCIe link speed is forced to Gen{:.0}, exceeding every documented {} riser variant ({formatted_variants}).",
                            configured_gen,
                            case.display_name()
                        ),
                    )],
                    demonstration: None,
                };
            }

            if min_gen < configured_gen {
                return insufficient_riser(format!(
                    "{} ships with unpinned riser variants ({formatted_variants}); variant PCIe {:.0}.0 cannot support forced BIOS Gen{:.0} without SKU pinning.",
                    case.display_name(),
                    min_gen,
                    configured_gen
                ));
            }

            // Every possible variant >= configured_gen (and gpu_gen check)
            if gpu_gen <= min_gen {
                RuleEvaluation {
                    rule_id: "riser_generation".to_string(),
                    outcome: Verdict::CompatibleWithDisclaimers,
                    reason_code: "riser_variant_unpinned_ok".to_string(),
                    evidence: None,
                    findings: vec![finding(
                        Severity::Warning,
                        format!(
                            "{} ships with unpinned riser variants ({formatted_variants}). Every variant supports the configured PCIe {:.0}.0 link, though exact bandwidth ceiling depends on SKU.",
                            case.display_name(),
                            configured_gen
                        ),
                    )],
                    demonstration: None,
                }
            } else {
                insufficient_riser(format!(
                    "{} ships with unpinned riser variants ({formatted_variants}) below {} PCIe {:.0}.0.",
                    case.display_name(),
                    gpu.display_name(),
                    gpu_gen
                ))
            }
        }
        BiosPcieLinkSpeed::Auto | BiosPcieLinkSpeed::Unknown => {
            // Only when every documented variant meets or exceeds the GPU's native PCIe
            // generation does Auto/Unknown avoid needing a manual Gen3 BIOS workaround.
            if gpu_gen <= min_gen {
                return RuleEvaluation {
                    rule_id: "riser_generation".to_string(),
                    outcome: Verdict::CompatibleWithDisclaimers,
                    reason_code: "riser_variant_unpinned_ok".to_string(),
                    evidence: None,
                    findings: vec![finding(
                        Severity::Warning,
                        format!(
                            "{} ships with unpinned riser variants ({formatted_variants}). Every variant supports {} (PCIe {:.0}.0) functionally, though exact riser bandwidth ceiling depends on SKU.",
                            case.display_name(),
                            gpu.display_name(),
                            gpu_gen
                        ),
                    )],
                    demonstration: None,
                };
            }

            insufficient_riser(format!(
                "{} ships with unpinned riser variants ({formatted_variants}). Because the PCIe {:.0}.0 variant sits below {} (PCIe {:.0}.0), Auto/Unknown BIOS settings may require manual BIOS Gen3 configuration and compatibility cannot be confirmed without pinning SKU or configuring Gen3.",
                case.display_name(),
                min_gen,
                gpu.display_name(),
                gpu_gen
            ))
        }
    }
}

fn insufficient_riser(message: String) -> RuleEvaluation {
    RuleEvaluation {
        rule_id: "riser_generation".to_string(),
        outcome: Verdict::InsufficientData,
        reason_code: "insufficient_data".to_string(),
        evidence: None,
        findings: vec![finding(Severity::Warning, message)],
        demonstration: None,
    }
}
