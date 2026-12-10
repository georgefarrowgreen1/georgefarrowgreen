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
