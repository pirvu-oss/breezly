import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';
import * as Notifications from 'expo-notifications';
import { DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { BeeIntro } from '@/components/BeeIntro';
// Registers the background GPS task for live walks; must load before any screen.
import '@/lib/walkTask';
import { Body, Button, H1, Screen } from '@/components/ui';
import { useAccountGate } from '@/lib/account';
import { registerForPush } from '@/lib/push';
import { supabase, useSession } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { SUPPORT_EMAIL } from '@/lib/support';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

// Screens whose dark Fagure header starts right under the native one.
const darkHeader = { headerStyle: { backgroundColor: theme.ink }, headerTintColor: theme.honey };

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: theme.cream, primary: theme.ink, card: theme.cream, text: theme.ink } };

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [intro, setIntro] = useState(true);
  // The bee intro plays once per launch, over the first real screen, after fonts and session are known.
  return <><App onReady={() => setReady(true)} />{ready && intro && <BeeIntro onDone={() => setIntro(false)} />}</>;
}

function App({ onReady }: { onReady: () => void }) {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, Pacifico_400Regular,
  });
  const session = useSession();
  const gate = useAccountGate(session);
  const ready = loaded && session !== undefined && (!session || gate !== undefined);

  useEffect(() => { if (error) throw error; }, [error]);
  useEffect(() => { if (ready) { onReady(); SplashScreen.hideAsync(); } }, [ready]);
  const inside = !!session && !!gate?.consented && !gate.deleting && gate.bannedReason == null;
  useEffect(() => {
    if (!inside) return;
    registerForPush();
    // Tapping a push opens the screen it is about (task or chat).
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    });
    return () => sub.remove();
  }, [inside, session?.user.id]);
  if (!ready) return null;

  if (session && gate && gate.bannedReason != null) return (
    <Screen style={{ justifyContent: 'center' }}>
      <H1>Cont suspendat</H1>
      {gate.bannedReason ? <Body>{gate.bannedReason}</Body> : null}
      <Body muted>Poți contesta gratuit decizia în 6 luni, la {SUPPORT_EMAIL}. O analizează alt om din echipă decât cel care a decis.</Body>
      <Button title="Ieși" variant="ink" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );

  if (session && gate?.deleting) return (
    <Screen style={{ justifyContent: 'center' }}>
      <H1>Contul e în curs de ștergere</H1>
      <Body muted>Te-ai răzgândit? Scrie-ne în 14 zile de la cerere la {SUPPORT_EMAIL} și îl reactivăm.</Body>
      <Button title="Ieși" variant="ink" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );

  return (
    <ThemeProvider value={navTheme}>
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: theme.font.bold }, headerShadowVisible: false }}>
        <Stack.Protected guard={inside}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="task/new" options={{ ...darkHeader, title: '', presentation: 'modal' }} />
          <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
          <Stack.Screen name="provider/onboard" options={{ title: 'Devino prestator' }} />
          <Stack.Screen name="wallet" options={{ title: 'Portofel' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Șterge contul' }} />
          <Stack.Screen name="chat/[taskId]" options={{ title: 'Mesaje' }} />
          <Stack.Screen name="user/[id]" options={{ ...darkHeader, title: '' }} />
          <Stack.Screen name="admin/index" options={{ title: 'Panou admin' }} />
          <Stack.Screen name="admin/dispute/[id]" options={{ title: 'Reclamație' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !inside}>
          <Stack.Screen name="consent" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="legal/index" options={{ title: 'Documente legale' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
      </Stack>
    </ThemeProvider>
  );
}
