import { Stack, useLocalSearchParams } from 'expo-router';
import { LegalText } from '@/components/LegalText';
import { Body, Screen } from '@/components/ui';
import { LEGAL_DOCS } from '@/lib/legal';

export default function LegalDoc() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const d = LEGAL_DOCS.find((x) => x.slug === doc);
  if (!d) return <Screen><Body>Documentul nu există.</Body></Screen>;
  return <><Stack.Screen options={{ title: d.title }} /><LegalText body={d.body} /></>;
}
