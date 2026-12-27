export interface CityCoordinate {
  id?: string;
  name: string;
  uf: string;
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number
): number {
  const dLat = toRadians(latB - latA);
  const dLng = toRadians(lngB - lngA);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(latA)) * Math.cos(toRadians(latB)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function findNearestCity(
  cities: readonly CityCoordinate[],
  lat: number,
  lng: number
): { city: CityCoordinate; distanceKm: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  let best: { city: CityCoordinate; distanceKm: number } | null = null;
  for (const city of cities) {
    if (!Number.isFinite(city.lat) || !Number.isFinite(city.lng)) {
      continue;
    }
    const distanceKm = haversineKm(lat, lng, city.lat, city.lng);
    if (!best || distanceKm < best.distanceKm) {
      best = { city, distanceKm };
    }
  }

  return best;
}
