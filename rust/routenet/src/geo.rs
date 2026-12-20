//! fitness/routes-geometry.js metresBetween, workers/routing/src/coverage.js inUK and
//! workers/routing/src/settlements.js, each operation in the JavaScript's order.
use crate::js;

pub type Pt = [f64; 2];

mod data {
    include!(concat!(env!("OUT_DIR"), "/data.rs"));
}

/// metresBetween(a, b): haversine on a 6371 km sphere.
#[inline]
pub fn metres_between(a: &Pt, b: &Pt) -> f64 {
    let r = std::f64::consts::PI / 180.0;
    let dlat = (b[1] - a[1]) * r;
    let dlon = (b[0] - a[0]) * r;
    let s1 = js::sin(dlat / 2.0);
    let s2 = js::sin(dlon / 2.0);
    // (x ** 2 is x * x in V8, checked by the self-test)
    let q = s1 * s1 + js::cos(a[1] * r) * js::cos(b[1] * r) * (s2 * s2);
    12742e3 * js::atan2(q.sqrt(), js::max(0.0, 1.0 - q).sqrt())
}

/// inUK(p) for a two-number point (the JS also requires both finite).
pub fn in_uk(p: &Pt) -> bool {
    let (x, y) = (p[0], p[1]);
    if !x.is_finite() || !y.is_finite() {
        return false;
    }
    let polygon = &data::UK_POLYGON;
    let mut inside = false;
    let mut j = polygon.len() - 1;
    for i in 0..polygon.len() {
        let [a, b] = polygon[i];
        let [c, d] = polygon[j];
        if (b > y) != (d > y) && x < (c - a) * (y - b) / (d - b) + a {
            inside = !inside;
        }
        j = i;
    }
    inside
}

/// settlementDensity(longitude, latitude): 0 rural or unmapped, up to 4 for an urban centre.
pub fn settlement_density(longitude: f64, latitude: f64) -> f64 {
    if longitude < data::WEST || longitude >= data::EAST || latitude <= data::SOUTH || latitude > data::NORTH {
        return 0.0;
    }
    // grid.rows[Math.floor(...)]: a property named by the integer's string, so only 0, 1, 2, ... (and -0) find one.
    let index = ((data::NORTH - latitude) / data::LATITUDE_STEP).floor();
    if !(index >= 0.0 && index < data::GRID_ROWS.len() as f64) {
        return 0.0;
    }
    let Some(&(at, len)) = data::GRID_ROWS.get(index as usize) else { return 0.0 };
    let Some(row) = data::GRID_CELLS.get(at..at + len) else { return 0.0 };
    let column = ((longitude - data::WEST) / data::LONGITUDE_STEP).floor();
    let (mut low, mut high) = (0usize, row.len() / 3);
    while low < high {
        let middle = (low + high) / 2;
        let index = middle * 3;
        let (Some(&from), Some(&to), Some(&density)) = (row.get(index), row.get(index + 1), row.get(index + 2)) else {
            return 0.0;
        };
        if column < f64::from(from) {
            high = middle;
        } else if column >= f64::from(to) {
            low = middle + 1;
        } else {
            return f64::from(density);
        }
    }
    0.0
}

/// builtUpEdgeMetres([lon, lat], [nextLon, nextLat], metres).
pub fn built_up_edge_metres(a: &Pt, b: &Pt, metres: f64) -> f64 {
    let steps = js::max(1.0, (metres / 250.0).ceil());
    let mut exposure = 0.0;
    // (an infinite step count would never finish in JS; metres is a real distance, so it doesn't arise)
    if steps.is_finite() {
        let mut n = 0.0;
        while n < steps {
            let t = (n + 0.5) / steps;
            exposure += settlement_density(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
            n += 1.0;
        }
    }
    metres / steps * exposure / 4.0
}

/// builtUpMetres(coords).
pub fn built_up_metres(coords: &[Pt]) -> f64 {
    let mut total = 0.0;
    for w in coords.windows(2) {
        total += built_up_edge_metres(&w[0], &w[1], metres_between(&w[0], &w[1]));
    }
    total
}
