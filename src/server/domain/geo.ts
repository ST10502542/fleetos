import { N3_CORRIDOR } from "@/server/seed/routes";

export type LngLat = [number, number];
type Stop = { lng: number; lat: number; corridorIdx: number | null };

const R_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function routeLengthKm(route: LngLat[]): number {
  let km = 0;
  for (let i = 1; i < route.length; i++) km += haversineKm(route[i - 1], route[i]);
  return km;
}

/** Position `km` along the route, clamped to [0, length]. Handles 1-point and zero-length segments. */
export function pointAlong(route: LngLat[], km: number): LngLat {
  if (route.length === 1 || km <= 0) return route[0];
  let left = km;
  for (let i = 1; i < route.length; i++) {
    const seg = haversineKm(route[i - 1], route[i]);
    if (seg > 0 && left <= seg) {
      const f = left / seg;
      return [route[i - 1][0] + (route[i][0] - route[i - 1][0]) * f, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * f];
    }
    left -= seg;
  }
  return route[route.length - 1];
}

/** Legs between corridor stops follow the N3 points in travel direction; any other pair is a straight line. */
export function buildRoute(stops: Stop[]): { route: LngLat[]; legKm: number[] } {
  const route: LngLat[] = [];
  const legKm: number[] = [];
  stops.forEach((s, i) => {
    const p: LngLat = [s.lng, s.lat];
    if (i === 0) return void route.push(p);
    const a = stops[i - 1];
    const leg: LngLat[] = [];
    if (a.corridorIdx !== null && s.corridorIdx !== null && a.corridorIdx !== s.corridorIdx) {
      const up = a.corridorIdx < s.corridorIdx;
      const mid = up ? N3_CORRIDOR.slice(a.corridorIdx + 1, s.corridorIdx) : N3_CORRIDOR.slice(s.corridorIdx + 1, a.corridorIdx).reverse();
      leg.push(...mid);
    }
    leg.push(p);
    legKm.push(routeLengthKm([route[route.length - 1], ...leg]));
    route.push(...leg);
  });
  return { route, legKm };
}
