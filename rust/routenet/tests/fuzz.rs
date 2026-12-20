//! No input makes the crate panic: random buffers through the flat decoder, and random (often absurd) decoded
//! inputs through all six functions, in a debug build (overflow checks on). `cargo test --release` for more cases:
//! ROUTENET_FUZZ=200000 cargo test --release --test fuzz
use routenet::choices::{Roads, Run, Section};
use routenet::network::{self, Corridor, Route, Track};
use routenet::{flat, query};

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n.max(1)
    }
    fn f(&mut self) -> f64 {
        match self.below(12) {
            0 => f64::NAN,
            1 => f64::INFINITY,
            2 => f64::NEG_INFINITY,
            3 => 0.0,
            4 => -0.0,
            5 => f64::from_bits(self.next()),
            6 => self.below(4) as f64,
            7 => 1e300,
            _ => (self.below(2_000_000) as f64 / 1000.0) - 1000.0,
        }
    }
    fn coord(&mut self) -> f64 {
        if self.below(20) == 0 { self.f() } else { -8.0 + self.below(1_000_000) as f64 * 1e-5 }
    }
}

fn route(r: &mut Rng) -> Route {
    let n = r.below(60) as usize;
    let (x0, y0) = (r.coord(), 50.0 + r.coord().abs() % 8.0);
    let coords = (0..n).map(|i| {
        if r.below(10) == 0 { [r.coord(), r.coord()] } else { [x0 + i as f64 * 1e-3, y0 + (i % 7) as f64 * 1e-3] }
    }).collect();
    Route { coords, metres: if r.below(4) == 0 { r.f() } else { r.below(120_000) as f64 } }
}

fn roads(r: &mut Rng) -> Option<Roads> {
    if r.below(5) == 0 {
        return None;
    }
    let sections = (r.below(6) != 0).then(|| (0..r.below(8)).map(|_| Section { start: r.f().abs(), end: r.f().abs() }).collect());
    Some(Roads {
        total: r.f(), trail: r.f(), gravel: r.f(), blocked: r.f(), mtb_only: r.f(), unpaved: r.f(),
        difficult_gravel: if r.below(2) == 0 { 0.0 } else { r.f() }, difficult_mtb: if r.below(2) == 0 { 0.0 } else { r.f() },
        sections,
        runs: (0..r.below(8)).map(|_| Run { start: r.f(), end: r.f(), metres: r.f() }).collect(),
    })
}

fn tracks(r: &mut Rng) -> Vec<Track> {
    (0..r.below(5)).map(|_| Track { route: route(r), roads: roads(r) }).collect()
}

#[test]
fn no_input_panics() {
    let cases: u64 = std::env::var("ROUTENET_FUZZ").ok().and_then(|v| v.parse().ok()).unwrap_or(20_000);
    let mut r = Rng(0x9e37_79b9_7f4a_7c15);
    for _ in 0..cases {
        let q = query(r.coord(), 50.0 + r.coord().abs() % 8.0, if r.below(5) == 0 { r.f() } else { 5000.0 + r.below(115_000) as f64 },
            r.below(5) as u8, r.below(2) == 0);
        // decoded inputs
        let corridors: Vec<Corridor> = (0..r.below(20)).map(|_| Corridor {
            points: (r.below(3) != 0).then(|| [[r.coord(), 52.0 + r.coord() * 1e-3], [r.coord(), r.coord()], [r.coord(), 52.0]]),
            metres: (r.below(4) != 0).then(|| r.f()),
            directions: (r.below(4) != 0).then(|| r.below(5) as f64),
        }).collect();
        let _ = network::indexed_waypoints(&corridors, &q, r.f());
        let _ = network::network_waypoints(&tracks(&mut r), &q);
        let _ = network::excursion_waypoints(&route(&mut r), r.f(), r.f(), &q);
        let t = Track { route: route(&mut r), roads: roads(&mut r) };
        let _ = network::terrain_waypoints(&t.route, t.roads.as_ref(), &q);
        let _ = network::connector_waypoints(&tracks(&mut r), &tracks(&mut r), &q);
        let _ = network::junction_waypoints(&tracks(&mut r), &q);
        // raw buffers
        let buf: Vec<f64> = (0..r.below(64)).map(|_| if r.below(2) == 0 { r.below(6) as f64 } else { r.f() }).collect();
        let _ = flat::Reader::new(&buf).tracks();
        let _ = flat::Reader::new(&buf).routes();
        let _ = flat::Reader::new(&buf).track();
    }
}

#[test]
fn junctions_on_a_shared_grid() {
    // a loop and a variant of it that shares its corners: something to find, and nothing to panic on
    let q = query(0.847, 52.682, 20700.0, 1, false);
    let line = |pts: &[[f64; 2]]| -> Vec<[f64; 2]> {
        let mut out = vec![pts[0]];
        for w in pts.windows(2) {
            for k in 1..=40 {
                let t = k as f64 / 40.0;
                out.push([w[0][0] + (w[1][0] - w[0][0]) * t, w[0][1] + (w[1][1] - w[0][1]) * t]);
            }
        }
        out
    };
    let s = [0.847, 52.682];
    let a = line(&[s, [0.905, 52.682], [0.905, 52.731], [0.847, 52.731], s]);
    let b = line(&[s, [0.905, 52.682], [0.92, 52.70], [0.905, 52.731], [0.847, 52.731], s]);
    let roads = |m: f64| Some(Roads { total: m, trail: 0.0, gravel: m, blocked: 0.0, mtb_only: 0.0, unpaved: m,
        difficult_gravel: 0.0, difficult_mtb: 0.0, sections: Some(vec![Section { start: 0.0, end: m }]), runs: vec![] });
    let observations = [a, b].map(|coords| Track { route: Route { coords, metres: 20000.0 }, roads: roads(20000.0) });
    assert!(network::junction_waypoints(&observations, &q).is_ok());
}
