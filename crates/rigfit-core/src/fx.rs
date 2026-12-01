//! Pinned currency conversion.
//!
//! RigFit never invents a live exchange rate. The rate below is fixed, dated,
//! and surfaced in the payload so the interface can label the conversion.

/// Pinned USD→INR rate used for the currency toggle.
pub const USD_INR_RATE: f64 = 88.50;

/// Date the pinned rate was captured.
pub const USD_INR_RATE_AS_OF: &str = "2026-11-30";

/// Where the rate came from, shown in the interface.
pub const USD_INR_RATE_SOURCE: &str = "pinned illustrative rate, not live FX";
