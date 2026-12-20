//! What the route network uses from functions/_fitroutechoices.js: DISTANCE_TOLERANCE, MIN_TERRAIN_SHARE,
//! terrainAccess and routeQuality (with shortExcursion).
use crate::geo::{metres_between, Pt};
use crate::js;
use std::collections::{HashMap, HashSet};

pub const DISTANCE_TOLERANCE: f64 = 0.10;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Surface {
    Road,
    Gravel,
    Mtb,
    /// "mixed", or any other surface with no MIN_TERRAIN_SHARE entry
    Other,
}

/// `MIN_TERRAIN_SHARE[query.surface] || 0`
pub fn min_terrain_share(surface: Surface) -> f64 {
    match surface {
        Surface::Gravel => 0.18,
        Surface::Mtb => 0.25,
        _ => 0.0,
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Query {
    pub start: Pt,
    pub metres: f64,
    pub surface: Surface,
    pub avoid_unpaved: bool,
}

/// What roadData returns, as far as the network reads it. A field the object lacks is NaN, which behaves as
/// `undefined` does wherever these are used (comparisons, truthiness, arithmetic).
#[derive(Clone, Debug, Default)]
pub struct Roads {
    pub total: f64,
    pub trail: f64,
    pub gravel: f64,
    pub blocked: f64,
    pub mtb_only: f64,
    pub unpaved: f64,
    pub difficult_gravel: f64,
    pub difficult_mtb: f64,
    /// None: `sections` isn't an array
    pub sections: Option<Vec<Section>>,
    pub runs: Vec<Run>,
}

#[derive(Clone, Copy, Debug)]
pub struct Section {
    pub start: f64,
    pub end: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct Run {
    pub start: f64,
    pub end: f64,
    pub metres: f64,
}

/// terrainAccess(data, query); `None` is a null or missing roads object.
pub fn terrain_access(data: Option<&Roads>, query: &Query) -> bool {
    let blocked = data.map_or(f64::NAN, |d| d.blocked);
    let mtb_only = data.map_or(f64::NAN, |d| d.mtb_only);
    if blocked > 0.0 || (query.surface != Surface::Mtb && mtb_only > 0.0) {
        return false;
    }
    if query.surface == Surface::Road && query.avoid_unpaved {
        return !(data.map_or(f64::NAN, |d| d.unpaved) > 0.0);
    }
    match query.surface {
        Surface::Gravel => data.is_some_and(|d| d.difficult_gravel == 0.0),
        Surface::Mtb => data.is_some_and(|d| d.difficult_mtb == 0.0),
        _ => true,
    }
}

/// A vertex as routeQuality names it: `${x.toFixed(6)},${y.toFixed(6)}`. Two strings are equal exactly when
/// both coordinates round to the same digits with the same sign character, so the key is (negative, digits)
/// for each (NaN, infinities and 1e21 and above, which toFixed writes another way, by their bits).
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Debug)]
pub struct VertexKey([u64; 2]);

fn fixed6_key(x: f64) -> u64 {
    if x.is_finite() && x.abs() < 8_589_934_592.0 {
        // Different digits n give different doubles n/10^6 here (their spacing is far below 10^-6), so the
        // rounded value's bits stand for the digits; the sign bit carries the "-" (which "-0.000000" has too).
        js::to_fixed6(x).abs().to_bits() | ((x < 0.0) as u64) << 63
    } else if x.is_nan() {
        u64::MAX
    } else {
        // (large or infinite: the number's own string, so its value; flipped so as not to meet the keys above)
        (1u64 << 63) ^ x.to_bits()
    }
}

impl VertexKey {
    pub fn of(p: &Pt) -> Self {
        VertexKey([fixed6_key(p[0]), fixed6_key(p[1])])
    }
}

#[derive(Clone, Copy, Debug)]
struct Vertex {
    point: Pt,
    key: VertexKey,
    metres: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct Excursion {
    pub from: f64,
    pub to: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct Quality {
    pub overlap: f64,
    pub interior_overlap: f64,
    pub longest_backtrack: f64,
    pub excursion: Option<Excursion>,
}

/// Samples past this many would take JavaScript minutes and gigabytes; only a route of millions of kilometres
/// gets there. Rust stops instead.
const MAX_SAMPLES: usize = 50_000_000;

/// routeQuality(coords)
pub fn route_quality(coords: &[Pt]) -> Result<Quality, &'static str> {
    let mut seen: HashSet<(VertexKey, VertexKey)> = HashSet::new();
    let mut stack: Vec<(VertexKey, Pt)> = Vec::new();
    let mut traversed: Vec<((VertexKey, VertexKey), f64)> = Vec::new();
    let mut vertices: Vec<Vertex> = Vec::new();
    let (mut repeated, mut total, mut returning, mut longest_backtrack) = (0.0, 0.0, 0.0, 0.0);
    for point in coords {
        let vertex = VertexKey::of(point);
        let last = vertices.last().copied();
        if last.is_some_and(|l| l.key == vertex) {
            continue;
        }
        let previous = stack.last().copied();
        let n = stack.len();
        if n > 1 && stack[n - 2].0 == vertex {
            if let Some((_, p)) = previous {
                returning += metres_between(&p, point);
            }
            longest_backtrack = js::max(longest_backtrack, returning);
            stack.pop();
        } else {
            returning = 0.0;
            stack.push((vertex, *point));
        }
        if let Some(last) = last {
            let a = last.key;
            let edge = if a < vertex { (a, vertex) } else { (vertex, a) };
            let length = metres_between(&last.point, point);
            total += length;
            if seen.contains(&edge) {
                repeated += length;
            }
            seen.insert(edge);
            traversed.push((edge, length));
        }
        vertices.push(Vertex { point: *point, key: vertex, metres: total });
    }
    let mut access_metres = 0.0;
    if !traversed.is_empty() {
        let (mut i, mut j) = (0usize, traversed.len() - 1);
        while i < j && traversed[i].0 == traversed[j].0 {
            access_metres += traversed[i].1;
            i += 1;
            j -= 1;
        }
    }
    let has_total = js::truthy(total);
    Ok(Quality {
        overlap: if has_total { repeated / total } else { 1.0 },
        interior_overlap: if has_total { js::max(0.0, repeated - access_metres) / total } else { 1.0 },
        longest_backtrack,
        excursion: if longest_backtrack <= 10.0 { short_excursion(&vertices, total)? } else { None },
    })
}

#[derive(Clone, Copy)]
struct Xy {
    x: f64,
    y: f64,
}

fn short_excursion(vertices: &[Vertex], total: f64) -> Result<Option<Excursion>, &'static str> {
    let limit = js::min(1800.0, total * 0.12);
    let mut visits: HashMap<VertexKey, usize> = HashMap::new();
    for (i, vertex) in vertices.iter().enumerate() {
        let previous = visits.insert(vertex.key, i);
        let Some(previous) = previous else { continue };
        let length = vertex.metres - vertices[previous].metres;
        if length < 55.0 || length > limit {
            continue;
        }
        let (mut from, mut to) = (previous, i);
        while from > 0 && to + 1 < vertices.len() && vertices[from - 1].key == vertices[to + 1].key {
            from -= 1;
            to += 1;
        }
        return Ok(Some(Excursion { from: vertices[from].metres, to: vertices[to].metres }));
    }

    let spacing = 20.0;
    let Some(start) = vertices.first().map(|v| v.point) else { return Ok(None) };
    if limit < 160.0 {
        return Ok(None);
    }
    let lon_scale = 111320.0 * js::cos(start[1] * std::f64::consts::PI / 180.0);
    let mut samples: Vec<Xy> = Vec::new();
    let mut at = 0.0;
    for w in vertices.windows(2) {
        let (a, b) = (&w[0], &w[1]);
        let length = b.metres - a.metres;
        while at <= b.metres {
            if samples.len() >= MAX_SAMPLES {
                return Err("routenet: route too long to sample");
            }
            let t = (at - a.metres) / length;
            samples.push(Xy {
                x: (a.point[0] + t * (b.point[0] - a.point[0]) - start[0]) * lon_scale,
                y: (a.point[1] + t * (b.point[1] - a.point[1]) - start[1]) * 111320.0,
            });
            at += spacing;
        }
    }
    let gap = |a: &Xy, b: &Xy| {
        let (dx, dy) = (a.x - b.x, a.y - b.y);
        dx * dx + dy * dy
    };
    let lookback = (limit / spacing).floor();
    let mut to = 10usize;
    while to + 2 < samples.len() {
        let (exit, after) = (&samples[to], &samples[to + 2]);
        let oldest = js::max(2.0, to as f64 - lookback);
        let mut from = to as f64 - 8.0;
        while from >= oldest {
            let f = from as usize; // (from >= oldest >= 2: a whole, non-negative index)
            let entry = &samples[f];
            if gap(entry, exit) > 576.0 {
                from -= 1.0;
                continue;
            }
            let before = &samples[f - 2];
            let (dx, dy) = (entry.x - before.x, entry.y - before.y);
            let (ex, ey) = (after.x - exit.x, after.y - exit.y);
            if dx * ex + dy * ey < -0.2 * js::hypot(dx, dy) * js::hypot(ex, ey) {
                from -= 1.0;
                continue;
            }
            let length = (to - f) as f64 * spacing;
            let l = length * 0.36;
            if gap(entry, &samples[(f + to) / 2]) < l * l {
                from -= 1.0;
                continue;
            }
            if [1usize, 2, 3].iter().any(|&step| gap(&samples[f + step], &samples[to - step]) > 1024.0) {
                from -= 1.0;
                continue;
            }
            return Ok(Some(Excursion { from: f as f64 * spacing, to: to as f64 * spacing }));
        }
        to += 1;
    }
    Ok(None)
}
