//! functions/_fitroutenetwork.js, function by function and in the same order of operations. Where the JS
//! would throw (a TypeError on a route with no coordinates, or on missing roads), these return Err.
use crate::choices::{min_terrain_share, route_quality, terrain_access, Query, Roads, Surface, DISTANCE_TOLERANCE};
use crate::geo::{built_up_edge_metres, built_up_metres, in_uk, metres_between, Pt};
use crate::js;
use std::collections::{HashMap, HashSet};

pub type Fail = &'static str;
const NO_POINT: Fail = "routenet: Cannot read properties of undefined (reading 'slice')";
const NO_ROADS: Fail = "routenet: Cannot read properties of null (reading 'total')";
const NO_SECTIONS: Fail = "routenet: Cannot read properties of undefined (reading '0')";

const PI: f64 = std::f64::consts::PI;

#[derive(Clone, Debug)]
pub struct Route {
    pub coords: Vec<Pt>,
    pub metres: f64,
}

#[derive(Clone, Debug)]
pub struct Track {
    pub route: Route,
    pub roads: Option<Roads>,
}

/// keyOf(point) = point[0] + "," + point[1]: equal strings exactly when the numbers are equal, with -0 the same
/// as 0 (both "0") and NaN the same as NaN.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct PointKey([u64; 2]);

impl PointKey {
    #[inline]
    pub fn of(p: &Pt) -> Self {
        let n = |x: f64| if x.is_nan() { 0x7ff8_0000_0000_0000 } else if x == 0.0 { 0 } else { x.to_bits() };
        PointKey([n(p[0]), n(p[1])])
    }
}

/// `points.filter((p, i) => !i || keyOf(p) !== keyOf(points[i - 1]))`
fn without_repeats(points: &[Pt]) -> Vec<Pt> {
    let mut out = Vec::with_capacity(points.len());
    for (i, p) in points.iter().enumerate() {
        if i == 0 || PointKey::of(p) != PointKey::of(&points[i - 1]) {
            out.push(*p);
        }
    }
    out
}

#[inline]
fn gap(a: &Sample, b: &Sample) -> f64 {
    js::hypot(a.x - b.x, a.y - b.y)
}

#[inline]
fn angle_gap(first: f64, second: f64) -> f64 {
    ((first - second + 540.0) % 360.0 - 180.0).abs()
}

#[inline]
fn point_ok(p: &Pt) -> bool {
    p[0].is_finite() && p[1].is_finite() && p[0].abs() <= 180.0 && p[1].abs() < 85.0
}

/// A corridor as the JS reads it: `points` only when it is an array of three arrays of exactly two numbers each;
/// `metres` and `directions` only when they are numbers.
#[derive(Clone, Debug, Default)]
pub struct Corridor {
    pub points: Option<[Pt; 3]>,
    pub metres: Option<f64>,
    pub directions: Option<f64>,
}

#[derive(Clone, Debug)]
pub struct Indexed {
    /// which corridor (its index) and which way round (1 as given, 2 reversed)
    pub rank: usize,
    pub bit: u8,
    pub points: Vec<Pt>,
}

/// indexedWaypoints(corridors, query, seedBearing)
pub fn indexed_waypoints(corridors: &[Corridor], query: &Query, seed_bearing: f64) -> Option<Indexed> {
    let start = query.start;
    let target = query.metres;
    let scale = 111320.0 * js::cos(start[1] * PI / 180.0);
    let detour = match query.surface {
        Surface::Mtb => 1.46,
        Surface::Gravel => 1.36,
        _ => 1.25,
    };
    let via = |a: &Pt, b: &Pt, direct: f64, slack: f64, side: f64| -> Pt {
        let offset = (slack * (2.0 * direct + slack)).sqrt() / 2.0;
        [
            js::to_fixed6((a[0] + b[0]) / 2.0 - side * (b[1] - a[1]) * 111320.0 / direct * offset / scale),
            js::to_fixed6((a[1] + b[1]) / 2.0 + side * (b[0] - a[0]) * scale / direct * offset / 111320.0),
        ]
    };
    let mut chosen: Option<(Indexed, f64)> = None;
    for (rank, corridor) in corridors.iter().take(16).enumerate() {
        let Some(points) = corridor.points else { continue };
        if points.iter().any(|p| !point_ok(p)) {
            continue;
        }
        let Some(metres) = corridor.metres.filter(|m| js::is_integer(*m)) else { continue };
        if metres < 150.0 || metres > target * 0.26 {
            continue;
        }
        // ([1, 2, 3].includes(directions))
        let directions = match corridor.directions {
            Some(d) if d == 1.0 || d == 2.0 || d == 3.0 => d as u8,
            _ => continue,
        };
        let middle = points[1];
        let bearing =
            (js::atan2((middle[0] - start[0]) * scale, (middle[1] - start[1]) * 111320.0) * 180.0 / PI + 360.0) % 360.0;
        for bit in [1u8, 2] {
            if directions & bit == 0 {
                continue;
            }
            let anchors = if bit == 1 { points } else { [points[2], points[1], points[0]] };
            let (entry, exit) = (anchors[0], anchors[2]);
            let outgoing = metres_between(&start, &entry);
            let returning = metres_between(&exit, &start);
            if js::min(outgoing, returning) < target * 0.08 {
                continue;
            }
            let slack = js::max(0.0, (target - metres) / detour - outgoing - returning);
            let side = js::sign_or_one(
                (entry[1] - start[1]) * (exit[0] - start[0]) - (entry[0] - start[0]) * (exit[1] - start[1]),
            );
            let outbound = via(&start, &entry, outgoing, slack * 0.52, side);
            let homeward = via(&exit, &start, returning, slack * 0.48, side);
            if !in_uk(&outbound) || !in_uk(&homeward) {
                continue;
            }
            let route = vec![start, outbound, anchors[0], anchors[1], anchors[2], homeward, start];
            let cost = built_up_metres(&route) / target * (if query.surface == Surface::Road { 0.32 } else { 0.87 })
                + angle_gap(seed_bearing, bearing) / 180.0 * 0.11
                + rank as f64 * 0.008;
            if chosen.as_ref().is_none_or(|(_, best)| cost < *best) {
                chosen = Some((Indexed { rank, bit, points: route }, cost));
            }
        }
    }
    chosen.map(|(indexed, _)| indexed)
}

#[derive(Clone, Copy, Debug)]
struct Sample {
    point: Pt,
    length: f64,
    x: f64,
    y: f64,
    terrain: f64,
}

/// One sampleLeg result: every sample made (`arena`), and by index the ones it returns as `samples` and as
/// `matches` (insertion order, as Map.values() gives them). An index stands for the object's identity.
struct Leg {
    arena: Vec<Sample>,
    samples: Vec<usize>,
    matches: Vec<usize>,
}

fn sample_leg(track: &Track, query: &Query, backwards: bool, junctions: Option<&HashSet<PointKey>>) -> Leg {
    let route = &track.route;
    let total = route.metres;
    let coords = &route.coords;
    let step = query.metres / 32.0;
    let limit = js::min(query.metres * 0.84, total * 0.86);
    let x_scale = 111320.0 * js::cos(query.start[1] * PI / 180.0);
    let roads = track.roads.as_ref();
    let factor = match roads {
        Some(r) if js::truthy(r.total) => total / r.total,
        _ => 1.0,
    };
    let mut sections: Vec<(f64, f64)> = roads
        .and_then(|r| r.sections.as_ref())
        .map(|s| {
            s.iter()
                .map(|sec| {
                    if backwards {
                        (total - sec.end * factor, total - sec.start * factor)
                    } else {
                        (sec.start * factor, sec.end * factor)
                    }
                })
                .collect()
        })
        .unwrap_or_default();
    if backwards {
        sections.reverse();
    }

    let (mut length, mut next, mut section, mut terrain) = (0.0, step, 0usize, 0.0);
    let mut leg = Leg { arena: Vec::new(), samples: Vec::new(), matches: Vec::new() };
    let mut matched: HashSet<PointKey> = HashSet::new();
    let n = coords.len() as isize;
    let direction: isize = if backwards { -1 } else { 1 };
    let mut i: isize = if backwards { n - 2 } else { 1 };
    while i >= 0 && i < n {
        let (Some(point), Some(previous)) = (coords.get(i as usize), coords.get((i - direction) as usize)) else {
            break;
        };
        i += direction;
        length += metres_between(previous, point);
        if length > limit {
            break;
        }
        let key = PointKey::of(point);
        let meet = junctions.is_some_and(|j| j.contains(&key)) && !matched.contains(&key);
        if length < next && !meet {
            continue;
        }
        while let Some(&(from, to)) = sections.get(section) {
            if !(to <= length) {
                break;
            }
            terrain += to - from;
            section += 1;
        }
        let sample = Sample {
            point: *point,
            length,
            x: (point[0] - query.start[0]) * x_scale,
            y: (point[1] - query.start[1]) * 111320.0,
            terrain: terrain + js::max(0.0, length - sections.get(section).map_or(length, |s| s.0)),
        };
        leg.arena.push(sample);
        let index = leg.arena.len() - 1;
        if meet {
            matched.insert(key);
            leg.matches.push(index);
        }
        if length >= next {
            leg.samples.push(index);
            next = ((length / step).floor() + 1.0) * step;
        }
    }
    leg
}

#[derive(Clone, Copy, Debug)]
struct Arm {
    backward: bool,
    leg: usize,
    end: usize,
    mid: usize,
}

fn arms(leg: &Leg, leg_index: usize, backward: bool, target: f64, ends: &[usize]) -> Vec<Arm> {
    let mut choices = Vec::new();
    if leg.samples.is_empty() {
        return choices;
    }
    let mut middle = 0usize;
    for &end in ends {
        let Some(e) = leg.arena.get(end) else { continue };
        if e.length < target * 0.16 {
            continue;
        }
        while let Some(s) = leg.samples.get(middle + 1).and_then(|&k| leg.arena.get(k)) {
            if s.length <= e.length * 0.55 {
                middle += 1;
            } else {
                break;
            }
        }
        if let Some(&mid) = leg.samples.get(middle) {
            choices.push(Arm { backward, leg: leg_index, end, mid });
        }
    }
    choices
}

struct Legs {
    forward: Vec<Leg>,
    backward: Vec<Leg>,
}

impl Legs {
    fn leg(&self, arm: &Arm) -> Option<&Leg> {
        if arm.backward { self.backward.get(arm.leg) } else { self.forward.get(arm.leg) }
    }
    fn sample(&self, arm: &Arm, index: usize) -> Sample {
        self.leg(arm).and_then(|l| l.arena.get(index)).copied().unwrap_or(Sample {
            point: [f64::NAN; 2],
            length: f64::NAN,
            x: f64::NAN,
            y: f64::NAN,
            terrain: f64::NAN,
        })
    }
    fn checkpoints(&self, arm: &Arm) -> Vec<Sample> {
        let mut out = Vec::new();
        let Some(leg) = self.leg(arm) else { return out };
        let end = self.sample(arm, arm.end);
        let length = |k: usize| leg.samples.get(k).and_then(|&s| leg.arena.get(s)).map_or(f64::NAN, |s| s.length);
        let mut points: Vec<usize> = Vec::new();
        let mut i = 0usize;
        for fraction in [0.25, 0.5, 0.75] {
            let wanted = end.length * fraction;
            while i + 1 < leg.samples.len() && (length(i + 1) - wanted).abs() < (length(i) - wanted).abs() {
                i += 1;
            }
            let Some(&current) = leg.samples.get(i) else { break };
            if length(i) < end.length && points.last() != Some(&current) {
                points.push(current);
            }
        }
        out.extend(points.iter().filter_map(|&k| leg.arena.get(k)).copied());
        out.push(end);
        out
    }
}

/// networkWaypoints(tracks, query)
pub fn network_waypoints(tracks: &[Track], query: &Query) -> Vec<Vec<Pt>> {
    let target = query.metres;
    let off_road = matches!(query.surface, Surface::Gravel | Surface::Mtb);
    let minimum = min_terrain_share(query.surface);
    let mut legs = Legs { forward: Vec::with_capacity(tracks.len()), backward: Vec::with_capacity(tracks.len()) };
    let mut junctions: HashMap<PointKey, Vec<usize>> = HashMap::new();
    let mut outward: Vec<Vec<Arm>> = Vec::with_capacity(tracks.len());
    let mut all_outward: Vec<Arm> = Vec::new();
    for (index, track) in tracks.iter().enumerate() {
        let leg = sample_leg(track, query, false, None);
        let leg_arms = arms(&leg, index, false, target, &leg.samples);
        for arm in &leg_arms {
            let key = leg.arena.get(arm.end).map_or(PointKey([0; 2]), |s| PointKey::of(&s.point));
            junctions.entry(key).or_default().push(all_outward.len());
            all_outward.push(*arm);
        }
        outward.push(leg_arms);
        legs.forward.push(leg);
    }
    let junction_keys: HashSet<PointKey> = junctions.keys().copied().collect();

    #[derive(Clone)]
    struct Pair {
        a: Arm,
        b: Arm,
        score: f64,
    }
    let mut pairs: Vec<Pair> = Vec::new();
    let consider = |legs: &Legs, pairs: &mut Vec<Pair>, a: &Arm, b: &Arm, shared_vertex: bool| {
        let (a_end, b_end) = (legs.sample(a, a.end), legs.sample(b, b.end));
        let connector = gap(&a_end, &b_end);
        if connector > target * 0.29 || gap(&legs.sample(a, a.mid), &legs.sample(b, b.mid)) < target * 0.07 {
            return;
        }
        let error = (a_end.length + b_end.length + 1.4 * connector - target).abs() / target;
        if error > 0.12 {
            return;
        }
        let evidence = (a_end.terrain + b_end.terrain) / target;
        if off_road && evidence < minimum * 0.4 {
            return;
        }
        let terrain_cost = if off_road { 4.0 * js::max(0.0, minimum - evidence) - 1.4 * evidence } else { 0.0 };
        let score =
            error * 8.0 + connector / target * 2.5 + terrain_cost - (if shared_vertex { 0.32 } else { 0.0 });
        pairs.push(Pair { a: *a, b: *b, score });
    };
    for (index, track) in tracks.iter().enumerate() {
        let leg = sample_leg(track, query, true, Some(&junction_keys));
        let by_length = arms(&leg, index, true, target, &leg.samples);
        let by_junction = arms(&leg, index, true, target, &leg.matches);
        legs.backward.push(leg);
        for b in &by_length {
            for a in &all_outward {
                consider(&legs, &mut pairs, a, b, false);
            }
        }
        // (a.samples !== sameTrack: an arm of another track's outward leg)
        for b in &by_junction {
            let key = PointKey::of(&legs.sample(b, b.end).point);
            for &k in junctions.get(&key).map_or(&[][..], |v| v.as_slice()) {
                if let Some(a) = all_outward.get(k) {
                    if a.leg != index {
                        consider(&legs, &mut pairs, a, b, true);
                    }
                }
            }
        }
    }
    sort_pairs(&mut pairs, |p| p.score);

    struct Selected {
        forward: [Sample; 4],
        reverse: [Sample; 4],
        points: Vec<Pt>,
    }
    let mut selected: Vec<Selected> = Vec::new();
    for Pair { a, b, .. } in &pairs {
        let signature = [legs.sample(a, a.mid), legs.sample(a, a.end), legs.sample(b, b.end), legs.sample(b, b.mid)];
        let similar = |other: &[Sample; 4]| signature.iter().zip(other.iter()).all(|(p, o)| gap(p, o) < target * 0.10);
        if selected.iter().any(|other| similar(&other.forward) || similar(&other.reverse)) {
            continue;
        }
        let mut points: Vec<Sample> = Vec::new();
        let mut checkpoints = legs.checkpoints(a);
        let mut back = legs.checkpoints(b);
        back.reverse();
        checkpoints.extend(back);
        for point in checkpoints {
            let keep = match points.last() {
                None => true,
                Some(last) => gap(last, &point) > js::min(120.0, target * 0.012),
            };
            if keep {
                points.push(point);
            }
        }
        if points.len() < 3 {
            continue;
        }
        let mut reverse = signature;
        reverse.reverse();
        let mut route = Vec::with_capacity(points.len() + 2);
        route.push(query.start);
        route.extend(points.iter().map(|p| p.point));
        route.push(query.start);
        selected.push(Selected { forward: signature, reverse, points: route });
        if selected.len() == 3 {
            break;
        }
    }
    selected.into_iter().map(|s| s.points).collect()
}

fn sort_pairs<T: Clone>(v: &mut Vec<T>, key: impl Fn(&T) -> f64) {
    js::sort_by(v, |a, b| key(a) - key(b));
}

/// trackSampler(route): cumulative distances, and pointAt.
struct Sampler<'a> {
    coords: &'a [Pt],
    distance: Vec<f64>,
}

impl<'a> Sampler<'a> {
    fn new(coords: &'a [Pt]) -> Self {
        let mut distance = Vec::with_capacity(coords.len().max(1));
        distance.push(0.0);
        let mut total = 0.0;
        for w in coords.windows(2) {
            total += metres_between(&w[0], &w[1]);
            distance.push(total);
        }
        Sampler { coords, distance }
    }
    fn total(&self) -> f64 {
        self.distance.last().copied().unwrap_or(f64::NAN)
    }
    fn d(&self, i: usize) -> f64 {
        self.distance.get(i).copied().unwrap_or(f64::NAN)
    }
    fn point_at(&self, metres: f64, interpolate: bool) -> Result<Pt, Fail> {
        let (mut lo, mut hi) = (0usize, self.coords.len().saturating_sub(1));
        while lo < hi {
            let mid = (lo + hi) / 2;
            if self.d(mid) < metres {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        if interpolate && lo > 0 && metres < self.d(lo) {
            if let (Some(before), Some(after)) = (self.coords.get(lo - 1), self.coords.get(lo)) {
                let fraction = (metres - self.d(lo - 1)) / (self.d(lo) - self.d(lo - 1));
                return Ok([
                    js::to_fixed6(before[0] + (after[0] - before[0]) * fraction),
                    js::to_fixed6(before[1] + (after[1] - before[1]) * fraction),
                ]);
            }
        }
        self.coords.get(lo).copied().ok_or(NO_POINT)
    }
}

/// excursionWaypoints(route, { from, to }, query)
pub fn excursion_waypoints(route: &Route, from: f64, to: f64, query: &Query) -> Result<Option<Vec<Pt>>, Fail> {
    let sampler = Sampler::new(&route.coords);
    let total = sampler.total();
    let removed = to - from;
    let remaining = total - removed;
    if (remaining - query.metres).abs() > query.metres * 0.12 {
        return Ok(None);
    }
    let mut samples: Vec<f64> = [0.12, 0.30, 0.50, 0.70, 0.88]
        .iter()
        .map(|fraction| {
            let at = remaining * fraction;
            if at < from {
                at
            } else {
                at + removed
            }
        })
        .collect();
    if from > 150.0 {
        samples.push(from - 90.0);
    }
    if total - to > 150.0 {
        samples.push(to + 90.0);
    }
    js::sort_by(&mut samples, |a, b| a - b);
    let mut points = vec![query.start];
    for sample in samples {
        let point = sampler.point_at(sample, true)?;
        let last = points.last().copied().unwrap_or(query.start);
        if metres_between(&point, &last) >= 65.0 && metres_between(&point, &query.start) >= 65.0 {
            points.push(point);
        }
    }
    points.push(query.start);
    Ok(if points.len() >= 5 { Some(points) } else { None })
}

#[derive(Clone, Debug)]
pub struct TerrainOption {
    pub points: Vec<Pt>,
    pub anchor: Pt,
    pub via: Pt,
    pub priority: f64,
}

/// terrainWaypoints(route, roads, query)
pub fn terrain_waypoints(route: &Route, roads: Option<&Roads>, query: &Query) -> Result<Vec<TerrainOption>, Fail> {
    let Some(roads) = roads.filter(|r| !r.runs.is_empty()) else { return Ok(Vec::new()) };
    let start = query.start;
    let target = query.metres;
    let x_scale = 111320.0 * js::cos(start[1] * PI / 180.0);
    let factor = route.metres / roads.total;
    let mut runs: Vec<_> = roads.runs.iter().filter(|run| run.metres >= target * 0.019).copied().collect();
    js::sort_by(&mut runs, |a, b| b.metres - a.metres);
    runs.truncate(5);
    if runs.is_empty() {
        return Ok(Vec::new());
    }
    let sampler = Sampler::new(&route.coords);
    let mut options = Vec::new();
    for run in &runs {
        let length = (run.end - run.start) * factor;
        let mut corridor = [[0.0; 2]; 5];
        for (slot, f) in corridor.iter_mut().zip([0.03, 0.27, 0.5, 0.73, 0.97]) {
            *slot = sampler.point_at(run.start * factor + length * f, false)?;
        }
        for before in [false, true] {
            let (end, other) = if before { (corridor[0], corridor[4]) } else { (corridor[4], corridor[0]) };
            let direct = metres_between(&start, &other);
            let chord = metres_between(&start, &end);
            let remaining = (target - length) / (if query.surface == Surface::Mtb { 1.48 } else { 1.36 }) - direct;
            if chord < target * 0.055 || remaining < chord || remaining > target * 0.71 {
                continue;
            }
            let height = (remaining * remaining - chord * chord).sqrt() / 2.0;
            let x = (end[0] - start[0]) * x_scale;
            let y = (end[1] - start[1]) * 111320.0;
            let side =
                js::sign_or_one(x * (other[1] - start[1]) * 111320.0 - y * (other[0] - start[0]) * x_scale);
            let via = [
                js::to_fixed6(start[0] + (x / 2.0 + side * y / chord * height) / x_scale),
                js::to_fixed6(start[1] + (y / 2.0 - side * x / chord * height) / 111320.0),
            ];
            let mut route_points = Vec::with_capacity(8);
            route_points.push(start);
            if before {
                route_points.push(via);
                route_points.extend_from_slice(&corridor);
            } else {
                route_points.extend_from_slice(&corridor);
                route_points.push(via);
            }
            route_points.push(start);
            let points = without_repeats(&route_points);
            if points.len() >= 5 {
                let priority = run.metres / target - (0.12 * direct + 0.38 * built_up_metres(&points)) / target;
                options.push(TerrainOption { points, anchor: corridor[2], via, priority });
            }
        }
    }
    Ok(options)
}

/// connectorWaypoints(tracks, scouts, query)
pub fn connector_waypoints(tracks: &[Track], scouts: &[Track], query: &Query) -> Result<Option<Vec<Pt>>, Fail> {
    let target = query.metres;
    let minimum = min_terrain_share(query.surface);
    if tracks.is_empty() {
        return Ok(None);
    }
    let mut mapped: Vec<Pt> = Vec::with_capacity(scouts.len() * 48);
    for scout in scouts {
        let sampler = Sampler::new(&scout.route.coords);
        for i in 0..48 {
            mapped.push(sampler.point_at(scout.route.metres * (i + 1) as f64 / 49.0, false)?);
        }
    }
    let mut best: Option<(Vec<Pt>, f64)> = None;
    for track in tracks {
        let route = &track.route;
        let roads = track.roads.as_ref();
        let total = route.metres;
        let change = target - total;
        let scale = 111320.0 * js::cos(query.start[1] * PI / 180.0);
        let sampler = Sampler::new(&route.coords);
        let sample = |m: f64| sampler.point_at(m, false);
        let factor = match roads {
            Some(r) if js::truthy(r.total) => total / r.total,
            _ => 1.0,
        };
        let terrain = roads.map_or(f64::NAN, |r| if query.surface == Surface::Mtb { r.trail } else { r.gravel });
        let sections: &[crate::choices::Section] = roads.and_then(|r| r.sections.as_deref()).unwrap_or(&[]);
        for width in [0.25, 0.38, 0.5] {
            for start in [0.04, 0.15, 0.26, 0.37, 0.48, 0.59, 0.7] {
                let from = total * start;
                let to = from + total * width;
                if to >= total * 0.98 {
                    continue;
                }
                let wanted = to - from + change;
                let a = sample(from)?;
                let b = sample(to)?;
                let direct = metres_between(&a, &b);
                if direct < target * 0.06 || wanted < direct * 1.12 {
                    continue;
                }
                let mut removed_terrain = 0.0;
                for section in sections {
                    removed_terrain += js::max(0.0, js::min(to, section.end * factor) - js::max(from, section.start * factor));
                }
                let retained = (js::or_zero(terrain) * factor - removed_terrain) / target;
                if retained < minimum * 0.92 {
                    continue;
                }

                let previous = sample((from + to) / 2.0)?;
                let old_chord = metres_between(&a, &previous) + metres_between(&previous, &b);
                let detour = js::min(1.65, js::max(1.12, (to - from) / old_chord));
                let air = js::max(direct, wanted / detour);
                let height = (air * air - direct * direct).sqrt() / 2.0;
                let x = (b[0] - a[0]) * scale;
                let y = (b[1] - a[1]) * 111320.0;
                let midpoint = [(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0];
                let sides: &[f64] = if height > 0.0 { &[-1.0, 1.0] } else { &[0.0] };
                for &side in sides {
                    let projected = [
                        js::to_fixed6(midpoint[0] - side * y / direct * height / scale),
                        js::to_fixed6(midpoint[1] + side * x / direct * height / 111320.0),
                    ];
                    let mut via = projected;
                    let mut mapped_cost = target * 0.05;
                    if height > 0.0 {
                        for point in &mapped {
                            let displacement = metres_between(&projected, point);
                            if displacement > mapped_cost || metres_between(point, &previous) < target * 0.025 {
                                continue;
                            }
                            let distance_error =
                                (metres_between(&a, point) + metres_between(point, &b) - air).abs();
                            if displacement + distance_error < mapped_cost {
                                mapped_cost = displacement + distance_error;
                                via = *point;
                            }
                        }
                    }
                    if height > 0.0 && metres_between(&via, &previous) < target * 0.018 {
                        continue;
                    }
                    let mut points = Vec::with_capacity(9);
                    points.push(query.start);
                    points.push(sample(from / 3.0)?);
                    points.push(sample(from * 0.67)?);
                    points.push(a);
                    if height > 0.0 {
                        points.push(via);
                    }
                    points.push(b);
                    points.push(sample(to + (total - to) / 3.0)?);
                    points.push(sample(to + (total - to) * 0.67)?);
                    points.push(query.start);
                    let unique = without_repeats(&points);
                    if unique.len() < 5 {
                        continue;
                    }
                    let exposure = if js::truthy(minimum) { built_up_metres(&unique) / target } else { 0.0 };
                    let uncertainty = (wanted - direct + mapped_cost) / target;
                    let cost = 1.7 * exposure - 2.5 * retained + 0.9 * uncertainty + change.abs() / target;
                    if best.as_ref().is_none_or(|(_, c)| cost < *c) {
                        best = Some((unique, cost));
                    }
                }
            }
        }
    }
    Ok(best.map(|(points, _)| points))
}

/// indexTrack({ route, roads }, offRoad)
struct IndexedTrack<'a> {
    coords: &'a [Pt],
    keys: Vec<PointKey>,
    sampler: Sampler<'a>,
    /// the first visit to a vertex and, if it is passed again, the latest
    nodes: HashMap<PointKey, (usize, Option<usize>)>,
    total: f64,
    terrain: Vec<f64>,
    urban: Vec<f64>,
}

fn index_track(track: &Track, off_road: bool) -> Result<IndexedTrack<'_>, Fail> {
    let sampler = Sampler::new(&track.route.coords);
    let coords = &track.route.coords[..];
    let keys: Vec<PointKey> = coords.iter().map(PointKey::of).collect();
    let roads = track.roads.as_ref().ok_or(NO_ROADS)?;
    let total = sampler.total();
    let factor = total / roads.total;
    let mut nodes: HashMap<PointKey, (usize, Option<usize>)> = HashMap::with_capacity(keys.len());
    let (mut terrain, mut urban) = (Vec::new(), vec![0.0]);
    let (mut section, mut covered) = (0usize, 0.0);
    for (i, key) in keys.iter().enumerate() {
        nodes.entry(*key).and_modify(|p| p.1 = Some(i)).or_insert((i, None));
        if !off_road {
            continue;
        }
        let sections = roads.sections.as_deref().ok_or(NO_SECTIONS)?;
        let metres = sampler.d(i);
        while let Some(s) = sections.get(section) {
            if !(s.end * factor <= metres) {
                break;
            }
            covered += (s.end - s.start) * factor;
            section += 1;
        }
        let start = sections.get(section).map(|s| s.start);
        terrain.push(covered + start.map_or(0.0, |s| js::max(0.0, metres - s * factor)));
        if i == 0 {
            continue;
        }
        let last = urban.last().copied().unwrap_or(f64::NAN);
        urban.push(last + built_up_edge_metres(&coords[i - 1], &coords[i], metres - sampler.d(i - 1)));
    }
    Ok(IndexedTrack { coords, keys, sampler, nodes, total, terrain, urban })
}

#[derive(Clone, Copy, Debug)]
struct Join {
    from: usize,
    to: usize,
}

fn common_junctions(a: &IndexedTrack, b: &IndexedTrack, spacing: f64) -> Vec<Join> {
    let mut matches = Vec::new();
    let mut last = f64::NEG_INFINITY;
    for (from, key) in a.keys.iter().enumerate() {
        let distance = a.sampler.d(from);
        if from != a.keys.len() - 1 && distance - last < spacing {
            continue;
        }
        let Some(&(first, latest)) = b.nodes.get(key) else { continue };
        for to in std::iter::once(first).chain(latest) {
            let before = from.checked_sub(1).and_then(|k| a.keys.get(k));
            let after = a.keys.get(from + 1);
            if before.is_some()
                && after.is_some()
                && before == to.checked_sub(1).and_then(|k| b.keys.get(k))
                && after == b.keys.get(to + 1)
            {
                continue;
            }
            matches.push(Join { from, to });
            last = distance;
        }
    }
    matches
}

#[inline]
fn range(values: &[f64], from: usize, to: usize) -> f64 {
    values.get(to).copied().unwrap_or(f64::NAN) - values.get(from).copied().unwrap_or(f64::NAN)
}

#[inline]
fn last_of(values: &[f64]) -> f64 {
    values.last().copied().unwrap_or(f64::NAN)
}

/// junctionWaypoints(observations, query)
pub fn junction_waypoints(observations: &[Track], query: &Query) -> Result<Option<Vec<Pt>>, Fail> {
    let target = query.metres;
    let minimum = min_terrain_share(query.surface);
    let accessible: Vec<&Track> = observations.iter().filter(|t| terrain_access(t.roads.as_ref(), query)).collect();
    let mut tracks = Vec::with_capacity(accessible.len());
    for t in accessible {
        tracks.push(index_track(t, minimum > 0.0)?);
    }
    #[derive(Clone, Copy)]
    struct Plan {
        a: usize,
        b: usize,
        left: Join,
        right: Join,
        cost: f64,
    }
    let mut plans: Vec<Plan> = Vec::new();
    for (ai, a) in tracks.iter().enumerate() {
        if (a.total - target).abs() > target * DISTANCE_TOLERANCE {
            continue;
        }
        for (bi, b) in tracks.iter().enumerate() {
            if ai == bi {
                continue;
            }
            let joins = common_junctions(a, b, js::max(100.0, target * 0.012));
            for (i, left) in joins.iter().enumerate() {
                for right in &joins[i + 1..] {
                    if right.from <= left.from || right.to <= left.to {
                        continue;
                    }
                    let removed = range(&a.sampler.distance, left.from, right.from);
                    let added = range(&b.sampler.distance, left.to, right.to);
                    if js::min(removed, added) < target * 0.04
                        || a.total - removed < target * 0.08
                        || b.total - added < target * 0.06
                    {
                        continue;
                    }
                    let length = a.total - removed + added;
                    let error = (length - target).abs() / target;
                    if error > DISTANCE_TOLERANCE - 0.01 {
                        continue;
                    }
                    let (mut terrain, mut urban) = (0.0, 0.0);
                    if js::truthy(minimum) {
                        terrain = last_of(&a.terrain) - range(&a.terrain, left.from, right.from)
                            + range(&b.terrain, left.to, right.to);
                        if terrain < length * minimum {
                            continue;
                        }
                        urban = last_of(&a.urban) - range(&a.urban, left.from, right.from)
                            + range(&b.urban, left.to, right.to);
                    }
                    if (removed - added).abs() < target * 0.015
                        && (!js::truthy(minimum)
                            || (terrain - last_of(&a.terrain)).abs() < target * 0.015
                                && (urban - last_of(&a.urban)).abs() < target * 0.015)
                        && metres_between(
                            &a.sampler.point_at(a.sampler.d(left.from) + removed / 2.0, false)?,
                            &b.sampler.point_at(b.sampler.d(left.to) + added / 2.0, false)?,
                        ) < 150.0
                    {
                        continue;
                    }
                    let cost = 65.0 * error + (60.0 * urban - 30.0 * terrain) / length;
                    if plans.len() >= 36 && plans.last().is_some_and(|p| cost >= p.cost) {
                        continue;
                    }
                    plans.push(Plan { a: ai, b: bi, left: *left, right: *right, cost });
                    sort_pairs(&mut plans, |p| p.cost);
                    if plans.len() > 36 {
                        plans.pop();
                    }
                }
            }
        }
    }
    for plan in &plans {
        let (Some(a), Some(b)) = (tracks.get(plan.a), tracks.get(plan.b)) else { continue };
        let (left, right) = (plan.left, plan.right);
        let slice = |c: &[Pt], from: usize, to: usize| -> Vec<Pt> {
            let to = to.min(c.len());
            if from >= to { Vec::new() } else { c[from..to].to_vec() }
        };
        let mut coords = slice(a.coords, 0, left.from + 1);
        coords.extend(slice(b.coords, left.to + 1, right.to + 1));
        coords.extend(slice(a.coords, right.from + 1, a.coords.len()));
        let quality = route_quality(&coords)?;
        if quality.overlap > 0.38 || quality.longest_backtrack > 10.0 || quality.excursion.is_some() {
            continue;
        }
        let mut points = vec![query.start];
        let last_a = a.keys.len().wrapping_sub(1);
        for (track, from, to, closes_loop) in [(a, 0, left.from, false), (b, left.to, right.to, false), (a, right.from, last_a, true)] {
            let start = track.sampler.d(from);
            let length = track.sampler.d(to) - start;
            let fractions: &[f64] =
                if length > target * 0.13 { &[0.35, 0.72] } else if length > target * 0.06 { &[0.5] } else { &[] };
            for fraction in fractions {
                points.push(track.sampler.point_at(start + length * fraction, false)?);
            }
            if !closes_loop && from != to && to + 1 < track.keys.len() {
                points.push(*track.coords.get(to).ok_or(NO_POINT)?);
            }
        }
        points.push(query.start);
        let unique = without_repeats(&points);
        if unique.len() >= 5 {
            return Ok(Some(unique));
        }
    }
    Ok(None)
}
