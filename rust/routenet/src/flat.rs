//! The flat boundary: inputs as one Float64Array, outputs as one, laid out by functions/_fitroutenetwork.rs.js.
//! Every read is bounds-checked and every count checked against what is left, so no input can index out of
//! range or make a huge allocation.
//!
//!   route  = n, metres, (lon, lat) × n
//!   roads  = 0 (null or missing) | 1, total, trail, gravel, blocked, mtbOnly, unpaved, difficultGravel,
//!            difficultMtb, sections (-1 if not an array), (start, end) × sections, runs, (start, end, metres) × runs
//!   track  = route, roads
//!   tracks = n, track × n          routes = n, route × n
//! A field the object lacks arrives as NaN (see choices::Roads).
use crate::choices::{Roads, Run, Section};
use crate::network::{Fail, Route, Track};

const BAD: Fail = "routenet: malformed input buffer";

pub struct Reader<'a> {
    buf: &'a [f64],
    at: usize,
}

impl<'a> Reader<'a> {
    pub fn new(buf: &'a [f64]) -> Self {
        Reader { buf, at: 0 }
    }
    fn left(&self) -> usize {
        self.buf.len().saturating_sub(self.at)
    }
    pub fn num(&mut self) -> Result<f64, Fail> {
        let v = *self.buf.get(self.at).ok_or(BAD)?;
        self.at += 1;
        Ok(v)
    }
    /// a count of items of `width` numbers each, which must all still be in the buffer
    fn count(&mut self, width: usize) -> Result<usize, Fail> {
        let v = self.num()?;
        if !(v >= 0.0 && v.floor() == v && v <= self.left() as f64) {
            return Err(BAD);
        }
        let n = v as usize;
        if n.checked_mul(width).is_none_or(|need| need > self.left()) {
            return Err(BAD);
        }
        Ok(n)
    }
    pub fn route(&mut self) -> Result<Route, Fail> {
        let n = self.count(2)?;
        let metres = self.num()?;
        let mut coords = Vec::with_capacity(n);
        for _ in 0..n {
            coords.push([self.num()?, self.num()?]);
        }
        Ok(Route { coords, metres })
    }
    pub fn roads(&mut self) -> Result<Option<Roads>, Fail> {
        if self.num()? == 0.0 {
            return Ok(None);
        }
        let mut r = Roads {
            total: self.num()?,
            trail: self.num()?,
            gravel: self.num()?,
            blocked: self.num()?,
            mtb_only: self.num()?,
            unpaved: self.num()?,
            difficult_gravel: self.num()?,
            difficult_mtb: self.num()?,
            ..Roads::default()
        };
        let sections = self.num()?;
        if sections != -1.0 {
            self.at -= 1;
            let n = self.count(2)?;
            let mut list = Vec::with_capacity(n);
            for _ in 0..n {
                list.push(Section { start: self.num()?, end: self.num()? });
            }
            r.sections = Some(list);
        }
        let n = self.count(3)?;
        r.runs.reserve(n);
        for _ in 0..n {
            r.runs.push(Run { start: self.num()?, end: self.num()?, metres: self.num()? });
        }
        Ok(Some(r))
    }
    pub fn track(&mut self) -> Result<Track, Fail> {
        Ok(Track { route: self.route()?, roads: self.roads()? })
    }
    pub fn tracks(&mut self) -> Result<Vec<Track>, Fail> {
        let n = self.count(3)?; // (a track is at least 3 numbers)
        let mut list = Vec::with_capacity(n);
        for _ in 0..n {
            list.push(self.track()?);
        }
        Ok(list)
    }
    pub fn routes(&mut self) -> Result<Vec<Track>, Fail> {
        let n = self.count(2)?;
        let mut list = Vec::with_capacity(n);
        for _ in 0..n {
            list.push(Track { route: self.route()?, roads: None });
        }
        Ok(list)
    }
    pub fn done(&self) -> Result<(), Fail> {
        if self.at == self.buf.len() { Ok(()) } else { Err(BAD) }
    }
}

/// points → [n, (x, y) × n]; none → [-1]
pub fn points(out: &mut Vec<f64>, points: Option<&[[f64; 2]]>) {
    match points {
        None => out.push(-1.0),
        Some(list) => {
            out.reserve(1 + 2 * list.len());
            out.push(list.len() as f64);
            for p in list {
                out.push(p[0]);
                out.push(p[1]);
            }
        }
    }
}
