export interface MapPoint {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export const NASHIK_LANDMARKS: MapPoint[] = [
  { name: 'College Road', address: 'College Road, Nashik, Maharashtra', lat: 20.0063, lng: 73.7629 },
  { name: 'Panchavati', address: 'Panchavati, Nashik, Maharashtra', lat: 20.0110, lng: 73.7915 },
  { name: 'Gangapur Road', address: 'Gangapur Road, Nashik, Maharashtra', lat: 20.0125, lng: 73.7550 },
  { name: 'CBS Circle', address: 'CBS Circle, Nashik, Maharashtra', lat: 19.9965, lng: 73.7850 },
  { name: 'Canada Corner', address: 'Canada Corner, Nashik, Maharashtra', lat: 20.0020, lng: 73.7735 },
  { name: 'Indira Nagar', address: 'Indira Nagar, Nashik, Maharashtra', lat: 19.9650, lng: 73.7780 },
  { name: 'CIDCO', address: 'CIDCO, Nashik, Maharashtra', lat: 19.9750, lng: 73.7580 },
  { name: 'Nashik Road', address: 'Nashik Road, Nashik, Maharashtra', lat: 19.9535, lng: 73.8340 },
  { name: 'Satpur MIDC', address: 'Satpur MIDC, Nashik, Maharashtra', lat: 20.0050, lng: 73.7250 },
  { name: 'Dwarka Circle', address: 'Dwarka Circle, Nashik, Maharashtra', lat: 19.9910, lng: 73.7980 },
];

export const DEFAULT_SOURCE: MapPoint = NASHIK_LANDMARKS[0];
export const DEFAULT_DEST: MapPoint = NASHIK_LANDMARKS[1];

export function isValidCoordinate(lat?: number | null, lng?: number | null): boolean {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

export function getOsmTileUrl(): string {
  return (
    (import.meta as any).env?.VITE_OSM_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
  );
}

/**
 * Finds nearest known Nashik landmark as an instant zero-network label fallback,
 * then optionally enriches via OSM Nominatim reverse-geocoding when online.
 */
export function nearestNashikLabel(lat: number, lng: number): string {
  let best = NASHIK_LANDMARKS[0];
  let bestDist = Infinity;
  for (const lm of NASHIK_LANDMARKS) {
    const d = (lm.lat - lat) ** 2 + (lm.lng - lng) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  if (bestDist < 0.0004) {
    return best.address;
  }
  return `Near ${best.name}, Nashik (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

export async function reverseGeocodeOsm(lat: number, lng: number): Promise<string> {
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (resp.ok) {
      const data = await resp.json();
      if (data?.display_name) {
        return String(data.display_name).split(',').slice(0, 4).join(', ').trim();
      }
    }
  } catch {
    // Graceful fallback when offline or rate-limited
  }
  return nearestNashikLabel(lat, lng);
}
