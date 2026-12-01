//! Lightweight connection planning.
//!
//! This is a capacity ledger, not an electrical simulation. It answers one
//! question per port kind: can the selected parts physically be plugged in?

use crate::model::{BuildState, Category, PortKind};
use crate::Catalog;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Supply {
    pub component_id: String,
    pub port_id: String,
    pub kind: PortKind,
    pub capacity: u32,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct Connection {
    pub consumer: String,
    pub kind: PortKind,
    pub required: u32,
    pub supplied: u32,
    /// True when every required connector has a matching supply.
    pub satisfied: bool,
    /// Component that provided the capacity, if any.
    pub provider: Option<String>,
}

#[derive(Debug, Clone, Default, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts-export", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts-export", ts(export))]
pub struct ConnectionGraph {
    pub supplies: Vec<Supply>,
    pub connections: Vec<Connection>,
}

/// A GPU's stated power connector, mapped onto the port kinds a PSU provides.
fn gpu_demand(connector: &str) -> Option<(PortKind, u32)> {
    match connector {
        "12vhpwr" => Some((PortKind::Pcie12vhpwr, 1)),
        // A 2x8-pin card can also be fed by one 12V-2x6 cable via an adapter,
        // but the conservative reading is that it needs two 8-pin outputs.
        "2x8pin" => Some((PortKind::Pcie8pin, 2)),
        "1x8pin" => Some((PortKind::Pcie8pin, 1)),
        _ => None,
    }
}

pub fn plan(catalog: &Catalog, build: &BuildState) -> ConnectionGraph {
    let mut graph = ConnectionGraph::default();

    for category in Category::ALL {
        if let Some(component) = catalog.resolve(build, category) {
            for port in &component.ports {
                graph.supplies.push(Supply {
                    component_id: component.id.clone(),
                    port_id: port.id.clone(),
                    kind: port.kind,
                    capacity: port.capacity,
                });
            }
        }
    }

    // GPU power draw is the only demand modelled in V1; it is the one that
    // actually stops a build from being completed.
    if let Some(gpu) = catalog.resolve(build, Category::Gpu) {
        if let Some((kind, required)) = gpu.attr("power_connector").and_then(gpu_demand) {
            // Power comes from the PSU, never from the motherboard.
            let supply = graph
                .supplies
                .iter()
                .filter(|s| s.kind == kind)
                .find(|s| s.capacity >= required);

            graph.connections.push(Connection {
                consumer: gpu.id.clone(),
                kind,
                required,
                supplied: supply.map(|s| s.capacity).unwrap_or(0),
                satisfied: supply.is_some(),
                provider: supply.map(|s| s.component_id.clone()),
            });
        }
    }

    graph
}

impl ConnectionGraph {
    pub fn unsatisfied(&self) -> impl Iterator<Item = &Connection> {
        self.connections.iter().filter(|c| !c.satisfied)
    }
}
