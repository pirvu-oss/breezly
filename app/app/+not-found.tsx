import { Link, Stack } from 'expo-router';
import { Body, H1, Screen } from '@/components/ui';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Ups!' }} />
      <Screen style={{ alignItems: 'center', justifyContent: 'center' }}>
        <H1>Pagina nu există</H1>
        <Link href="/"><Body>Înapoi acasă</Body></Link>
      </Screen>
    </>
  );
}
