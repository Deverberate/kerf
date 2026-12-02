//! RigFit core: a browser-independent PC compatibility engine.
//!
//! Design boundaries:
//!
//! - `model`      data model, provenance and tuning constants
//! - `catalog`    embedded hardware data plus its validator
//! - `rules`      one pure function per compatibility rule
//! - `power`      documented wattage estimate
//! - `graph`      connection capacity ledger
//! - `demo`       engine-owned 3D choreography
//! - `evaluate`   the single payload every surface consumes
//! - `recommend`  re-evaluated fixes
//!
//! Nothing in this crate knows about React, Three.js, wasm or the DOM, which is
//! why `cargo test` runs the whole engine natively in milliseconds.

pub mod catalog;
pub mod demo;
pub mod evaluate;
pub mod fx;
pub mod graph;
pub mod model;
pub mod power;
pub mod recommend;
pub mod rules;

#[allow(deprecated)]
pub use catalog::SCHEMA_VERSION;
pub use catalog::{
    Catalog, ValidationIssue, CATALOG_JSON, CATALOG_SCHEMA_VERSION, ENGINE_PROTOCOL_VERSION,
};
pub use evaluate::{
    evaluate, evaluate_candidates, validate_build, BuildEvaluation, CandidateBatchEvaluation,
    CandidateBatchRequest, CandidateVerdictSummary, NotModelledDisclosure,
};
pub use model::{
    BiosPcieLinkSpeed, BoolFact, BuildState, Category, Component, GpuOrientation, PanelMode, Verdict,
};

/// Evaluates a JSON build payload and returns a JSON evaluation.
///
/// This is the shape the wasm boundary and the tests share, so there is exactly
/// one serialisation path to reason about.
pub fn evaluate_json(build_json: &str) -> Result<String, String> {
    let build: BuildState =
        serde_json::from_str(build_json).map_err(|e| format!("invalid build payload: {e}"))?;
    let catalog = Catalog::embedded();
    validate_build(&catalog, &build)?;
    let evaluation = evaluate(&catalog, &build);
    serde_json::to_string(&evaluation).map_err(|e| format!("serialisation failed: {e}"))
}

/// Evaluates all candidate parts for a requested slot in a single JSON round-trip.
pub fn evaluate_candidates_json(request_json: &str) -> Result<String, String> {
    let request: CandidateBatchRequest =
        serde_json::from_str(request_json).map_err(|e| format!("invalid candidate request: {e}"))?;
    let catalog = Catalog::embedded();
    validate_build(&catalog, &request.build)?;
    let evaluation = evaluate_candidates(&catalog, &request.build, request.slot);
    serde_json::to_string(&evaluation).map_err(|e| format!("serialisation failed: {e}"))
}

/// Catalog integrity report, used by the wasm boundary and the tests.
pub fn catalog_issues_json() -> Result<String, String> {
    let catalog = Catalog::embedded();
    serde_json::to_string(&catalog.validate()).map_err(|e| format!("serialisation failed: {e}"))
}
