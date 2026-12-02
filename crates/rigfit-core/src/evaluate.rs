//! Build evaluation: the single entry point the UI and the 3D stage consume.

use serde::{Deserialize, Serialize};

use crate::demo::DemonstrationSpec;
use crate::fx;
use crate::graph::{plan, ConnectionGraph};
use crate::model::{BuildState, Category, Unit, Verdict};
use crate::power::{estimate, PowerEstimate};
use crate::Catalog;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Info,
    Warning,
    Blocker,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Finding {
    pub severity: Severity,
    pub message: String,
}

/// The numbers behind a verdict. One convention: `delta = actual - limit`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Evidence {
    pub actual: f64,
    pub limit: f64,
    pub delta: f64,
    pub unit: Unit,
    pub part_id: String,
    pub slot: Category,
    /// True when competing sources disagree about this value. The receipt must
    /// show both claims; no rule may present the chosen number as settled.
    pub disputed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct RuleEvaluation {
    pub rule_id: String,
    pub outcome: Verdict,
    pub reason_code: String,
    pub evidence: Option<Evidence>,
    pub findings: Vec<Finding>,
    pub demonstration: Option<DemonstrationSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct PartEcho {
    pub id: String,
    pub category: Category,
    pub brand: String,
    pub model: String,
    pub price_inr: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Fix {
    pub rule_id: String,
    pub slot: Category,
    pub from_part_id: String,
    pub to_part_id: String,
    pub to_model: String,
    pub price_delta_inr: Option<f64>,
    pub resulting_verdict: Verdict,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Totals {
    pub price_inr: f64,
    pub price_usd: f64,
    pub usd_inr_rate: f64,
    pub load_w: f64,
    pub psu_w: Option<f64>,
    /// Always true: the load figure is an estimate.
    pub load_is_estimate: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct NotModelledDisclosure {
    pub scope: String,
    pub slot: Option<Category>,
    pub component_id: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct BuildEvaluation {
    pub schema_version: u32,
    pub verdict: Verdict,
    /// The rule the receipt should lead with.
    ///
    /// Chosen by the engine rather than the interface so that priority can
    /// never drift between the Rust verdict and what the screen emphasises.
    pub primary_rule_id: Option<String>,
    pub rules: Vec<RuleEvaluation>,
    /// Separate non-verdict product boundary notices (`NOT_MODELLED`).
    /// Never a fifth engine verdict and never treated as a passing check.
    #[serde(default)]
    pub not_modelled: Vec<NotModelledDisclosure>,
    pub power: PowerEstimate,
    pub connections: ConnectionGraph,
    pub parts: Vec<PartEcho>,
    pub missing_slots: Vec<Category>,
    pub fixes: Vec<Fix>,
    pub totals: Totals,
}

fn rule_priority(rule_id: &str) -> u8 {
    match rule_id {
        // Tier 0: Spatial physical interference & bay envelope geometry (Unit::Mm)
        "gpu_length" => 0,
        "cooler_height" => 1,
        "gpu_height" => 2,
        "gpu_thickness" => 3,
        "psu_length" => 4,
        "ram_clearance" => 5,
        // Tier 1: Structural & mounting interface compatibility
        "cpu_socket" => 10,
        "cooler_socket" => 11,
        "mb_form_factor" => 12,
        "psu_form_factor" => 13,
        "riser_generation" => 14,
        // Tier 2: Electrical capacity & power delivery
        "psu_load_estimate" => 20,
        "mfg_psu_requirement" => 21,
        "gpu_power" => 22,
        _ => 100,
    }
}

impl BuildEvaluation {
    pub fn rule(&self, rule_id: &str) -> Option<&RuleEvaluation> {
        self.rules.iter().find(|r| r.rule_id == rule_id)
    }

    /// The constraint that should be shown first: proven failures, then
    /// unknowns, then disclaimers. Within a severity tier, uses a deterministic
    /// domain priority policy rather than comparing raw deltas across different units.
    pub fn primary_violation(&self) -> Option<&RuleEvaluation> {
        let worst_of = |verdict: Verdict| {
            self.rules
                .iter()
                .filter(|r| r.outcome == verdict)
                .min_by_key(|r| rule_priority(&r.rule_id))
        };
        worst_of(Verdict::Incompatible)
            .or_else(|| worst_of(Verdict::InsufficientData))
            .or_else(|| worst_of(Verdict::CompatibleWithDisclaimers))
    }

    /// Demonstrations the 3D stage can play, worst first.
    pub fn demonstrations(&self) -> Vec<&DemonstrationSpec> {
        let mut specs: Vec<&DemonstrationSpec> = self
            .rules
            .iter()
            .filter_map(|r| r.demonstration.as_ref())
            .collect();
        specs.sort_by_key(|s| match s.kind {
            crate::demo::DemoKind::Reject => 0,
            crate::demo::DemoKind::Tight => 1,
            crate::demo::DemoKind::Seat => 2,
        });
        specs
    }
}

pub fn evaluate(catalog: &Catalog, build: &BuildState) -> BuildEvaluation {
    evaluate_with(catalog, build, true)
}

pub(crate) fn evaluate_with(
    catalog: &Catalog,
    build: &BuildState,
    with_fixes: bool,
) -> BuildEvaluation {
    let (rules, not_modelled) = crate::rules::run_all_with_boundaries(catalog, build);
    let verdict = rules
        .iter()
        .fold(Verdict::Compatible, |acc, r| acc.worst(r.outcome));

    let power = estimate(catalog, build);
    let load_w = power.total_w;
    let load_is_estimate = power.is_estimate;
    let connections = plan(catalog, build);

    let parts: Vec<PartEcho> = Category::ALL
        .iter()
        .filter_map(|c| catalog.resolve(build, *c))
        .map(|c| PartEcho {
            id: c.id.clone(),
            category: c.category,
            brand: c.brand.clone(),
            model: c.model.clone(),
            price_inr: c.price_inr.as_ref().and_then(|s| s.value),
        })
        .collect();

    let price_inr: f64 = parts.iter().filter_map(|p| p.price_inr).sum();
    let psu_w = catalog
        .resolve(build, Category::Psu)
        .and_then(|p| p.dim("wattage_w"));

    let fixes = if with_fixes {
        crate::recommend::fixes_for(catalog, build, &rules, verdict)
    } else {
        Vec::new()
    };

    let mut evaluation = BuildEvaluation {
        schema_version: crate::catalog::ENGINE_PROTOCOL_VERSION,
        verdict,
        primary_rule_id: None,
        rules,
        not_modelled,
        power,
        connections,
        parts,
        missing_slots: build.missing(),
        fixes,
        totals: Totals {
            price_inr,
            price_usd: price_inr / fx::USD_INR_RATE,
            usd_inr_rate: fx::USD_INR_RATE,
            load_w,
            psu_w,
            load_is_estimate,
        },
    };

    evaluation.primary_rule_id = evaluation
        .primary_violation()
        .map(|rule| rule.rule_id.clone());
    evaluation
}

/// Request payload for Rust-side batch candidate evaluation within a single slot.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct CandidateBatchRequest {
    pub build: BuildState,
    pub slot: Category,
}

/// Typed summary for one candidate evaluated inside Rust against a cloned build.
#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct CandidateVerdictSummary {
    pub part_id: String,
    pub slot: Category,
    pub selected: bool,
    pub verdict: Verdict,
    pub primary_rule_id: Option<String>,
    pub primary_finding: Option<String>,
    pub not_modelled_count: usize,
    pub price_inr: Option<f64>,
    pub delta_price_inr: Option<f64>,
}

/// Complete typed response for a batch candidate evaluation pass.
#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct CandidateBatchEvaluation {
    pub schema_version: u32,
    pub slot: Category,
    pub current_part_id: Option<String>,
    pub candidates: Vec<CandidateVerdictSummary>,
}

/// Validates that any selected component ID in `build` is non-empty, exists in
/// `catalog`, and matches its target slot `Category`. Empty slots (`None`) are valid.
pub fn validate_build(catalog: &Catalog, build: &BuildState) -> Result<(), String> {
    for slot in Category::ALL {
        let Some(id) = build.slot(slot) else {
            continue;
        };
        if id.trim().is_empty() {
            return Err(format!(
                "invalid build configuration: empty component id for slot '{}'",
                slot.label()
            ));
        }
        let Some(component) = catalog.get(id) else {
            return Err(format!(
                "invalid build configuration: unknown component id '{id}' for slot '{}'",
                slot.label()
            ));
        };
        if component.category != slot {
            return Err(format!(
                "invalid build configuration: component '{id}' is '{}', not valid for slot '{}'",
                component.category.label(),
                slot.label()
            ));
        }
    }
    Ok(())
}

/// Evaluates every candidate component in `slot` against `build` without mutating
/// the supplied build and with recursive fix search disabled.
pub fn evaluate_candidates(
    catalog: &Catalog,
    build: &BuildState,
    slot: Category,
) -> CandidateBatchEvaluation {
    let current_part_id = build.slot(slot).map(str::to_string);
    let current_price = current_part_id
        .as_deref()
        .and_then(|id| catalog.get(id))
        .and_then(|c| c.price_inr.as_ref().and_then(|s| s.value));

    let mut trial = build.clone();
    let candidates = catalog
        .by_category(slot)
        .into_iter()
        .map(|candidate| {
            let selected = current_part_id.as_deref() == Some(candidate.id.as_str());
            trial.set(slot, Some(candidate.id.clone()));
            let evaluation = evaluate_with(catalog, &trial, false);
            let primary_finding = evaluation
                .primary_violation()
                .and_then(|rule| rule.findings.first())
                .map(|finding| finding.message.clone());
            let candidate_price = candidate.price_inr.as_ref().and_then(|s| s.value);
            let delta_price_inr = match (current_price, candidate_price) {
                (Some(current), Some(next)) => Some(next - current),
                _ => None,
            };

            CandidateVerdictSummary {
                part_id: candidate.id.clone(),
                slot,
                selected,
                verdict: evaluation.verdict,
                primary_rule_id: evaluation.primary_rule_id,
                primary_finding,
                not_modelled_count: evaluation.not_modelled.len(),
                price_inr: candidate_price,
                delta_price_inr,
            }
        })
        .collect();

    CandidateBatchEvaluation {
        schema_version: crate::catalog::ENGINE_PROTOCOL_VERSION,
        slot,
        current_part_id,
        candidates,
    }
}
