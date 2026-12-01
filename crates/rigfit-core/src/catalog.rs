//! Catalog loading and validation.
//!
//! The catalog is embedded at compile time so that `cargo test` can fail the
//! build when hardware data is missing a source, claims a number nobody
//! published, carries an impossible value, or uses a unit that does not match
//! the field it is stored under.
//!
//! The rules enforced here are the mechanical half of docs/DATA-POLICY.md:
//! a manufacturer figure needs a reachable https citation and cannot be marked
//! unverified; an approximation or an admitted unknown needs a written
//! explanation; and an unknown figure may not carry a number.

use crate::model::{Category, Component, Confidence, Provenance, Spec, Unit, VerificationStatus};
use std::collections::HashMap;

/// The embedded hardware catalog. One JSON file, one source of truth.
pub const CATALOG_JSON: &str = include_str!("../data/catalog.json");

/// Bumped whenever the payload shape changes. The TS client asserts on it.
pub const SCHEMA_VERSION: u32 = 3;

#[derive(Debug, Clone)]
pub struct Catalog {
    components: Vec<Component>,
    index: HashMap<String, usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct ValidationIssue {
    pub component_id: String,
    pub message: String,
}

impl ValidationIssue {
    fn new(component_id: &str, message: impl Into<String>) -> Self {
        ValidationIssue {
            component_id: component_id.to_string(),
            message: message.into(),
        }
    }
}

/// Provenance rules shared by component records, specs and prices.
fn check_provenance(id: &str, label: &str, p: &Provenance, issues: &mut Vec<ValidationIssue>) {
    match p.confidence {
        // A stated or independently checked number must be traceable to a real
        // https document, and somebody must have opened it.
        Confidence::Manufacturer | Confidence::Verified => {
            match p.source_url.as_deref() {
                Some(url) if url.starts_with("https://") => {}
                Some(url) => issues.push(ValidationIssue::new(
                    id,
                    format!("{label}: source must be an https URL, found {url}"),
                )),
                None => issues.push(ValidationIssue::new(
                    id,
                    format!(
                        "{label}: a '{}' value requires a source URL",
                        p.confidence.label()
                    ),
                )),
            }
            if p.verification == VerificationStatus::Unverified {
                issues.push(ValidationIssue::new(
                    id,
                    format!(
                        "{label}: a '{}' value cannot be unverified",
                        p.confidence.label()
                    ),
                ));
            }
        }
        // Anything weaker has to explain itself in words, because the receipt
        // will show that explanation to the user.
        Confidence::Derived | Confidence::Estimated | Confidence::Unknown => {
            let has_note = p
                .note
                .as_deref()
                .map(|n| !n.trim().is_empty())
                .unwrap_or(false);
            if !has_note {
                issues.push(ValidationIssue::new(
                    id,
                    format!(
                        "{label}: a '{}' value requires a note explaining how it was obtained",
                        p.confidence.label()
                    ),
                ));
            }
        }
    }

    if p.last_checked.len() != 10 {
        issues.push(ValidationIssue::new(
            id,
            format!("{label}: last_checked must be an ISO date (YYYY-MM-DD)"),
        ));
    }
}

/// A single spec: provenance, value/confidence agreement and unit fit.
fn check_spec(id: &str, key: &str, spec: &Spec, issues: &mut Vec<ValidationIssue>) {
    check_provenance(id, key, &spec.provenance, issues);

    match (spec.value, spec.provenance.confidence) {
        // Declared unknown: correct, and deliberately carries no number.
        (None, Confidence::Unknown) => {}
        // Everything else must be a real, positive, finite measurement.
        (None, other) => issues.push(ValidationIssue::new(
            id,
            format!(
                "{key}: confidence '{}' must carry a number, or be declared unknown",
                other.label()
            ),
        )),
        (Some(_), Confidence::Unknown) => issues.push(ValidationIssue::new(
            id,
            format!("{key}: an unknown value must not carry a number"),
        )),
        (Some(v), _) if !v.is_finite() || v <= 0.0 => issues.push(ValidationIssue::new(
            id,
            format!("{key}: value {v} must be positive and finite"),
        )),
        (Some(_), _) => {}
    }

    // Field-name units. This is what stops a wattage being compared against a
    // clearance, which would produce a confident, meaningless verdict.
    if key.ends_with("_mm") && spec.unit != Unit::Mm {
        issues.push(ValidationIssue::new(
            id,
            format!("{key}: expected unit mm, found {:?}", spec.unit),
        ));
    }
    if key.ends_with("_w") && spec.unit != Unit::Watt {
        issues.push(ValidationIssue::new(
            id,
            format!("{key}: expected unit watt, found {:?}", spec.unit),
        ));
    }
}

impl Catalog {
    pub fn from_json(json: &str) -> Result<Catalog, String> {
        let components: Vec<Component> =
            serde_json::from_str(json).map_err(|e| format!("catalog parse error: {e}"))?;

        let mut index = HashMap::new();
        for (i, c) in components.iter().enumerate() {
            if index.insert(c.id.clone(), i).is_some() {
                return Err(format!("duplicate component id: {}", c.id));
            }
        }

        Ok(Catalog { components, index })
    }

    /// Loads the embedded catalog. Panics only if the build itself is broken,
    /// which `catalog_is_internally_valid` catches before that can happen.
    pub fn embedded() -> Catalog {
        Catalog::from_json(CATALOG_JSON).expect("embedded catalog must parse")
    }

    pub fn from_slice(components: Vec<Component>) -> Catalog {
        let mut index = HashMap::new();
        for (i, c) in components.iter().enumerate() {
            index.insert(c.id.clone(), i);
        }
        Catalog { components, index }
    }

    pub fn get(&self, id: &str) -> Option<&Component> {
        self.index.get(id).map(|i| &self.components[*i])
    }

    pub fn all(&self) -> &[Component] {
        &self.components
    }

    pub fn by_category(&self, category: Category) -> Vec<&Component> {
        self.components
            .iter()
            .filter(|c| c.category == category)
            .collect()
    }

    pub fn resolve(
        &self,
        build: &crate::model::BuildState,
        category: Category,
    ) -> Option<&Component> {
        build.slot(category).and_then(|id| self.get(id))
    }

    /// Structural data checks. Every issue here is a build-time failure.
    pub fn validate(&self) -> Vec<ValidationIssue> {
        let mut issues = Vec::new();

        for c in &self.components {
            if c.id.trim().is_empty() {
                issues.push(ValidationIssue::new(&c.id, "component id is empty"));
            }
            check_provenance(&c.id, "primary", &c.provenance, &mut issues);

            if c.specs.is_empty() && c.attrs.is_empty() && c.ports.is_empty() {
                issues.push(ValidationIssue::new(
                    &c.id,
                    "component carries no specs, attrs or ports",
                ));
            }

            for (key, specs) in &c.specs {
                if specs.is_empty() {
                    issues.push(ValidationIssue::new(&c.id, format!("{key}: no values")));
                }
                for spec in specs {
                    check_spec(&c.id, key, spec, &mut issues);
                }
            }

            if let Some(price) = &c.price_inr {
                check_provenance(&c.id, "price_inr", &price.provenance, &mut issues);
                if price.unit != Unit::Rupee {
                    issues.push(ValidationIssue::new(
                        &c.id,
                        format!("price_inr: expected unit rupee, found {:?}", price.unit),
                    ));
                }
                if price.value.is_none() {
                    issues.push(ValidationIssue::new(
                        &c.id,
                        "price_inr: a price must carry a number",
                    ));
                }
            }
        }

        // Cross-component checks: the rules depend on these names existing.
        // A key may be declared unknown (that is the honest answer for a
        // figure nobody publishes) but the field itself must be modelled.
        for c in &self.components {
            match c.category {
                Category::Cpu => {
                    if c.attr("socket").is_none() {
                        issues.push(ValidationIssue::new(&c.id, "cpu requires attr 'socket'"));
                    }
                    for key in ["tdp_w", "max_power_w"] {
                        if !c.declares(key) {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("cpu requires spec '{key}'"),
                            ));
                        }
                    }
                }
                Category::Motherboard => {
                    for key in ["socket", "form_factor"] {
                        if c.attr(key).is_none() {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("motherboard requires attr '{key}'"),
                            ));
                        }
                    }
                }
                Category::Case => {
                    for key in ["mb_support", "psu_support"] {
                        if c.attr(key).is_none() {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("case requires attr '{key}'"),
                            ));
                        }
                    }
                    for key in [
                        "gpu_max_length_mm",
                        "cooler_max_height_mm",
                        "psu_max_length_mm",
                    ] {
                        if !c.declares(key) {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("case requires spec '{key}'"),
                            ));
                        }
                    }
                }
                Category::Cooler => {
                    for key in ["socket_support", "ram_clearance"] {
                        if c.attr(key).is_none() {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("cooler requires attr '{key}'"),
                            ));
                        }
                    }
                    if !c.declares("height_mm") {
                        issues.push(ValidationIssue::new(&c.id, "cooler requires 'height_mm'"));
                    }
                }
                Category::Memory => {
                    if !c.declares("height_mm") {
                        issues.push(ValidationIssue::new(&c.id, "memory requires 'height_mm'"));
                    }
                }
                Category::Gpu => {
                    for key in ["length_mm", "power_w"] {
                        if !c.declares(key) {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("gpu requires spec '{key}'"),
                            ));
                        }
                    }
                    if c.attr("power_connector").is_none() {
                        issues.push(ValidationIssue::new(
                            &c.id,
                            "gpu requires attr 'power_connector'",
                        ));
                    }
                }
                Category::Psu => {
                    for key in ["wattage_w", "length_mm"] {
                        if !c.declares(key) {
                            issues.push(ValidationIssue::new(
                                &c.id,
                                format!("psu requires spec '{key}'"),
                            ));
                        }
                    }
                    if c.attr("form_factor").is_none() {
                        issues.push(ValidationIssue::new(&c.id, "psu requires attr 'form_factor'"));
                    }
                }
            }
        }

        issues
    }

    /// Number of components that put an approximation where a measurement
    /// belongs. Declared `Unknown` figures are not counted: admitting that a
    /// number does not exist is the honest outcome, not a defect.
    pub fn weak_confidence_count(&self) -> usize {
        self.components
            .iter()
            .filter(|c| {
                c.specs.values().flatten().any(|s| {
                    s.value.is_some() && s.provenance.confidence.is_weak()
                })
            })
            .count()
    }
}
