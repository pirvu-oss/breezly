import * as Location from 'expo-location';

export type Coords = { lat: number; lng: number };

/** Current position, or null without permission or a fix within 10 s. Never blocks an SOS. */
export async function currentCoords(): Promise<Coords | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((r) => setTimeout(() => r(null), 10_000)),
    ]);
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  } catch {
    return null;
  }
}

/** "Str. X 12, Sector 3" from a position, or null. Only on a button press: geocoding is rate-limited. */
export async function addressFromCoords(c: Coords): Promise<string | null> {
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: c.lat, longitude: c.lng });
    if (!a?.street) return null;
    return [[a.street, a.streetNumber].filter(Boolean).join(' '), a.district ?? a.subregion].filter(Boolean).join(', ');
  } catch {
    return null;
  }
}

export const mapsLink = (c: Coords) => `https://maps.google.com/?q=${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;
