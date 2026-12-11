import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { useSession } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: theme.cream, primary: theme.ink, card: theme.cream, text: theme.ink } };

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const session = useSession();

  useEffect(() => { if (error) throw error; }, [error]);
  useEffect(() => { if (loaded && session !== undefined) SplashScreen.hideAsync(); }, [loaded, session]);
  if (!loaded || session === undefined) return null;

  return (
    <ThemeProvider value={navTheme}>
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: theme.font.bold }, headerShadowVisible: false }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="task/new" options={{ title: 'Postează un task', presentation: 'modal' }} />
          <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
          <Stack.Screen name="provider/onboard" options={{ title: 'Devino prestator' }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
