//! JavaScript's numeric semantics, where Rust's differ. Each is checked bit for bit against V8 by
//! .tools/tests/unit/fitroutenetwork-rs.test.mjs (the `selftest_*` exports in lib.rs).

/// `Math.min(a, b)`: NaN if either is NaN, and -0 is less than +0. (Rust's `f64::min` ignores NaN.)
#[inline]
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b {
        a
    } else if b < a {
        b
    } else if a.is_sign_negative() {
        a
    } else {
        b
    }
}

/// `Math.max(a, b)`: NaN if either is NaN, and +0 is greater than -0.
#[inline]
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b {
        a
    } else if b > a || a.is_sign_negative() {
        b
    } else {
        a
    }
}

/// `Math.sign(v) || 1`: -1 for negative, otherwise 1 (0, -0 and NaN are falsy).
#[inline]
pub fn sign_or_one(v: f64) -> f64 {
    if v < 0.0 {
        -1.0
    } else {
        1.0
    }
}

/// A number's truthiness: `if (v)`.
#[inline]
pub fn truthy(v: f64) -> bool {
    v != 0.0 && !v.is_nan()
}

/// `v || 0` for a number.
#[inline]
pub fn or_zero(v: f64) -> f64 {
    if truthy(v) {
        v
    } else {
        0.0
    }
}

/// `Number.isInteger(v)` for a number.
#[inline]
pub fn is_integer(v: f64) -> bool {
    v.is_finite() && v.floor() == v
}

/// `Math.hypot(a, b)` as V8 computes it (src/builtins/math.tq): scaled by the larger magnitude, with Kahan
/// summation. Not libm's hypot, which rounds differently.
pub fn hypot(a: f64, b: f64) -> f64 {
    let (x, y) = (a.abs(), b.abs());
    let nan = a.is_nan() || b.is_nan();
    let mut largest = 0.0f64;
    if !a.is_nan() && x > largest {
        largest = x;
    }
    if !b.is_nan() && y > largest {
        largest = y;
    }
    if largest == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if largest == 0.0 {
        return 0.0;
    }
    let mut sum = 0.0f64;
    let mut compensation = 0.0f64;
    for v in [x, y] {
        let n = v / largest;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * largest
}

/// `Number(x.toFixed(6))`. toFixed works on the exact decimal value of the double and, of two equally near
/// results, picks the larger magnitude (half away from zero); a negative number keeps its sign even when it
/// rounds to zero ("-0.000000" is -0), while -0 itself gives "0.000000". The string is then read back to the
/// nearest double, which for n/10^6 with n < 2^53 is exactly the correctly rounded division.
pub fn to_fixed6(x: f64) -> f64 {
    if x.is_nan() {
        return f64::NAN;
    }
    let a = x.abs();
    // From 2^33 a double's spacing is wider than 10^-6, so the nearest double to the rounded decimal is x itself
    // (and from 1e21 toFixed gives the number's own string).
    if a >= 8_589_934_592.0 {
        return x;
    }
    let bits = a.to_bits();
    let exponent = ((bits >> 52) & 0x7ff) as i32;
    let fraction = bits & ((1u64 << 52) - 1);
    let (mantissa, e) = if exponent == 0 { (fraction, -1074) } else { (fraction | (1u64 << 52), exponent - 1075) };
    // a = mantissa · 2^e exactly, so a · 10^6 = mantissa · 10^6 · 2^e.
    let product = (mantissa as u128) * 1_000_000u128;
    let n: u128 = if e >= 0 {
        // (a < 2^33 and mantissa >= 2^52 when e >= 0, so e is at most 0 here; kept general)
        product.checked_shl(e as u32).unwrap_or(0)
    } else {
        let shift = (-e) as u32;
        if shift >= 127 {
            0 // product < 2^73, so far below one half
        } else {
            let quotient = product >> shift;
            let remainder = product - (quotient << shift);
            let half = 1u128 << (shift - 1);
            if remainder >= half {
                quotient + 1
            } else {
                quotient
            }
        }
    };
    let v = (n as u64) as f64 / 1e6;
    if x < 0.0 {
        -v
    } else {
        v
    }
}

/// `Array.prototype.sort(compare)` as V8 does it: stable; for fewer than 64 elements the exact steps of V8's
/// TimSort (the initial run, then binary insertion), so even a comparator that returns NaN gives V8's order.
/// Longer arrays use a stable merge sort, the same as V8 for any consistent comparator. Never panics.
pub fn sort_by<T: Clone>(v: &mut Vec<T>, compare: impl Fn(&T, &T) -> f64) {
    // (SortCompare: a comparator's NaN counts as +0)
    let compare = |a: &T, b: &T| {
        let order = compare(a, b);
        if order.is_nan() { 0.0 } else { order }
    };
    let n = v.len();
    if n < 2 {
        return;
    }
    if n < 64 {
        let run = count_and_make_run(v, &compare);
        binary_insertion_sort(v, run, &compare);
    } else {
        merge_sort(v, &compare);
    }
}

fn count_and_make_run<T>(v: &mut [T], compare: &impl Fn(&T, &T) -> f64) -> usize {
    let n = v.len();
    if n < 2 {
        return n;
    }
    let mut run = 2;
    let descending = compare(&v[1], &v[0]) < 0.0;
    let mut previous = 1;
    for idx in 2..n {
        let order = compare(&v[idx], &v[previous]);
        if descending {
            if order >= 0.0 {
                break;
            }
        } else if order < 0.0 {
            break;
        }
        previous = idx;
        run += 1;
    }
    if descending {
        v[..run].reverse();
    }
    run
}

fn binary_insertion_sort<T: Clone>(v: &mut [T], sorted: usize, compare: &impl Fn(&T, &T) -> f64) {
    let start = if sorted == 0 { 1 } else { sorted };
    for s in start..v.len() {
        let pivot = v[s].clone();
        let (mut left, mut right) = (0, s);
        while left < right {
            let mid = left + ((right - left) >> 1);
            if compare(&pivot, &v[mid]) < 0.0 {
                right = mid;
            } else {
                left = mid + 1;
            }
        }
        v[left..=s].rotate_right(1);
    }
}

fn merge_sort<T: Clone>(v: &mut Vec<T>, compare: &impl Fn(&T, &T) -> f64) {
    let n = v.len();
    let mut src = v.clone();
    let mut dst = v.clone();
    let mut width = 1;
    while width < n {
        let mut lo = 0;
        while lo < n {
            let mid = (lo + width).min(n);
            let hi = (lo + 2 * width).min(n);
            let (mut i, mut j, mut k) = (lo, mid, lo);
            while i < mid && j < hi {
                // (take from the right only when it is strictly smaller: stable)
                if compare(&src[j], &src[i]) < 0.0 {
                    dst[k] = src[j].clone();
                    j += 1;
                } else {
                    dst[k] = src[i].clone();
                    i += 1;
                }
                k += 1;
            }
            while i < mid {
                dst[k] = src[i].clone();
                i += 1;
                k += 1;
            }
            while j < hi {
                dst[k] = src[j].clone();
                j += 1;
                k += 1;
            }
            lo = hi;
        }
        std::mem::swap(&mut src, &mut dst);
        width *= 2;
    }
    *v = src;
}

/// The host's Math functions. V8's differ between builds: Node's sin/cos are fdlibm's, workerd's are not, and
/// their atan2 differ too, so only the host's own give the same bits as the JavaScript running beside it.
#[cfg(all(target_arch = "wasm32", not(feature = "fdlibm")))]
mod host {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = sin)]
        pub fn sin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = cos)]
        pub fn cos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
    }
}
#[cfg(all(target_arch = "wasm32", not(feature = "fdlibm")))]
pub use host::{atan2, cos, sin};

#[cfg(any(not(target_arch = "wasm32"), feature = "fdlibm"))]
pub use crate::fdlibm::{cos, sin};
#[cfg(any(not(target_arch = "wasm32"), feature = "fdlibm"))]
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    y.atan2(x)
}
