// Builds the data the JavaScript reads at run time into the crate, from the same files, so the two can't drift:
// the UK boundary (workers/routing/src/coverage.js UK_POLYGON) and the settlement grid
// (workers/routing/src/settlement-grid.json). Every number is written as its exact bits.
use std::{env, fs, path::PathBuf};

fn main() {
    let root = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("../..");
    let coverage = root.join("workers/routing/src/coverage.js");
    let grid = root.join("workers/routing/src/settlement-grid.json");
    println!("cargo:rerun-if-changed={}", coverage.display());
    println!("cargo:rerun-if-changed={}", grid.display());
    let mut out = String::new();

    // UK_POLYGON=[[x,y],...]; parsed with Rust's correctly rounded float parser, as JS parses its literals.
    let js = fs::read_to_string(&coverage).expect("coverage.js");
    let start = js.find("UK_POLYGON=").expect("UK_POLYGON") + "UK_POLYGON=".len();
    let end = start + js[start..].find("];").expect("end of UK_POLYGON") + 1;
    let polygon: Vec<[f64; 2]> = serde_json::from_str(&js[start..end]).expect("UK_POLYGON is JSON");
    // (each literal checked against its own text: the JSON parser must agree with a correctly rounded parse)
    for token in js[start..end].split(['[', ']', ',']).filter(|t| !t.is_empty()) {
        let exact: f64 = token.parse().expect("number");
        assert!(polygon.iter().any(|p| p[0].to_bits() == exact.to_bits() || p[1].to_bits() == exact.to_bits()));
    }
    out += &format!("pub static UK_POLYGON: [[f64; 2]; {}] = [\n", polygon.len());
    for [x, y] in &polygon {
        out += &format!("  [f64::from_bits({:#x}), f64::from_bits({:#x})],\n", x.to_bits(), y.to_bits());
    }
    out += "];\n";

    let text = fs::read_to_string(&grid).expect("settlement-grid.json");
    let value: serde_json::Value = serde_json::from_str(&text).expect("grid JSON");
    let num = |v: &serde_json::Value| v.as_f64().expect("number");
    let bounds: Vec<f64> = value["bounds"].as_array().expect("bounds").iter().map(num).collect();
    let resolution: Vec<f64> = value["resolution"].as_array().expect("resolution").iter().map(num).collect();
    assert_eq!(bounds.len(), 4);
    assert_eq!(resolution.len(), 2);
    for (name, v) in [("WEST", bounds[0]), ("SOUTH", bounds[1]), ("EAST", bounds[2]), ("NORTH", bounds[3]),
        ("LONGITUDE_STEP", resolution[0]), ("LATITUDE_STEP", resolution[1])] {
        out += &format!("pub const {name}: f64 = f64::from_bits({:#x});\n", v.to_bits());
    }
    // rows: {"266": [from, to, density, ...]}; JS looks a row up by the string of an integer, so only keys that are
    // the canonical decimal form of a non-negative integer can ever be found.
    let rows = value["rows"].as_object().expect("rows");
    let mut dense: Vec<Option<Vec<f64>>> = Vec::new();
    for (key, row) in rows {
        let index: usize = match key.parse::<usize>() {
            Ok(i) if i.to_string() == *key => i,
            _ => continue,
        };
        let cells: Vec<f64> = row.as_array().expect("row").iter().map(num).collect();
        // (JS reads triples: a row that weren't would read past its end)
        assert_eq!(cells.len() % 3, 0, "row {key} is not whole triples");
        if dense.len() <= index {
            dense.resize(index + 1, None);
        }
        dense[index] = Some(cells);
    }
    let mut cells = String::new();
    let mut offsets = String::new();
    let mut at = 0usize;
    for row in &dense {
        match row {
            Some(r) => {
                for c in r {
                    // (column numbers and densities: small whole numbers, kept as u16 and compared as f64 exactly)
                    assert!(c.fract() == 0.0 && *c >= 0.0 && *c <= 65535.0, "grid value {c}");
                    cells += &format!("{},", *c as u16);
                }
                offsets += &format!("({at},{}),", r.len());
                at += r.len();
            }
            // (a missing row and an empty one both give 0)
            None => offsets += "(0,0),",
        }
    }
    out += &format!("pub static GRID_CELLS: [u16; {at}] = [{cells}];\n");
    out += &format!("pub static GRID_ROWS: [(usize, usize); {}] = [{offsets}];\n", dense.len());

    fs::write(PathBuf::from(env::var("OUT_DIR").unwrap()).join("data.rs"), out).expect("write data.rs");
}
