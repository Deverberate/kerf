//! Power budgeting.
//!
//! A documented estimate, not a load-line simulation. Anything it had to assume
//! is reported in `caveats`, and anything it could not find is reported in
//! `missing` so the headroom rule can return `INSUFFICIENT_DATA` rather than
//! quietly under-reporting the load.

use crate::model::{BuildState, Category, PLATFORM_ALLOWANCE_W};
use crate::Catalog;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct PowerEstimate {
    pub cpu_w: f64,
    pub gpu_w: f64,
    pub platform_w: f64,
    pub total_w: f64,
    /// Always true: the total is an estimate, never a measurement.
    pub is_estimate: bool,
    /// Plain-language derivation, shown in the receipt.
    pub basis: String,
    /// Assumptions made, disclosed to the user.
    pub caveats: Vec<String>,
    /// Inputs that could not be found. Non-empty means the total is a floor,
    /// not a figure anyone should size a PSU against.
    pub missing: Vec<String>,
}

pub fn estimate(catalog: &Catalog, build: &BuildState) -> PowerEstimate {
    let mut caveats = Vec::new();
    let mut missing = Vec::new();

    let cpu = catalog.resolve(build, Category::Cpu);
    let cpu_w = match cpu {
        Some(component) => {
            if let Some(max) = component.dim("max_power_w") {
                max
            } else if let Some(tdp) = component.dim("tdp_w") {
                let reason = if component.declares("max_power_w") {
                    "publishes no maximum package power"
                } else {
                    "declares no maximum package power"
                };
                caveats.push(format!(
                    "{} {reason}; the {:.0} W default TDP is used instead.",
                    component.display_name(),
                    tdp
                ));
                tdp
            } else {
                missing.push(format!(
                    "{} declares neither tdp_w nor max_power_w",
                    component.display_name()
                ));
                0.0
            }
        }
        None => {
            missing.push("no CPU is selected, so package power is absent from the total".to_string());
            0.0
        }
    };

    let gpu = catalog.resolve(build, Category::Gpu);
    let gpu_w = match gpu {
        Some(component) => match component.dim("power_w") {
            Some(w) => w,
            None => {
                missing.push(format!(
                    "{} has no declared board power",
                    component.display_name()
                ));
                0.0
            }
        },
        None => {
            missing.push("no GPU is selected, so board power is absent from the total".to_string());
            0.0
        }
    };

    let total_w = cpu_w + gpu_w + PLATFORM_ALLOWANCE_W;

    caveats.push(format!(
        "The {:.0} W platform allowance for motherboard, memory, drives and fans is an authored estimate, not a measurement.",
        PLATFORM_ALLOWANCE_W
    ));

    PowerEstimate {
        cpu_w,
        gpu_w,
        platform_w: PLATFORM_ALLOWANCE_W,
        total_w,
        is_estimate: true,
        basis: format!(
            "{:.0} W CPU package + {:.0} W GPU board power + {:.0} W platform allowance",
            cpu_w, gpu_w, PLATFORM_ALLOWANCE_W
        ),
        caveats,
        missing,
    }
}
