//! Fix recommendations.
//!
//! When a rule fails, the engine tries each alternative in that slot and keeps
//! the ones that actually improve the verdict. Recommendations are therefore
//! never guesses: they are re-evaluations.

use crate::evaluate::{evaluate_with, Fix, RuleEvaluation};
use crate::model::{BuildState, Verdict};
use crate::Catalog;

pub(crate) fn fixes_for(
    catalog: &Catalog,
    build: &BuildState,
    rules: &[RuleEvaluation],
    current: Verdict,
) -> Vec<Fix> {
    let mut fixes: Vec<Fix> = Vec::new();
    let mut seen: Vec<(String, String)> = Vec::new();

    for rule in rules.iter().filter(|r| r.outcome == Verdict::Incompatible) {
        let Some(evidence) = rule.evidence.as_ref() else {
            continue;
        };
        let slot = evidence.slot;
        let from_id = build.slot(slot).unwrap_or_default().to_string();
        let from_price = catalog
            .get(&from_id)
            .and_then(|c| c.price_inr.as_ref().and_then(|s| s.value));

        for candidate in catalog.by_category(slot) {
            if candidate.id == from_id {
                continue;
            }

            let key = (slot_key(slot), candidate.id.clone());
            if seen.contains(&key) {
                continue;
            }

            let mut trial = build.clone();
            trial.set(slot, Some(candidate.id.clone()));
            let evaluation = evaluate_with(catalog, &trial, false);

            if evaluation.verdict.rank() >= current.rank() {
                continue;
            }

            seen.push(key);
            let to_price = candidate.price_inr.as_ref().and_then(|s| s.value);

            fixes.push(Fix {
                rule_id: rule.rule_id.clone(),
                slot,
                from_part_id: from_id.clone(),
                to_part_id: candidate.id.clone(),
                to_model: candidate.display_name(),
                price_delta_inr: match (from_price, to_price) {
                    (Some(a), Some(b)) => Some(b - a),
                    _ => None,
                },
                resulting_verdict: evaluation.verdict,
                message: fix_message(&from_id, candidate, evaluation.verdict),
            });
        }
    }

    fixes.sort_by(|a, b| {
        a.resulting_verdict
            .rank()
            .cmp(&b.resulting_verdict.rank())
            .then_with(|| {
                a.price_delta_inr
                    .unwrap_or(f64::MAX)
                    .partial_cmp(&b.price_delta_inr.unwrap_or(f64::MAX))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });
    fixes.truncate(4);
    fixes
}

fn fix_message(from_id: &str, candidate: &crate::model::Component, verdict: Verdict) -> String {
    let outcome = match verdict {
        Verdict::Compatible => "clears every rule",
        Verdict::CompatibleWithDisclaimers => "resolves this violation but leaves a disclaimer",
        Verdict::InsufficientData => "leaves a missing figure RigFit cannot verify",
        Verdict::Incompatible => "still fails",
    };
    format!(
        "Replace {} with {} ({}) — {}.",
        from_id,
        candidate.display_name(),
        candidate.id,
        outcome
    )
}

pub(crate) fn slot_key(slot: crate::model::Category) -> String {
    format!("{slot:?}")
}
