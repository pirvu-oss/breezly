import { distanceText, metres, routeMetres } from '@/lib/walk';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-location', () => ({}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('walk distance', () => {
  it('measures ~100 m for 0.0009° of latitude, like the database', () => {
    expect(Math.round(metres({ lat: 44.42, lng: 26.12 }, { lat: 44.4209, lng: 26.12 }))).toBe(100);
  });

  it('sums the legs of a route, and a single point is 0 m', () => {
    const pts = [{ lat: 44.42, lng: 26.12 }, { lat: 44.4209, lng: 26.12 }, { lat: 44.4218, lng: 26.12 }];
    expect(Math.round(routeMetres(pts))).toBe(200);
    expect(routeMetres(pts.slice(0, 1))).toBe(0);
    expect(routeMetres([])).toBe(0);
  });

  it('writes distances the Romanian way', () => {
    expect(distanceText(350.4)).toBe('350 m');
    expect(distanceText(1234)).toBe('1,2 km');
  });
});
