//! Only in the benchmark's builds (feature "bench"): the same six functions behind two other boundaries, to
//! measure against the flat one the wrapper uses —
//!   *_serde: the JS objects themselves, read by serde-wasm-bindgen; results built as JS values by it
//!   *_json:  JSON.stringify'd arguments, read by serde_json; results as a JSON string
//! — and loop_*: each function run `times` times inside the Wasm on one decoded input, which measures the
//! computation without the crossing (the host's Math is still called, unless built with "fdlibm").
use crate::choices::{Query, Roads, Run, Section};
use crate::network::{self, Corridor, Route, Track};
use crate::{flat, surface, LooseCorridor};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
struct QueryIn {
    start: Vec<f64>,
    metres: f64,
    surface: Option<String>,
    #[serde(rename = "avoidUnpaved", default)]
    avoid_unpaved: Option<bool>,
}
#[derive(Deserialize)]
struct RouteIn {
    coords: Vec<Vec<Option<f64>>>,
    metres: Option<f64>,
}
#[derive(Deserialize)]
struct SectionIn {
    start: Option<f64>,
    end: Option<f64>,
}
#[derive(Deserialize)]
struct RunIn {
    start: Option<f64>,
    end: Option<f64>,
    metres: Option<f64>,
}
#[derive(Deserialize)]
struct RoadsIn {
    total: Option<f64>,
    trail: Option<f64>,
    gravel: Option<f64>,
    blocked: Option<f64>,
    #[serde(rename = "mtbOnly")]
    mtb_only: Option<f64>,
    unpaved: Option<f64>,
    #[serde(rename = "difficultGravel")]
    difficult_gravel: Option<f64>,
    #[serde(rename = "difficultMtb")]
    difficult_mtb: Option<f64>,
    sections: Option<Vec<SectionIn>>,
    runs: Option<Vec<RunIn>>,
}
#[derive(Deserialize)]
struct TrackIn {
    route: RouteIn,
    roads: Option<RoadsIn>,
}
#[derive(Deserialize)]
struct Excursion {
    from: f64,
    to: f64,
}

const N: f64 = f64::NAN;
fn q(v: QueryIn) -> Query {
    let code = match v.surface.as_deref() {
        Some("road") => 0,
        Some("gravel") => 1,
        Some("mtb") => 2,
        _ => 3,
    };
    Query {
        start: [v.start.first().copied().unwrap_or(N), v.start.get(1).copied().unwrap_or(N)],
        metres: v.metres,
        surface: surface(code),
        avoid_unpaved: v.avoid_unpaved.unwrap_or(false),
    }
}
fn route(v: RouteIn) -> Route {
    let coords = v
        .coords
        .iter()
        .map(|c| [c.first().copied().flatten().unwrap_or(N), c.get(1).copied().flatten().unwrap_or(N)])
        .collect();
    Route { coords, metres: v.metres.unwrap_or(N) }
}
fn roads(v: RoadsIn) -> Roads {
    Roads {
        total: v.total.unwrap_or(N),
        trail: v.trail.unwrap_or(N),
        gravel: v.gravel.unwrap_or(N),
        blocked: v.blocked.unwrap_or(N),
        mtb_only: v.mtb_only.unwrap_or(N),
        unpaved: v.unpaved.unwrap_or(N),
        difficult_gravel: v.difficult_gravel.unwrap_or(N),
        difficult_mtb: v.difficult_mtb.unwrap_or(N),
        sections: v.sections.map(|s| {
            s.iter().map(|s| Section { start: s.start.unwrap_or(N), end: s.end.unwrap_or(N) }).collect()
        }),
        runs: v
            .runs
            .unwrap_or_default()
            .iter()
            .map(|r| Run { start: r.start.unwrap_or(N), end: r.end.unwrap_or(N), metres: r.metres.unwrap_or(N) })
            .collect(),
    }
}
fn track(v: TrackIn) -> Track {
    Track { route: route(v.route), roads: v.roads.map(roads) }
}
fn tracks(v: Vec<TrackIn>) -> Vec<Track> {
    v.into_iter().map(track).collect()
}

#[derive(Serialize)]
struct TerrainOut<'a> {
    points: &'a [[f64; 2]],
    anchor: [f64; 2],
    via: [f64; 2],
    priority: f64,
}
fn terrain_view(o: &[network::TerrainOption]) -> Vec<TerrainOut<'_>> {
    o.iter().map(|o| TerrainOut { points: &o.points, anchor: o.anchor, via: o.via, priority: o.priority }).collect()
}

fn err<E: std::fmt::Display>(e: E) -> JsError {
    JsError::new(&e.to_string())
}

// ---- serde-wasm-bindgen ----

fn to_js<T: Serialize + ?Sized>(v: &T) -> Result<JsValue, JsError> {
    v.serialize(&serde_wasm_bindgen::Serializer::new().serialize_missing_as_null(true)).map_err(err)
}
fn from_js<T: for<'de> Deserialize<'de>>(v: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(v).map_err(err)
}

#[wasm_bindgen]
pub fn indexed_waypoints_serde(corridors: JsValue, query: JsValue, seed_bearing: f64) -> Result<JsValue, JsError> {
    let c: Vec<LooseCorridor> = from_js(corridors)?;
    let c: Vec<Corridor> = c.into_iter().map(|c| c.0).collect();
    let found = network::indexed_waypoints(&c, &q(from_js(query)?), seed_bearing);
    to_js(&found.map(|f| (f.rank, f.bit, f.points)))
}
#[wasm_bindgen]
pub fn network_waypoints_serde(t: JsValue, query: JsValue) -> Result<JsValue, JsError> {
    to_js(&network::network_waypoints(&tracks(from_js(t)?), &q(from_js(query)?)))
}
#[wasm_bindgen]
pub fn excursion_waypoints_serde(r: JsValue, e: JsValue, query: JsValue) -> Result<JsValue, JsError> {
    let e: Excursion = from_js(e)?;
    to_js(&network::excursion_waypoints(&route(from_js(r)?), e.from, e.to, &q(from_js(query)?)).map_err(err)?)
}
#[wasm_bindgen]
pub fn terrain_waypoints_serde(r: JsValue, roads_: JsValue, query: JsValue) -> Result<JsValue, JsError> {
    let roads_: Option<RoadsIn> = from_js(roads_)?;
    let options = network::terrain_waypoints(&route(from_js(r)?), roads_.map(roads).as_ref(), &q(from_js(query)?))
        .map_err(err)?;
    to_js(&terrain_view(&options))
}
#[wasm_bindgen]
pub fn connector_waypoints_serde(t: JsValue, s: JsValue, query: JsValue) -> Result<JsValue, JsError> {
    to_js(&network::connector_waypoints(&tracks(from_js(t)?), &tracks(from_js(s)?), &q(from_js(query)?)).map_err(err)?)
}
#[wasm_bindgen]
pub fn junction_waypoints_serde(t: JsValue, query: JsValue) -> Result<JsValue, JsError> {
    to_js(&network::junction_waypoints(&tracks(from_js(t)?), &q(from_js(query)?)).map_err(err)?)
}

// ---- JSON strings ----

fn parse<T: for<'de> Deserialize<'de>>(s: &str) -> Result<T, JsError> {
    serde_json::from_str(s).map_err(err)
}
fn json<T: Serialize + ?Sized>(v: &T) -> Result<String, JsError> {
    serde_json::to_string(v).map_err(err)
}

#[wasm_bindgen]
pub fn indexed_waypoints_json(corridors: &str, query: &str, seed_bearing: f64) -> Result<String, JsError> {
    let c: Vec<LooseCorridor> = parse(corridors)?;
    let c: Vec<Corridor> = c.into_iter().map(|c| c.0).collect();
    let found = network::indexed_waypoints(&c, &q(parse(query)?), seed_bearing);
    json(&found.map(|f| (f.rank, f.bit, f.points)))
}
#[wasm_bindgen]
pub fn network_waypoints_json(t: &str, query: &str) -> Result<String, JsError> {
    json(&network::network_waypoints(&tracks(parse(t)?), &q(parse(query)?)))
}
#[wasm_bindgen]
pub fn excursion_waypoints_json(r: &str, e: &str, query: &str) -> Result<String, JsError> {
    let e: Excursion = parse(e)?;
    json(&network::excursion_waypoints(&route(parse(r)?), e.from, e.to, &q(parse(query)?)).map_err(err)?)
}
#[wasm_bindgen]
pub fn terrain_waypoints_json(r: &str, roads_: &str, query: &str) -> Result<String, JsError> {
    let roads_: Option<RoadsIn> = parse(roads_)?;
    let options = network::terrain_waypoints(&route(parse(r)?), roads_.map(roads).as_ref(), &q(parse(query)?))
        .map_err(err)?;
    json(&terrain_view(&options))
}
#[wasm_bindgen]
pub fn connector_waypoints_json(t: &str, s: &str, query: &str) -> Result<String, JsError> {
    json(&network::connector_waypoints(&tracks(parse(t)?), &tracks(parse(s)?), &q(parse(query)?)).map_err(err)?)
}
#[wasm_bindgen]
pub fn junction_waypoints_json(t: &str, query: &str) -> Result<String, JsError> {
    json(&network::junction_waypoints(&tracks(parse(t)?), &q(parse(query)?)).map_err(err)?)
}

// ---- inside the Wasm, no crossing per call: flat inputs decoded once, then `times` runs ----

fn qf(lon: f64, lat: f64, metres: f64, code: u8, avoid: bool) -> Query {
    crate::query(lon, lat, metres, code, avoid)
}
fn sink(v: usize) -> f64 {
    v as f64
}

#[wasm_bindgen]
pub fn loop_indexed_waypoints(c: JsValue, lon: f64, lat: f64, m: f64, s: u8, a: bool, seed: f64, times: u32) -> Result<f64, JsError> {
    let c: Vec<LooseCorridor> = from_js(c)?;
    let c: Vec<Corridor> = c.into_iter().map(|c| c.0).collect();
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::indexed_waypoints(&c, &query, seed).map_or(0, |f| f.points.len());
    }
    Ok(sink(n))
}
#[wasm_bindgen]
pub fn loop_network_waypoints(t: &[f64], lon: f64, lat: f64, m: f64, s: u8, a: bool, times: u32) -> Result<f64, JsError> {
    let tracks = flat::Reader::new(t).tracks().map_err(err)?;
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::network_waypoints(&tracks, &query).len();
    }
    Ok(sink(n))
}
#[wasm_bindgen]
pub fn loop_excursion_waypoints(r: &[f64], from: f64, to: f64, lon: f64, lat: f64, m: f64, s: u8, a: bool, times: u32) -> Result<f64, JsError> {
    let route = flat::Reader::new(r).route().map_err(err)?;
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::excursion_waypoints(&route, from, to, &query).map_err(err)?.map_or(0, |p| p.len());
    }
    Ok(sink(n))
}
#[wasm_bindgen]
pub fn loop_terrain_waypoints(t: &[f64], lon: f64, lat: f64, m: f64, s: u8, a: bool, times: u32) -> Result<f64, JsError> {
    let track = flat::Reader::new(t).track().map_err(err)?;
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::terrain_waypoints(&track.route, track.roads.as_ref(), &query).map_err(err)?.len();
    }
    Ok(sink(n))
}
#[wasm_bindgen]
pub fn loop_connector_waypoints(t: &[f64], sc: &[f64], lon: f64, lat: f64, m: f64, s: u8, a: bool, times: u32) -> Result<f64, JsError> {
    let tracks = flat::Reader::new(t).tracks().map_err(err)?;
    let scouts = flat::Reader::new(sc).routes().map_err(err)?;
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::connector_waypoints(&tracks, &scouts, &query).map_err(err)?.map_or(0, |p| p.len());
    }
    Ok(sink(n))
}
#[wasm_bindgen]
pub fn loop_junction_waypoints(t: &[f64], lon: f64, lat: f64, m: f64, s: u8, a: bool, times: u32) -> Result<f64, JsError> {
    let tracks = flat::Reader::new(t).tracks().map_err(err)?;
    let query = qf(lon, lat, m, s, a);
    let mut n = 0;
    for _ in 0..times {
        n += network::junction_waypoints(&tracks, &query).map_err(err)?.map_or(0, |p| p.len());
    }
    Ok(sink(n))
}
