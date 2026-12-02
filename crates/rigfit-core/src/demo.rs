//! Demonstration specifications.
//!
//! The engine decides *how* a failure is shown, so the 3D layer can never
//! disagree with the receipt. A `DemonstrationSpec` is a small, deterministic
//! choreography: which part, along which axis, how far it travels, where it
//! contacts, and which authored camera shot frames it.

use crate::model::Category;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum DemoKind {
    /// Everything seats cleanly.
    Seat,
    /// It fits, but the remaining gap is small enough to matter.
    Tight,
    /// It cannot physically enter.
    Reject,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Axis {
    /// Left to right (width).
    X,
    /// Bottom to top (height).
    Y,
    /// Front to back (depth / length).
    Z,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Shot {
    GpuLength,
    GpuThickness,
    CoolerHeight,
    PsuBay,
    Socket,
    Overview,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct DemoLabel {
    pub text: String,
    /// Anchor in part-local millimetres.
    pub at_mm: [f64; 3],
    /// Emphasis for the value that caused the verdict.
    pub critical: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct DemonstrationSpec {
    pub kind: DemoKind,
    pub part_id: String,
    pub slot: Category,
    pub axis: Axis,
    /// Distance the part travels before it reaches its seat, in mm.
    pub travel_mm: f64,
    /// For a rejection: how far past the limit the part would have to move.
    /// For a tight fit: the remaining gap.
    pub overshoot_mm: f64,
    /// Signed clearance. Negative means the part exceeds the limit.
    pub gap_mm: f64,
    pub shot: Shot,
    pub labels: Vec<DemoLabel>,
    /// Deterministic playback length in ms, honouring the 300-600 ms budget.
    pub duration_ms: u32,
}

pub struct DemoInput<'a> {
    pub kind: DemoKind,
    pub part_id: &'a str,
    pub slot: Category,
    pub axis: Axis,
    pub shot: Shot,
    pub actual_mm: f64,
    pub limit_mm: f64,
    pub gap_mm: f64,
    pub actual_label: &'a str,
    pub limit_label: &'a str,
}

impl<'a> DemoInput<'a> {
    pub fn build(&self) -> DemonstrationSpec {
        let critical_text = if self.gap_mm < 0.0 {
            format!("over by {:.0} mm", self.gap_mm.abs())
        } else {
            format!("{:.0} mm clearance", self.gap_mm)
        };

        // Travel reaches the bay limit when rejected, and stops at the part's
        // actual depth/height when seated. Overshoot is strictly positive only
        // for rejected fits (zero for Seat and Tight).
        let travel_mm = if self.gap_mm < 0.0 {
            self.limit_mm
        } else {
            self.actual_mm
        };
        let overshoot_mm = if self.gap_mm < 0.0 {
            self.gap_mm.abs()
        } else {
            0.0
        };

        DemonstrationSpec {
            kind: self.kind,
            part_id: self.part_id.to_string(),
            slot: self.slot,
            axis: self.axis,
            travel_mm,
            overshoot_mm,
            gap_mm: self.gap_mm,
            shot: self.shot,
            labels: vec![
                DemoLabel {
                    text: self.actual_label.to_string(),
                    at_mm: [0.0, 0.0, self.actual_mm / 2.0],
                    critical: false,
                },
                DemoLabel {
                    text: self.limit_label.to_string(),
                    at_mm: [0.0, 0.0, self.limit_mm],
                    critical: false,
                },
                DemoLabel {
                    text: critical_text,
                    at_mm: [0.0, 0.0, self.limit_mm],
                    critical: true,
                },
            ],
            duration_ms: match self.kind {
                DemoKind::Seat => 420,
                DemoKind::Tight => 520,
                DemoKind::Reject => 600,
            },
        }
    }
}
