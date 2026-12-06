import { Lang } from '../types/rpboy';

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatWorkingHours(minutes?: number): string {
  if (minutes === undefined || minutes === null) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

interface GeocodeCache {
  lat: number;
  lng: number;
  lang: Lang;
  address: string;
  fetchedAtMs: number;
}

let lastGeocodeCache: GeocodeCache | null = null;

export async function reverseGeocodeAddress(
  lat: number,
  lng: number,
  lang: Lang
): Promise<string> {
  if (
    lastGeocodeCache &&
    lastGeocodeCache.lang === lang &&
    Date.now() - lastGeocodeCache.fetchedAtMs < 120_000 &&
    haversineDistanceMeters(lastGeocodeCache.lat, lastGeocodeCache.lng, lat, lng) < 35
  ) {
    return lastGeocodeCache.address;
  }

  try {
    const res = await fetch('/api/reverse-geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat, lng, languageCode: lang }),
    });

    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    }

    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as {
        error?: { status?: string };
      } | null;
      if (payload?.error?.status === 'RESOURCE_EXHAUSTED') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    }

    const data = (await res.json()) as { formattedAddress?: string };
    const addr = data.formattedAddress?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    lastGeocodeCache = { lat, lng, lang, address: addr, fetchedAtMs: Date.now() };
    return addr;
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}
