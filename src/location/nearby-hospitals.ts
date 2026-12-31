export interface NearbyHospital {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  distanceMeters: number;
  hospitalType?: string;
  phone?: string;
  emergency?: string;
}

export type HospitalLookupErrorKind = 'network' | 'timeout' | 'http' | 'parse';

export class HospitalLookupError extends Error {
  readonly kind: HospitalLookupErrorKind;
  readonly statusCode?: number;

  constructor(
    kind: HospitalLookupErrorKind,
    userMessage: string,
    statusCode?: number
  ) {
    super(userMessage);
    this.name = 'HospitalLookupError';
    this.kind = kind;
    this.statusCode = statusCode;
  }
}

const EARTH_RADIUS_METERS = 6371000;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
] as const;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters using the Haversine formula.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function formatHospitalDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return 'Distance unavailable';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function buildGoogleMapsDirectionsUrl(
  latitude: number,
  longitude: number
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/**
 * Projects WGS84 (lat, lon) to fractional Web Mercator slippy-map tile coordinates.
 */
export function latLonToTileXY(
  lat: number,
  lon: number,
  zoom: number
): { x: number; y: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = toRadians(clampedLat);
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function formatOsmAddress(tags?: Record<string, string>): string {
  if (!tags) return '';
  if (tags['addr:full']?.trim()) return tags['addr:full'].trim();
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:district'],
    tags['addr:postcode'],
  ]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  return parts.join(', ');
}

function deriveHospitalType(tags?: Record<string, string>): string | undefined {
  if (!tags) return undefined;
  if (tags.emergency === 'yes') return 'Emergency Hospital';
  const speciality = tags['healthcare:speciality']?.trim();
  if (speciality) {
    const first = speciality.split(';')[0]?.replace(/_/g, ' ').trim();
    if (first) {
      return `${first.charAt(0).toUpperCase()}${first.slice(1)} Hospital`;
    }
  }
  if (tags.amenity === 'hospital' || tags.healthcare === 'hospital') {
    return 'Hospital';
  }
  if (tags.amenity === 'clinic' || tags.healthcare === 'clinic') {
    return 'Medical Clinic';
  }
  return undefined;
}

export function parseOverpassHospitalsResponse(
  data: unknown,
  userLat: number,
  userLon: number
): NearbyHospital[] {
  if (!data || typeof data !== 'object') {
    throw new HospitalLookupError(
      'parse',
      'Hospital lookup service is temporarily unavailable. Please try again.'
    );
  }
  const elements = (data as { elements?: unknown }).elements;
  if (!Array.isArray(elements)) {
    throw new HospitalLookupError(
      'parse',
      'Hospital lookup service is temporarily unavailable. Please try again.'
    );
  }

  const seen = new Set<string>();
  const results: NearbyHospital[] = [];

  for (const rawEl of elements) {
    if (!rawEl || typeof rawEl !== 'object') continue;
    const el = rawEl as OverpassElement;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const name =
      el.tags?.name?.trim() ||
      el.tags?.['name:en']?.trim() ||
      'Hospital';
    const dedupeKey = `${name.toLowerCase()}_${lat.toFixed(4)}_${lon.toFixed(4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const distanceMeters = calculateDistanceMeters(userLat, userLon, lat, lon);
    results.push({
      id: `${el.type}-${el.id}`,
      name,
      latitude: lat,
      longitude: lon,
      address: formatOsmAddress(el.tags),
      distanceMeters,
      hospitalType: deriveHospitalType(el.tags),
      phone: el.tags?.phone?.trim() || el.tags?.['contact:phone']?.trim(),
      emergency: el.tags?.emergency?.trim(),
    });
  }

  results.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return results.slice(0, 30);
}

export function getFriendlyHospitalErrorMessage(err: unknown): string {
  if (err instanceof HospitalLookupError) {
    return err.message;
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return 'Unable to load nearby hospitals. Please check your connection.';
  }
  return 'Unable to load nearby hospitals. Please check your connection.';
}

async function fetchFromOverpassEndpoint(
  endpoint: string,
  query: string,
  userLat: number,
  userLon: number
): Promise<NearbyHospital[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 14000);

  try {
    const commonHeaders = {
      Accept: 'application/json',
      'User-Agent': 'MamoriRxAI/1.3.15 (Android; Emergency Locator)',
    };

    let res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        ...commonHeaders,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    // Some Overpass proxies/mirrors reject POST with 405/406; retry via GET query param
    if (res.status === 405 || res.status === 406) {
      res = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        method: 'GET',
        headers: commonHeaders,
        signal: controller.signal,
      });
    }

    if (!res.ok) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        const snippet = await res.text().catch(() => '');
        console.warn(
          `[NearbyHospitals] ${endpoint} HTTP ${res.status}: ${snippet.slice(0, 160)}`
        );
      }
      throw new HospitalLookupError(
        'http',
        'Hospital lookup service is temporarily unavailable. Please try again.',
        res.status
      );
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new HospitalLookupError(
        'parse',
        'Hospital lookup service is temporarily unavailable. Please try again.'
      );
    }

    return parseOverpassHospitalsResponse(json, userLat, userLon);
  } catch (err) {
    if (err instanceof HospitalLookupError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new HospitalLookupError(
        'timeout',
        'Unable to load nearby hospitals. Please check your connection.'
      );
    }
    throw new HospitalLookupError(
      'network',
      'Unable to load nearby hospitals. Please check your connection.'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchNearbyHospitals(
  latitude: number,
  longitude: number,
  radiusMeters: number = 5000
): Promise<NearbyHospital[]> {
  const clampedRadius = Math.max(1000, Math.min(25000, Math.round(radiusMeters)));
  const query = `[out:json][timeout:12];(nwr["amenity"="hospital"](around:${clampedRadius},${latitude},${longitude});nwr["healthcare"="hospital"](around:${clampedRadius},${latitude},${longitude}););out center 40;`;

  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await fetchFromOverpassEndpoint(
          endpoint,
          query,
          latitude,
          longitude
        );
      } catch (err) {
        lastError = err;
        const retryable =
          err instanceof HospitalLookupError &&
          (err.kind === 'timeout' ||
            (err.kind === 'http' &&
              err.statusCode !== undefined &&
              (err.statusCode >= 500 || err.statusCode === 429)));
        if (!retryable) break;
      }
    }
  }

  throw lastError instanceof HospitalLookupError
    ? lastError
    : new HospitalLookupError(
        'network',
        'Unable to load nearby hospitals. Please check your connection.'
      );
}
