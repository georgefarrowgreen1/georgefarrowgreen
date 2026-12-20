//! The computation alone, natively (no Wasm, no JS): the reference for what Rust itself costs.
//!   node rust/routenet/bench.mjs --native   (writes the inputs and runs this), or by hand:
//!   cargo bench --bench native -- target/bench-inputs.json
//! Native sin/cos/atan2 are the platform's (glibc), not V8's, so results can differ from JS in the last bit;
//! the timings are what they're for.
use routenet::choices::Query;
use routenet::network::{self, Corridor};
use routenet::{flat, LooseCorridor};
use serde_json::Value;
use std::time::Instant;

fn floats(v: &Value) -> Vec<f64> {
    v.as_array().map(|a| a.iter().map(|x| x.as_f64().unwrap_or(f64::NAN)).collect()).unwrap_or_default()
}

fn main() {
    let path = std::env::args().skip(1).find(|a| !a.starts_with("--")).unwrap_or_else(|| "target/bench-inputs.json".into());
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{path}: {e} (run node rust/routenet/bench.mjs --native)"));
    let input: Value = serde_json::from_str(&text).expect("inputs JSON");
    let warmup = input["warmup"].as_u64().unwrap_or(5) as usize;
    let rounds = input["rounds"].as_u64().unwrap_or(20) as usize;
    let mut results = serde_json::Map::new();
    let mut by_name: Vec<(String, Vec<f64>)> = Vec::new();
    for case in input["cases"].as_array().expect("cases") {
        let name = case["name"].as_str().expect("name").to_string();
        let q = floats(&case["query"]);
        let query: Query = routenet::query(q[0], q[1], q[2], q[3] as u8, q[4] != 0.0);
        let run: Box<dyn Fn() -> usize> = match name.as_str() {
            "indexedWaypoints" => {
                let list: Vec<LooseCorridor> = serde_json::from_value(case["corridors"].clone()).expect("corridors");
                let corridors: Vec<Corridor> = list.into_iter().map(|c| c.0).collect();
                let seed = case["seed"].as_f64().unwrap_or(0.0);
                Box::new(move || network::indexed_waypoints(&corridors, &query, seed).map_or(0, |f| f.points.len()))
            }
            "networkWaypoints" => {
                let tracks = flat::Reader::new(&floats(&case["tracks"])).tracks().expect("tracks");
                Box::new(move || network::network_waypoints(&tracks, &query).len())
            }
            "excursionWaypoints" => {
                let route = flat::Reader::new(&floats(&case["route"])).route().expect("route");
                let (from, to) = (case["from"].as_f64().unwrap_or(f64::NAN), case["to"].as_f64().unwrap_or(f64::NAN));
                Box::new(move || network::excursion_waypoints(&route, from, to, &query).ok().flatten().map_or(0, |p| p.len()))
            }
            "terrainWaypoints" => {
                let track = flat::Reader::new(&floats(&case["track"])).track().expect("track");
                Box::new(move || network::terrain_waypoints(&track.route, track.roads.as_ref(), &query).map_or(0, |o| o.len()))
            }
            "connectorWaypoints" => {
                let tracks = flat::Reader::new(&floats(&case["tracks"])).tracks().expect("tracks");
                let scouts = flat::Reader::new(&floats(&case["scouts"])).routes().expect("scouts");
                Box::new(move || network::connector_waypoints(&tracks, &scouts, &query).ok().flatten().map_or(0, |p| p.len()))
            }
            "junctionWaypoints" => {
                let tracks = flat::Reader::new(&floats(&case["tracks"])).tracks().expect("tracks");
                Box::new(move || network::junction_waypoints(&tracks, &query).ok().flatten().map_or(0, |p| p.len()))
            }
            other => panic!("unknown function {other}"),
        };
        let mut sink = 0usize;
        for _ in 0..warmup {
            sink = sink.wrapping_add(run());
        }
        let entry = match by_name.iter().position(|(n, _)| *n == name) {
            Some(i) => i,
            None => {
                by_name.push((name.clone(), Vec::new()));
                by_name.len() - 1
            }
        };
        for _ in 0..rounds {
            let t = Instant::now();
            sink = sink.wrapping_add(run());
            by_name[entry].1.push(t.elapsed().as_secs_f64() * 1e6);
        }
        std::hint::black_box(sink);
    }
    for (name, mut us) in by_name {
        us.sort_by(|a, b| a.total_cmp(b));
        let at = |q: f64| us[((us.len() as f64 * q).ceil() as usize).saturating_sub(1).min(us.len() - 1)];
        let mean = us.iter().sum::<f64>() / us.len() as f64;
        let mut m = serde_json::Map::new();
        m.insert("calls".into(), us.len().into());
        m.insert("median_us".into(), at(0.5).into());
        m.insert("p99_us".into(), at(0.99).into());
        m.insert("mean_us".into(), mean.into());
        results.insert(name, Value::Object(m));
    }
    println!("{}", Value::Object(results));
}
