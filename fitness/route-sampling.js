// A point at a fraction of travelled distance, including courses that cross the date line.
export function routePoint(track, fraction) {
  const { coords, distances, metres } = track;
  if (fraction === 0) return coords[0];
  if (fraction === 1) return coords.at(-1);
  const target = metres * fraction;
  const index = distances.findIndex(distance => distance >= target);
  const [fromLon, fromLat] = coords[index - 1], [toLon, toLat] = coords[index];
  const step = (target - distances[index - 1]) / (distances[index] - distances[index - 1]);
  const deltaLon = (toLon - fromLon + 540) % 360 - 180;
  return [(fromLon + deltaLon * step + 540) % 360 - 180, fromLat + (toLat - fromLat) * step];
}

// Split the least representative stretch first. Send only coarse forecast cells.
export function forecastLocations(track) {
  const fractions = [0, 0.5, 1];
  const point = (f) => routePoint(track, f);
  const distance = (p, q) => {
    const x = (((p[0] - q[0] + 540) % 360) - 180) * Math.cos(((p[1] + q[1]) * Math.PI) / 360);
    return 111195 * Math.hypot(x, p[1] - q[1]);
  };
  while (fractions.length < 9) {
    let best = 1,
      insert = 0,
      at = 0;
    for (let i = 1; i < fractions.length; i++) {
      const lo = fractions[i - 1],
        hi = fractions[i],
        a = point(lo),
        b = point(hi);
      for (const part of [0.25, 0.5, 0.75]) {
        const f = lo + part * (hi - lo);
        const chord = [a[0] + (((b[0] - a[0] + 540) % 360) - 180) * part, a[1] + (b[1] - a[1]) * part];
        const score = Math.max(distance(point(f), chord) / 1200, part === 0.5 ? ((hi - lo) * track.metres) / 12000 : 0);
        if (score > best) {
          best = score;
          insert = i;
          at = f;
        }
      }
    }
    if (!insert) break;
    fractions.splice(insert, 0, at);
  }
  const points = fractions.map((f) =>
    point(f)
      .slice(0, 2)
      .map((n) => Number(n.toFixed(2))),
  );
  return fractions.length === 3 ? { points } : { points, fractions };
}
