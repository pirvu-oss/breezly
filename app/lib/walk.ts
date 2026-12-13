import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';

/** Background location task name; registered in lib/walkTask.ts (imported once by the root layout). */
export const WALK_TASK = 'beezly-walk';
const ACTIVE_KEY = 'beezly.walk.task';
// The phone sends a point at most every 10 s or 15 m: a live map for the owner, a light load on the server.
const EVERY_MS = 10_000;
const EVERY_M = 15;
let foreground: Location.LocationSubscription | null = null;

export type Point = { lat: number; lng: number };

/** Great-circle metres between two points (same formula as the database). */
export function metres(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Total length of a route in metres. */
export const routeMetres = (pts: Point[]) => pts.reduce((sum, p, i) => (i ? sum + metres(pts[i - 1]!, p) : 0), 0);

/** "1,2 km" or "350 m". */
export const distanceText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`);

/** Sends GPS fixes for the walk in progress. Called by the background task and the foreground fallback. */
export async function sendPoints(locations: Location.LocationObject[]): Promise<void> {
  const taskId = await AsyncStorage.getItem(ACTIVE_KEY);
  if (!taskId) return;
  // Fixes worse than 60 m would draw zig-zags through buildings.
  const rows = locations.filter((l) => (l.coords.accuracy ?? 0) <= 60)
    .map((l) => ({ task_id: taskId, lat: l.coords.latitude, lng: l.coords.longitude }));
  if (!rows.length) return;
  const { error } = await supabase.from('task_track').insert(rows);
  // The walk ended on the server (or the task moved on): stop sending.
  if (error?.message.includes('doar în timpul plimbării')) await stopTracking();
}

/**
 * Starts the walk: asks for location ("Mereu", so it keeps going with the phone in a pocket), tells the server,
 * then streams points. Without background permission it still works while the app is open.
 * Returns a warning to show, or null. Throws a Romanian message when it cannot start at all.
 */
export async function startWalk(taskId: string): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) throw new Error('Dă voie la locație ca stăpânul să vadă plimbarea pe hartă.');
  const bg = await Location.requestBackgroundPermissionsAsync().catch(() => ({ granted: false }));
  const { error } = await supabase.rpc('start_walk', { p_task: taskId });
  if (error) throw new Error(error.message);
  await AsyncStorage.setItem(ACTIVE_KEY, taskId);
  if (bg.granted) {
    await Location.startLocationUpdatesAsync(WALK_TASK, {
      accuracy: Location.Accuracy.High, timeInterval: EVERY_MS, distanceInterval: EVERY_M,
      activityType: Location.ActivityType.Fitness, pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: 'Beezly · plimbare în curs', notificationBody: 'Stăpânul vede traseul live.', notificationColor: '#FFC933' },
    });
    return null;
  }
  foreground?.remove();
  foreground = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, timeInterval: EVERY_MS, distanceInterval: EVERY_M }, (l) => { sendPoints([l]); });
  return 'Ține aplicația deschisă: fără „Permite mereu” la locație, traseul se oprește când blochezi telefonul.';
}

async function stopTracking(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_KEY);
  foreground?.remove(); foreground = null;
  if (await Location.hasStartedLocationUpdatesAsync(WALK_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(WALK_TASK);
}

/** Ends the walk: stops the GPS and asks the server for the final distance (metres). */
export async function endWalk(taskId: string): Promise<number> {
  await stopTracking();
  const { data, error } = await supabase.rpc('end_walk', { p_task: taskId });
  if (error) throw new Error(error.message);
  return data as number;
}
