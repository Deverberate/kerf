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
    pub power: PowerEstimate,
    pub connections: ConnectionGraph,
    pub parts: Vec<PartEcho>,
    pub missing_slots: Vec<Category>,
    pub fixes: Vec<Fix>,
    pub totals: Totals,
}

impl BuildEvaluation {
    pub fn rule(&self, rule_id: &str) -> Option<&RuleEvaluation> {
        self.rules.iter().find(|r| r.rule_id == rule_id)
    }

    /// The constraint that should be shown first: proven failures, then
    /// unknowns, then disclaimers. Missing evidence must never be buried.
    pub fn primary_violation(&self) -> Option<&RuleEvaluation> {
        let worst_of = |verdict: Verdict| {
            self.rules
                .iter()
                .filter(|r| r.outcome == verdict)
                .max_by_key(|r| r.evidence.as_ref().map(|e| (e.delta.abs() * 1000.0) as i64).unwrap_or(0))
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
    let rules = crate::rules::run_all(catalog, build);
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
        schema_version: crate::catalog::SCHEMA_VERSION,
        verdict,
        primary_rule_id: None,
        rules,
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
