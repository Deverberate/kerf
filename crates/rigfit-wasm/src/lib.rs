//! wasm-bindgen boundary.
//!
//! This crate contains no compatibility logic. It parses JSON, calls the core,
//! and serialises the result. Keeping it this thin is what allows the core to
//! be tested natively.

use std::sync::OnceLock;
use wasm_bindgen::prelude::*;

use rigfit_core::{
    validate_build, BuildState, CandidateBatchRequest, Catalog, CATALOG_SCHEMA_VERSION,
    ENGINE_PROTOCOL_VERSION,
};

fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(Catalog::embedded)
}

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}

/// Runtime engine protocol version. The TS client asserts on this at boot.
#[wasm_bindgen]
pub fn engine_protocol_version() -> u32 {
    ENGINE_PROTOCOL_VERSION
}

/// Catalog data schema version (strictly independent of engine protocol version).
#[wasm_bindgen]
pub fn catalog_schema_version() -> u32 {
    CATALOG_SCHEMA_VERSION
}

/// The embedded hardware catalog as canonical `Component[]` JSON.
#[wasm_bindgen]
pub fn catalog_json() -> Result<String, JsValue> {
    serde_json::to_string(catalog().all())
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

/// Evaluates a JSON `BuildState` and returns a JSON `BuildEvaluation`.
#[wasm_bindgen]
pub fn evaluate(build_json: &str) -> Result<String, JsValue> {
    let build: BuildState = serde_json::from_str(build_json)
        .map_err(|e| JsValue::from_str(&format!("invalid build payload: {e}")))?;

    let catalog = catalog();
    validate_build(catalog, &build).map_err(|e| JsValue::from_str(&e))?;

    serde_json::to_string(&rigfit_core::evaluate(catalog, &build))
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

/// Evaluates all candidates for a single slot inside Rust (deserializing once,
/// without mutating the supplied build or running recursive fixes).
#[wasm_bindgen]
pub fn evaluate_candidates(request_json: &str) -> Result<String, JsValue> {
    let request: CandidateBatchRequest = serde_json::from_str(request_json)
        .map_err(|e| JsValue::from_str(&format!("invalid candidate request: {e}")))?;

    let catalog = catalog();
    validate_build(catalog, &request.build).map_err(|e| JsValue::from_str(&e))?;

    serde_json::to_string(&rigfit_core::evaluate_candidates(
        catalog,
        &request.build,
        request.slot,
    ))
    .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

/// Catalog integrity issues as JSON. Empty array means the data is sound.
#[wasm_bindgen]
pub fn catalog_issues() -> Result<String, JsValue> {
    serde_json::to_string(&catalog().validate())
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

/// Parses and validates an arbitrary catalog JSON string (v1 array or v2 envelope).
#[wasm_bindgen]
pub fn validate_catalog(catalog_json: &str) -> Result<String, JsValue> {
    let parsed = Catalog::from_json(catalog_json).map_err(|e| JsValue::from_str(&e))?;
    serde_json::to_string(&parsed.validate())
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}
