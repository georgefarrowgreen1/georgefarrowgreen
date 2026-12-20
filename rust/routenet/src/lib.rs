//! InFlite Fitness's route network (functions/_fitroutenetwork.js) in Rust, for WebAssembly.
//! functions/_fitroutenetwork.rs.js wraps these exports in the six functions the JS module has.
#![forbid(unsafe_code)]
// A negated comparison is how a JS condition that NaN must fail (or pass) reads; the wasm exports take their
// arguments flat, as numbers, on purpose.
#![allow(clippy::neg_cmp_op_on_partial_ord, clippy::manual_range_contains, clippy::too_many_arguments)]

pub mod choices;
mod fdlibm;
pub mod flat;
pub mod geo;
pub mod js;
pub mod network;
#[cfg(feature = "bench")]
pub mod bench;

use choices::{Query, Surface};
use network::{Corridor, Fail};
use serde::de::{self, Deserialize, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use std::fmt;
use wasm_bindgen::prelude::*;

pub fn surface(code: u8) -> Surface {
    match code {
        0 => Surface::Road,
        1 => Surface::Gravel,
        2 => Surface::Mtb,
        _ => Surface::Other,
    }
}

pub fn query(start_lon: f64, start_lat: f64, metres: f64, surface_code: u8, avoid_unpaved: bool) -> Query {
    Query { start: [start_lon, start_lat], metres, surface: surface(surface_code), avoid_unpaved }
}

fn fail(message: Fail) -> JsError {
    JsError::new(message)
}

// ---- corridors: untrusted JSON, read as leniently as the JS reads it ----

/// Any JS value; a number when it is one.
struct LooseNumber(Option<f64>);
/// An array of exactly two numbers.
struct LoosePoint(Option<[f64; 2]>);
/// An array of exactly three such points.
struct LoosePoints(Option<[[f64; 2]; 3]>);
/// `corridor || {}` destructured: what isn't an object has none of the three.
pub struct LooseCorridor(pub Corridor);

macro_rules! anything_else {
    ($none:expr) => {
        fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok($none) }
        fn visit_str<E: de::Error>(self, _: &str) -> Result<Self::Value, E> { Ok($none) }
        fn visit_bytes<E: de::Error>(self, _: &[u8]) -> Result<Self::Value, E> { Ok($none) }
        fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok($none) }
        fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> { Ok($none) }
    };
}
macro_rules! not_a_number {
    () => {
        fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(Self::Value::default()) }
        fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(Self::Value::default()) }
        fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(Self::Value::default()) }
    };
}
fn drain_seq<'de, A: SeqAccess<'de>>(mut seq: A) -> Result<(), A::Error> {
    while seq.next_element::<IgnoredAny>()?.is_some() {}
    Ok(())
}
fn drain_map<'de, A: MapAccess<'de>>(mut map: A) -> Result<(), A::Error> {
    while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
    Ok(())
}

impl<'de> Deserialize<'de> for LooseNumber {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Option<f64>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { f.write_str("any value") }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> { Ok(Some(v as f64)) }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> { Ok(Some(v as f64)) }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Self::Value, E> { Ok(Some(v)) }
            anything_else!(None);
            fn visit_seq<A: SeqAccess<'de>>(self, seq: A) -> Result<Self::Value, A::Error> { drain_seq(seq).map(|_| None) }
            fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Self::Value, A::Error> { drain_map(map).map(|_| None) }
        }
        d.deserialize_any(V).map(LooseNumber)
    }
}

impl<'de> Deserialize<'de> for LoosePoint {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Option<[f64; 2]>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { f.write_str("any value") }
            not_a_number!();
            anything_else!(None);
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut values = [None; 3];
                let mut n = 0usize;
                while let Some(LooseNumber(v)) = seq.next_element()? {
                    if let Some(slot) = values.get_mut(n) {
                        *slot = Some(v);
                    }
                    n += 1;
                }
                Ok(match (n, values[0], values[1]) {
                    (2, Some(Some(x)), Some(Some(y))) => Some([x, y]),
                    _ => None,
                })
            }
            fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Self::Value, A::Error> { drain_map(map).map(|_| None) }
        }
        d.deserialize_any(V).map(LoosePoint)
    }
}

impl<'de> Deserialize<'de> for LoosePoints {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Option<[[f64; 2]; 3]>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { f.write_str("any value") }
            not_a_number!();
            anything_else!(None);
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                let mut points: [Option<[f64; 2]>; 3] = [None; 3];
                let (mut n, mut all) = (0usize, true);
                while let Some(LoosePoint(p)) = seq.next_element()? {
                    match points.get_mut(n) {
                        Some(slot) => *slot = p,
                        None => all = false,
                    }
                    all &= p.is_some();
                    n += 1;
                }
                Ok(match (n == 3 && all, points) {
                    (true, [Some(a), Some(b), Some(c)]) => Some([a, b, c]),
                    _ => None,
                })
            }
            fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Self::Value, A::Error> { drain_map(map).map(|_| None) }
        }
        d.deserialize_any(V).map(LoosePoints)
    }
}

impl<'de> Deserialize<'de> for LooseCorridor {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Corridor;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { f.write_str("any value") }
            not_a_number!();
            anything_else!(Corridor::default());
            fn visit_seq<A: SeqAccess<'de>>(self, seq: A) -> Result<Self::Value, A::Error> {
                drain_seq(seq).map(|_| Corridor::default())
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut c = Corridor::default();
                while let Some(key) = map.next_key::<LooseKey>()? {
                    match key.0 {
                        Some(Field::Points) => c.points = map.next_value::<LoosePoints>()?.0,
                        Some(Field::Metres) => c.metres = map.next_value::<LooseNumber>()?.0,
                        Some(Field::Directions) => c.directions = map.next_value::<LooseNumber>()?.0,
                        None => {
                            map.next_value::<IgnoredAny>()?;
                        }
                    }
                }
                Ok(c)
            }
        }
        d.deserialize_any(V).map(LooseCorridor)
    }
}

enum Field {
    Points,
    Metres,
    Directions,
}
struct LooseKey(Option<Field>);
impl<'de> Deserialize<'de> for LooseKey {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Option<Field>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result { f.write_str("a key") }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
                Ok(match v {
                    "points" => Some(Field::Points),
                    "metres" => Some(Field::Metres),
                    "directions" => Some(Field::Directions),
                    _ => None,
                })
            }
            fn visit_i64<E: de::Error>(self, _: i64) -> Result<Self::Value, E> { Ok(None) }
            fn visit_u64<E: de::Error>(self, _: u64) -> Result<Self::Value, E> { Ok(None) }
            fn visit_f64<E: de::Error>(self, _: f64) -> Result<Self::Value, E> { Ok(None) }
            fn visit_bool<E: de::Error>(self, _: bool) -> Result<Self::Value, E> { Ok(None) }
            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> { Ok(None) }
        }
        d.deserialize_any(V).map(LooseKey)
    }
}

fn indexed_out(found: Option<network::Indexed>) -> Vec<f64> {
    match found {
        None => vec![-1.0],
        Some(f) => {
            let (o, h) = (f.points.get(1).copied().unwrap_or([f64::NAN; 2]), f.points.get(5).copied().unwrap_or([f64::NAN; 2]));
            vec![f.rank as f64, f.bit as f64, o[0], o[1], h[0], h[1]]
        }
    }
}

/// indexedWaypoints(corridors.slice(0, 16), query, seedBearing) → [-1] or [rank, bit, outbound, homeward]: the
/// wrapper returns the corridor's own points, as the JS does.
#[wasm_bindgen]
pub fn indexed_waypoints(
    corridors: JsValue,
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
    seed_bearing: f64,
) -> Result<Vec<f64>, JsError> {
    let list: Vec<LooseCorridor> = serde_wasm_bindgen::from_value(corridors).map_err(|_| fail("routenet: corridors"))?;
    let corridors: Vec<Corridor> = list.into_iter().map(|c| c.0).collect();
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    Ok(indexed_out(network::indexed_waypoints(&corridors, &q, seed_bearing)))
}

/// networkWaypoints(tracks, query) → [k, (n, (x, y) × n) × k]
#[wasm_bindgen]
pub fn network_waypoints(
    tracks: &[f64],
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
) -> Result<Vec<f64>, JsError> {
    let mut r = flat::Reader::new(tracks);
    let tracks = r.tracks().map_err(fail)?;
    r.done().map_err(fail)?;
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    Ok(network_out(&network::network_waypoints(&tracks, &q)))
}

pub fn network_out(plans: &[Vec<[f64; 2]>]) -> Vec<f64> {
    let mut out = vec![plans.len() as f64];
    for p in plans {
        flat::points(&mut out, Some(p));
    }
    out
}

/// excursionWaypoints(route, { from, to }, query) → [-1] or [n, (x, y) × n]
#[wasm_bindgen]
pub fn excursion_waypoints(
    route: &[f64],
    from: f64,
    to: f64,
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
) -> Result<Vec<f64>, JsError> {
    let mut r = flat::Reader::new(route);
    let route = r.route().map_err(fail)?;
    r.done().map_err(fail)?;
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    let found = network::excursion_waypoints(&route, from, to, &q).map_err(fail)?;
    let mut out = Vec::new();
    flat::points(&mut out, found.as_deref());
    Ok(out)
}

/// terrainWaypoints(route, roads, query) → [k, (n, (x, y) × n, anchor, via, priority) × k]
#[wasm_bindgen]
pub fn terrain_waypoints(
    track: &[f64],
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
) -> Result<Vec<f64>, JsError> {
    let mut r = flat::Reader::new(track);
    let track = r.track().map_err(fail)?;
    r.done().map_err(fail)?;
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    let options = network::terrain_waypoints(&track.route, track.roads.as_ref(), &q).map_err(fail)?;
    Ok(terrain_out(&options))
}

pub fn terrain_out(options: &[network::TerrainOption]) -> Vec<f64> {
    let mut out = vec![options.len() as f64];
    for o in options {
        flat::points(&mut out, Some(&o.points));
        out.extend_from_slice(&[o.anchor[0], o.anchor[1], o.via[0], o.via[1], o.priority]);
    }
    out
}

/// connectorWaypoints(tracks, scouts, query) → [-1] or [n, (x, y) × n]
#[wasm_bindgen]
pub fn connector_waypoints(
    tracks: &[f64],
    scouts: &[f64],
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
) -> Result<Vec<f64>, JsError> {
    let mut r = flat::Reader::new(tracks);
    let tracks = r.tracks().map_err(fail)?;
    r.done().map_err(fail)?;
    let mut r = flat::Reader::new(scouts);
    let scouts = r.routes().map_err(fail)?;
    r.done().map_err(fail)?;
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    let found = network::connector_waypoints(&tracks, &scouts, &q).map_err(fail)?;
    let mut out = Vec::new();
    flat::points(&mut out, found.as_deref());
    Ok(out)
}

/// junctionWaypoints(observations, query) → [-1] or [n, (x, y) × n]
#[wasm_bindgen]
pub fn junction_waypoints(
    observations: &[f64],
    start_lon: f64,
    start_lat: f64,
    metres: f64,
    surface_code: u8,
    avoid_unpaved: bool,
) -> Result<Vec<f64>, JsError> {
    let mut r = flat::Reader::new(observations);
    let tracks = r.tracks().map_err(fail)?;
    r.done().map_err(fail)?;
    let q = query(start_lon, start_lat, metres, surface_code, avoid_unpaved);
    let found = network::junction_waypoints(&tracks, &q).map_err(fail)?;
    let mut out = Vec::new();
    flat::points(&mut out, found.as_deref());
    Ok(out)
}

// ---- self-tests: the JS numeric semantics, checked against V8 by the differential test ----

#[wasm_bindgen]
pub fn selftest_to_fixed6(values: &[f64]) -> Vec<f64> {
    values.iter().map(|&v| js::to_fixed6(v)).collect()
}

#[wasm_bindgen]
pub fn selftest_hypot(pairs: &[f64]) -> Vec<f64> {
    pairs.chunks_exact(2).map(|p| js::hypot(p[0], p[1])).collect()
}

#[wasm_bindgen]
pub fn selftest_min_max(pairs: &[f64]) -> Vec<f64> {
    pairs.chunks_exact(2).flat_map(|p| [js::min(p[0], p[1]), js::max(p[0], p[1])]).collect()
}

/// `[...values].sort((a, b) => a - b)`
#[wasm_bindgen]
pub fn selftest_sort(values: &[f64]) -> Vec<f64> {
    let mut v = values.to_vec();
    js::sort_by(&mut v, |a, b| a - b);
    v
}

/// the fdlibm port's sin and cos of each value: equal to Node's Math.sin and Math.cos (not workerd's)
#[wasm_bindgen]
pub fn selftest_fdlibm(values: &[f64]) -> Vec<f64> {
    values.iter().flat_map(|&v| [fdlibm::sin(v), fdlibm::cos(v)]).collect()
}

#[wasm_bindgen]
pub fn selftest_metres_between(quads: &[f64]) -> Vec<f64> {
    quads.chunks_exact(4).map(|q| geo::metres_between(&[q[0], q[1]], &[q[2], q[3]])).collect()
}

/// builtUpMetres for one line, and inUK of each of its points
#[wasm_bindgen]
pub fn selftest_built_up(coords: &[f64]) -> Vec<f64> {
    let points: Vec<[f64; 2]> = coords.chunks_exact(2).map(|p| [p[0], p[1]]).collect();
    let mut out = vec![geo::built_up_metres(&points)];
    out.extend(points.iter().map(|p| if geo::in_uk(p) { 1.0 } else { 0.0 }));
    out
}
