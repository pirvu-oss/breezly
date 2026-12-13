import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { BeeMark } from '@/components/Hex';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { type Point, routeMetres } from '@/lib/walk';

// Sector 3, before the first fix arrives.
const S3 = { latitude: 44.4268, longitude: 26.1425, latitudeDelta: 0.03, longitudeDelta: 0.03 };
const toLatLng = (p: Point) => ({ latitude: p.lat, longitude: p.lng });

/**
 * The walk on a map: the route in honey and the bee where the walker is now.
 * `live` adds new points as they arrive (Realtime on task_track) and keeps the bee in view.
 * Reports the route length so the card above can show it.
 */
export function WalkMap({ taskId, live, onMetres }: { taskId: string; live: boolean; onMetres?: (m: number) => void }) {
  const [pts, setPts] = useState<Point[]>([]);
  const [beeReady, setBeeReady] = useState(false);
  const map = useRef<MapView>(null);

  useEffect(() => {
    let alive = true;
    supabase.from('task_track').select('id,lat,lng').eq('task_id', taskId).order('id').limit(2000)
      .then(({ data }) => { if (alive && data) setPts(data); });
    if (!live) return () => { alive = false; };
    const ch = supabase.channel(`walk:${taskId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'task_track', filter: `task_id=eq.${taskId}` },
        (p) => setPts((xs) => [...xs, { lat: (p.new as Point).lat, lng: (p.new as Point).lng }]))
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [taskId, live]);

  const last = pts[pts.length - 1];
  useEffect(() => {
    onMetres?.(routeMetres(pts));
    if (!last) return;
    if (live) map.current?.animateCamera({ center: toLatLng(last), zoom: 16 }, { duration: 600 });
    else if (pts.length > 1) map.current?.fitToCoordinates(pts.map(toLatLng), { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false });
  }, [pts.length]);

  return (
    <View style={s.wrap}>
      <MapView ref={map} style={StyleSheet.absoluteFill} initialRegion={last ? { ...toLatLng(last), latitudeDelta: 0.01, longitudeDelta: 0.01 } : S3}
        userInterfaceStyle="light" showsPointsOfInterests={false} toolbarEnabled={false} accessibilityLabel="Harta plimbării">
        {pts.length > 1 && <Polyline coordinates={pts.map(toLatLng)} strokeColor="#E89B00" strokeWidth={5} lineCap="round" lineJoin="round" />}
        {pts[0] && pts.length > 1 && (
          <Marker coordinate={toLatLng(pts[0])} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={s.start} />
          </Marker>
        )}
        {last && (
          // tracksViewChanges off once drawn: a custom marker that re-renders every frame drains the battery.
          <Marker coordinate={toLatLng(last)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={!beeReady} accessibilityLabel="Albina: aici e acum">
            <View style={s.bee} onLayout={() => setBeeReady(true)}><BeeMark size={34} /></View>
          </Marker>
        )}
      </MapView>
      {!last && (
        <View style={s.waiting} pointerEvents="none">
          <Text style={s.waitingText}>{live ? 'Așteptăm primul semnal GPS…' : 'Nu s-a înregistrat niciun traseu.'}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { height: 280, borderRadius: 24, overflow: 'hidden', backgroundColor: theme.honeyPale, marginBottom: 12 },
  bee: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.white, borderWidth: 3, borderColor: theme.ink,
    alignItems: 'center', justifyContent: 'center' },
  start: { width: 14, height: 14, borderRadius: 7, backgroundColor: theme.ink, borderWidth: 3, borderColor: theme.white },
  waiting: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  waitingText: { fontFamily: theme.font.bold, fontSize: 14, color: theme.ink, backgroundColor: theme.white, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
});
