import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

/** Rate the other party once, after "gata". The database enforces who, when and once. */
export function ReviewForm({ taskId, me, otherName, onDone }: { taskId: string; me: string; otherName: string; onDone: () => void }) {
  const [n, setN] = useState(0);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!n) return setError('Alege câte stele.');
    setError(''); setBusy(true);
    const { error } = await supabase.from('reviews').insert({ task_id: taskId, author_id: me, stars: n, body: body.trim() || null });
    setBusy(false);
    if (error) return setError(error.code === '23505' ? 'Ai notat deja.' : 'Nu am putut salva nota. Încearcă din nou.');
    onDone();
  }

  return (
    <Card>
      <Body>Cum a fost cu {otherName}?</Body>
      <View style={{ flexDirection: 'row', gap: 6, marginVertical: 10 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${i} stele`} onPress={() => setN(i)}>
            <Text style={{ fontSize: 34, color: i <= n ? theme.honey : theme.line }}>★</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Câteva cuvinte (opțional)" value={body} onChangeText={setBody} maxLength={500} multiline />
      <ErrorText>{error}</ErrorText>
      <Button title="Trimite nota" variant="ink" busy={busy} onPress={submit} />
    </Card>
  );
}
