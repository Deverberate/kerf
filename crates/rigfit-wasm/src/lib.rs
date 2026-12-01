//! wasm-bindgen boundary.
//!
//! This crate contains no compatibility logic. It parses JSON, calls the core,
//! and serialises the result. Keeping it this thin is what allows the core to
//! be tested natively.

use std::sync::OnceLock;
use wasm_bindgen::prelude::*;

use rigfit_core::{BuildState, Catalog, SCHEMA_VERSION};

fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(Catalog::embedded)
}

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}

/// Payload schema version. The TS client asserts on this.
#[wasm_bindgen]
pub fn schema_version() -> u32 {
    SCHEMA_VERSION
}

/// The embedded hardware catalog as JSON, so the UI never duplicates it.
#[wasm_bindgen]
pub fn catalog_json() -> String {
    rigfit_core::CATALOG_JSON.to_string()
}

/// Evaluates a JSON `BuildState` and returns a JSON `BuildEvaluation`.
#[wasm_bindgen]
pub fn evaluate(build_json: &str) -> Result<String, JsValue> {
    let build: BuildState = serde_json::from_str(build_json)
        .map_err(|e| JsValue::from_str(&format!("invalid build payload: {e}")))?;

    serde_json::to_string(&rigfit_core::evaluate(catalog(), &build))
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

/// Catalog integrity issues as JSON. Empty array means the data is sound.
#[wasm_bindgen]
pub fn catalog_issues() -> Result<String, JsValue> {
    serde_json::to_string(&catalog().validate())
        .map_err(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}
