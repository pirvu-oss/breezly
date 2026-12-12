import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { Body, Button, H1, Screen } from '@/components/ui';
import { useAccountGate } from '@/lib/account';
import { supabase, useSession } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: theme.cream, primary: theme.ink, card: theme.cream, text: theme.ink } };

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const session = useSession();
  const gate = useAccountGate(session);
  const ready = loaded && session !== undefined && (!session || gate !== undefined);

  useEffect(() => { if (error) throw error; }, [error]);
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  if (session && gate?.deleting) return (
    <Screen style={{ justifyContent: 'center' }}>
      <H1>Contul e în curs de ștergere</H1>
      <Body muted>Te-ai răzgândit? Scrie-ne în 14 zile de la cerere la support@beezly.ro și îl reactivăm.</Body>
      <Button title="Ieși" variant="ink" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
  const inside = !!session && !!gate?.consented;

  return (
    <ThemeProvider value={navTheme}>
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: theme.font.bold }, headerShadowVisible: false }}>
        <Stack.Protected guard={inside}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="task/new" options={{ title: 'Postează un task', presentation: 'modal' }} />
          <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
          <Stack.Screen name="provider/onboard" options={{ title: 'Devino prestator' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Șterge contul' }} />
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
