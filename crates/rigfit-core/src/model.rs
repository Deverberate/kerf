//! Core data model for the RigFit compatibility engine.
//!
//! This module is deliberately free of browser, wasm and UI concerns. It is
//! compiled natively for `cargo test` and to wasm32 for the browser build.
//!
//! Data-accuracy contract (see docs/DATA-POLICY.md):
//!
//! - A number exists only with provenance: source, confidence, verification
//!   status and the date it was last checked.
//! - `UNKNOWN` is a value, not an absence. A spec may be declared with no
//!   number at all, and rules must then return `INSUFFICIENT_DATA`.
//! - Competing sources are preserved side by side and marked disputed. Nothing
//!   is resolved silently.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

// ---------------------------------------------------------------------------
// Verdicts
// ---------------------------------------------------------------------------

/// The four states a compatibility rule can return.
///
/// `COMPATIBLE_WITH_DISCLAIMERS` is a first-class state, not a warning on a
/// green tick: the build works, but a meaningful physical or electrical
/// compromise exists and the receipt must say so.
///
/// `INSUFFICIENT_DATA` is the anti-hallucination state. It is returned whenever
/// a rule cannot compute an answer from sourced numbers, and it is deliberately
/// ranked above `COMPATIBLE_WITH_DISCLAIMERS` so missing evidence can never be
/// masked by a softer verdict.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Verdict {
    Compatible,
    CompatibleWithDisclaimers,
    InsufficientData,
    Incompatible,
}

impl Verdict {
    /// Ordering is severity, worst last. `InsufficientData` outranks a
    /// disclaimer but not a proven failure.
    pub fn rank(self) -> u8 {
        match self {
            Verdict::Compatible => 0,
            Verdict::CompatibleWithDisclaimers => 1,
            Verdict::InsufficientData => 2,
            Verdict::Incompatible => 3,
        }
    }

    /// Worst-of aggregation. A build is only as good as its weakest rule.
    pub fn worst(self, other: Verdict) -> Verdict {
        if other.rank() > self.rank() {
            other
        } else {
            self
        }
    }

    pub fn when(condition: bool, verdict: Verdict) -> Verdict {
        if condition {
            verdict
        } else {
            Verdict::Compatible
        }
    }
}

// ---------------------------------------------------------------------------
// Units, categories, slots
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Unit {
    Mm,
    Watt,
    Count,
    Rupee,
}

/// Component category, which is also the build slot it occupies in RigFit V1.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Case,
    Motherboard,
    Cpu,
    Cooler,
    Memory,
    Gpu,
    Psu,
}

impl Category {
    pub const ALL: [Category; 7] = [
        Category::Case,
        Category::Motherboard,
        Category::Cpu,
        Category::Cooler,
        Category::Memory,
        Category::Gpu,
        Category::Psu,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Category::Case => "Case",
            Category::Motherboard => "Motherboard",
            Category::Cpu => "CPU",
            Category::Cooler => "Cooler",
            Category::Memory => "Memory",
            Category::Gpu => "GPU",
            Category::Psu => "PSU",
        }
    }
}

// ---------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    ManufacturerPage,
    DatasheetPdf,
    SupportPage,
    RetailerListing,
    PressArticle,
    AuthoredEstimate,
    Derived,
}

/// How far a number can be trusted.
///
/// There is no "probably right" here: a value is either stated, independently
/// checked, computed from documented inputs, an admitted approximation, or not
/// known at all.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Confidence {
    /// Explicitly stated by the manufacturer on their own page or document.
    Manufacturer,
    /// Independently checked against reliable documentation.
    Verified,
    /// Calculated from documented specifications, with the formula recorded.
    Derived,
    /// Approximation, clearly disclosed. Never a measurement.
    Estimated,
    /// Insufficient reliable information. Carries no value.
    Unknown,
}

impl Confidence {
    /// Values at or below this level force a disclaimer, and `Unknown` blocks a
    /// numeric comparison entirely.
    pub fn is_weak(self) -> bool {
        matches!(
            self,
            Confidence::Derived | Confidence::Estimated | Confidence::Unknown
        )
    }

    /// Only these may be compared exactly by a rule without a disclaimer.
    pub fn is_exact(self) -> bool {
        matches!(self, Confidence::Manufacturer | Confidence::Verified)
    }

    pub fn label(self) -> &'static str {
        match self {
            Confidence::Manufacturer => "manufacturer",
            Confidence::Verified => "verified",
            Confidence::Derived => "derived",
            Confidence::Estimated => "estimated",
            Confidence::Unknown => "unknown",
        }
    }
}

/// Whether a human actually looked at the source, and whether it was corroborated.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum VerificationStatus {
    /// Recorded but not checked against the cited source.
    Unverified,
    /// The cited source was opened and the value read from it.
    SourceAccessed,
    /// The cited source was opened and a second independent source agreed.
    CrossChecked,
}

impl VerificationStatus {
    pub fn label(self) -> &'static str {
        match self {
            VerificationStatus::Unverified => "unverified",
            VerificationStatus::SourceAccessed => "source accessed",
            VerificationStatus::CrossChecked => "cross-checked",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Provenance {
    /// Required and https for manufacturer/verified values. `None` only for
    /// values this project authored itself, such as indicative prices.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub source_url: Option<String>,
    pub source_kind: SourceKind,
    pub confidence: Confidence,
    #[serde(default = "default_verification")]
    pub verification: VerificationStatus,
    /// ISO-8601 date the value was last checked, e.g. "2026-11-30".
    pub last_checked: String,
    /// Required to explain any estimated, derived or unknown value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub note: Option<String>,
}

fn default_verification() -> VerificationStatus {
    VerificationStatus::SourceAccessed
}

impl Provenance {
    pub fn manufacturer(url: &str, last_checked: &str) -> Self {
        Provenance {
            source_url: Some(url.to_string()),
            source_kind: SourceKind::ManufacturerPage,
            confidence: Confidence::Manufacturer,
            verification: VerificationStatus::SourceAccessed,
            last_checked: last_checked.to_string(),
            note: None,
        }
    }

    pub fn estimate(note: &str, last_checked: &str) -> Self {
        Provenance {
            source_url: None,
            source_kind: SourceKind::AuthoredEstimate,
            confidence: Confidence::Estimated,
            verification: VerificationStatus::Unverified,
            last_checked: last_checked.to_string(),
            note: Some(note.to_string()),
        }
    }

    pub fn unknown(note: &str, last_checked: &str) -> Self {
        Provenance {
            source_url: None,
            source_kind: SourceKind::AuthoredEstimate,
            confidence: Confidence::Unknown,
            verification: VerificationStatus::Unverified,
            last_checked: last_checked.to_string(),
            note: Some(note.to_string()),
        }
    }

    pub fn with_note(mut self, note: &str) -> Self {
        self.note = Some(note.to_string());
        self
    }

    pub fn with_verification(mut self, verification: VerificationStatus) -> Self {
        self.verification = verification;
        self
    }
}

/// A single specification with its source.
///
/// `value: None` means the spec is declared but unknown. That is different from
/// the key being absent: an absent key means the field is not modelled at all,
/// while `None` means "we looked, and no reliable figure exists".
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Spec {
    #[serde(default)]
    pub value: Option<f64>,
    pub unit: Unit,
    pub provenance: Provenance,
}

impl Spec {
    pub fn mm(value: f64, provenance: Provenance) -> Self {
        Spec {
            value: Some(value),
            unit: Unit::Mm,
            provenance,
        }
    }

    pub fn watts(value: f64, provenance: Provenance) -> Self {
        Spec {
            value: Some(value),
            unit: Unit::Watt,
            provenance,
        }
    }

    pub fn count(value: f64, provenance: Provenance) -> Self {
        Spec {
            value: Some(value),
            unit: Unit::Count,
            provenance,
        }
    }

    pub fn unknown(unit: Unit, provenance: Provenance) -> Self {
        Spec {
            value: None,
            unit,
            provenance,
        }
    }
}

/// A boolean catalog fact paired with provenance.
///
/// Always encoded as JSON `true` / `false` / `null` (never strings). `None`
/// indicates an admitted unknown or not-yet-verified fact — never `false`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct BoolFact {
    #[serde(default)]
    pub value: Option<bool>,
    pub provenance: Provenance,
}

impl BoolFact {
    pub fn known(value: bool, provenance: Provenance) -> Self {
        BoolFact {
            value: Some(value),
            provenance,
        }
    }

    pub fn unknown(provenance: Provenance) -> Self {
        BoolFact {
            value: None,
            provenance,
        }
    }

    pub fn is_verified(&self) -> bool {
        self.value.is_some()
            && !self.provenance.confidence.is_weak()
            && self.provenance.verification != VerificationStatus::Unverified
    }
}

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum PortKind {
    #[serde(rename = "pcie_12vhpwr")]
    Pcie12vhpwr,
    #[serde(rename = "pcie_8pin")]
    Pcie8pin,
    FanHeader,
    ArgbHeader,
    M2Slot,
}

impl PortKind {
    pub fn label(self) -> &'static str {
        match self {
            PortKind::Pcie12vhpwr => "12V-2x6",
            PortKind::Pcie8pin => "PCIe 8-pin",
            PortKind::FanHeader => "fan header",
            PortKind::ArgbHeader => "ARGB header",
            PortKind::M2Slot => "M.2 slot",
        }
    }
}

/// A supply capacity declared by a component.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Port {
    pub id: String,
    pub kind: PortKind,
    pub capacity: u32,
}

impl Port {
    pub fn new(id: &str, kind: PortKind, capacity: u32) -> Self {
        Port {
            id: id.to_string(),
            kind,
            capacity,
        }
    }
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Component {
    pub id: String,
    pub category: Category,
    pub brand: String,
    pub model: String,
    /// Primary product page for the component as a whole.
    pub provenance: Provenance,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub price_inr: Option<Spec>,
    /// Numeric specifications, keyed by spec name. Multiple entries for one key
    /// represent competing sources and mark the key disputed.
    #[serde(default)]
    pub specs: BTreeMap<String, Vec<Spec>>,
    /// Categorical facts (socket, form factor, support lists). Kept separate
    /// from numeric specs and boolean facts so rules cannot confuse them.
    #[serde(default)]
    pub attrs: BTreeMap<String, String>,
    /// Typed boolean facts with provenance (e.g. `riser_included`,
    /// `supports_pcie_link_downgrade`). Never stored as string booleans.
    #[serde(default)]
    pub facts: BTreeMap<String, BoolFact>,
    #[serde(default)]
    pub ports: Vec<Port>,
    #[serde(default)]
    pub notes: Vec<String>,
}

impl Component {
    pub fn display_name(&self) -> String {
        format!("{} {}", self.brand, self.model)
    }

    pub fn all_specs(&self, key: &str) -> &[Spec] {
        self.specs.get(key).map(|v| v.as_slice()).unwrap_or(&[])
    }

    /// The primary (highest-trust) spec for a key.
    pub fn spec(&self, key: &str) -> Option<&Spec> {
        self.all_specs(key).first()
    }

    /// True when the component declares the key at all, even as unknown.
    pub fn declares(&self, key: &str) -> bool {
        self.specs.contains_key(key)
    }

    /// True when the key is declared but carries no number.
    pub fn is_unknown(&self, key: &str) -> bool {
        self.declares(key) && self.all_specs(key).iter().all(|s| s.value.is_none())
    }

    /// A component dimension. When sources disagree we take the *largest*
    /// claim, because that is the most demanding thing the case must accept.
    pub fn dim(&self, key: &str) -> Option<f64> {
        self.all_specs(key)
            .iter()
            .filter_map(|s| s.value)
            .reduce(f64::max)
    }

    /// A case limit. When sources disagree we take the *smallest* claim,
    /// because that is the most restrictive thing the user is promised.
    pub fn limit(&self, key: &str) -> Option<f64> {
        self.all_specs(key)
            .iter()
            .filter_map(|s| s.value)
            .reduce(f64::min)
    }

    pub fn attr(&self, key: &str) -> Option<&str> {
        self.attrs.get(key).map(|s| s.as_str())
    }

    pub fn fact(&self, key: &str) -> Option<&BoolFact> {
        self.facts.get(key)
    }

    pub fn bool_fact(&self, key: &str) -> Option<bool> {
        let fact = self.facts.get(key)?;
        if fact.provenance.confidence == Confidence::Unknown {
            return None;
        }
        fact.value
    }

    pub fn is_fact_unknown(&self, key: &str) -> bool {
        self.facts
            .get(key)
            .map(|f| f.value.is_none())
            .unwrap_or(false)
    }

    /// Parses a comma separated support list, e.g. "am5,am4,lga1700".
    pub fn attr_list(&self, key: &str) -> Vec<&str> {
        self.attr(key)
            .map(|v| {
                v.split(',')
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    }

    pub fn supports_attr_list(&self, key: &str, value: &str) -> bool {
        self.attr_list(key).contains(&value)
    }

    /// True when more than one source was recorded for a spec key. The key is
    /// disputed: both sources are preserved and no rule may quietly pick one.
    pub fn is_disputed(&self, key: &str) -> bool {
        self.all_specs(key).len() > 1
    }

    /// Lowest confidence among the sources recorded for a spec key.
    pub fn weakest_confidence(&self, key: &str) -> Option<Confidence> {
        self.all_specs(key)
            .iter()
            .map(|s| s.provenance.confidence)
            .max_by_key(|c| match c {
                Confidence::Manufacturer => 0,
                Confidence::Verified => 1,
                Confidence::Derived => 2,
                Confidence::Estimated => 3,
                Confidence::Unknown => 4,
            })
    }

    /// Human-readable source summary for a key, used by the receipt.
    pub fn source_summary(&self, key: &str) -> String {
        self.all_specs(key)
            .iter()
            .map(|s| match (&s.value, &s.provenance.source_url) {
                (Some(v), Some(url)) => format!("{v} ({url})"),
                (Some(v), None) => format!("{v} (no source URL)"),
                (None, _) => "unknown".to_string(),
            })
            .collect::<Vec<_>>()
            .join(" vs ")
    }
}

// ---------------------------------------------------------------------------
// Build state & configuration
// ---------------------------------------------------------------------------

/// Selects the case's mounting configuration slot rather than describing a
/// manufacturer's physical card posture.
///
/// - `Horizontal` (default): selects the case's **standard** GPU mounting
///   configuration (`standard_mount_requires_riser`) — direct PCIe x16 slot on
///   traditional/classic cases (`NR200P`, `O11 Vision`), or the standard
///   riser-connected bay on sandwich cases (`Q58`, `A4-H2O`).
/// - `Vertical`: selects the case's **optional vertical** GPU mounting
///   configuration (`vertical_mount_requires_riser`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum GpuOrientation {
    /// Standard/default GPU mounting configuration for the selected case layout.
    #[default]
    Horizontal,
    /// Optional vertical GPU mounting configuration.
    Vertical,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum PanelMode {
    #[default]
    Steel,
    TemperedGlass,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum BiosPcieLinkSpeed {
    Auto,
    Gen3,
    Gen4,
    Gen5,
    #[default]
    Unknown,
}

impl BiosPcieLinkSpeed {
    pub fn is_unknown(&self) -> bool {
        matches!(self, BiosPcieLinkSpeed::Unknown)
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct BuildState {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub case: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub motherboard: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub cpu: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub cooler: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub memory: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub gpu: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub psu: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub gpu_orientation: Option<GpuOrientation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub panel_mode: Option<PanelMode>,
    /// User's active riser installation state. `None` means unknown/unconfirmed,
    /// never `false`. Distinct from catalog `riser_included`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts-export", ts(optional = nullable))]
    pub uses_riser: Option<bool>,
    /// BIOS PCIe link-speed setting. Single canonical `Unknown` state when missing
    /// or explicitly `"unknown"`. Distinct from confirmed `Auto`.
    #[serde(default, skip_serializing_if = "BiosPcieLinkSpeed::is_unknown")]
    #[cfg_attr(
        feature = "ts-export",
        ts(as = "Option<BiosPcieLinkSpeed>", optional)
    )]
    pub bios_pcie_link_speed: BiosPcieLinkSpeed,
}

impl BuildState {
    pub fn slot(&self, category: Category) -> Option<&str> {
        match category {
            Category::Case => self.case.as_deref(),
            Category::Motherboard => self.motherboard.as_deref(),
            Category::Cpu => self.cpu.as_deref(),
            Category::Cooler => self.cooler.as_deref(),
            Category::Memory => self.memory.as_deref(),
            Category::Gpu => self.gpu.as_deref(),
            Category::Psu => self.psu.as_deref(),
        }
    }

    pub fn set(&mut self, category: Category, id: Option<String>) {
        match category {
            Category::Case => self.case = id,
            Category::Motherboard => self.motherboard = id,
            Category::Cpu => self.cpu = id,
            Category::Cooler => self.cooler = id,
            Category::Memory => self.memory = id,
            Category::Gpu => self.gpu = id,
            Category::Psu => self.psu = id,
        }
    }

    pub fn with(mut self, category: Category, id: &str) -> Self {
        self.set(category, Some(id.to_string()));
        self
    }

    pub fn with_gpu_orientation(mut self, orientation: GpuOrientation) -> Self {
        self.gpu_orientation = Some(orientation);
        self
    }

    pub fn with_panel_mode(mut self, mode: PanelMode) -> Self {
        self.panel_mode = Some(mode);
        self
    }

    /// Sets the user's active riser installation configuration (`None` means unknown).
    pub fn with_uses_riser(mut self, uses_riser: Option<bool>) -> Self {
        self.uses_riser = uses_riser;
        self
    }

    pub fn with_bios_pcie_link_speed(mut self, speed: BiosPcieLinkSpeed) -> Self {
        self.bios_pcie_link_speed = speed;
        self
    }

    pub fn effective_gpu_orientation(&self) -> GpuOrientation {
        self.gpu_orientation.unwrap_or_default()
    }

    pub fn effective_panel_mode(&self) -> PanelMode {
        self.panel_mode.unwrap_or_default()
    }

    pub fn effective_bios_pcie_link_speed(&self) -> BiosPcieLinkSpeed {
        self.bios_pcie_link_speed
    }

    pub fn selected_count(&self) -> usize {
        Category::ALL
            .iter()
            .filter(|c| self.slot(**c).is_some())
            .count()
    }

    pub fn missing(&self) -> Vec<Category> {
        Category::ALL
            .iter()
            .copied()
            .filter(|c| self.slot(*c).is_none())
            .collect()
    }
}

// ---------------------------------------------------------------------------
// Tuning constants
// ---------------------------------------------------------------------------

/// RigFit-defined conservative warning threshold for cooler-to-side-panel
/// acoustic and tolerance margin (NOT an OEM specification tolerance).
pub const COOLER_TIGHT_MARGIN_MM: f64 = 2.0;

/// Authored allowance for motherboard, memory, drives, fans and pumps.
/// Documented in docs/DATA-POLICY.md; carries `Estimated` provenance in the
/// payload rather than pretending to be a measurement.
pub const PLATFORM_ALLOWANCE_W: f64 = 100.0;
