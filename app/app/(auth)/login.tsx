import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { BeeMark } from '@/components/Hex';
import { Body, Button, ErrorText, Field, H1, Screen } from '@/components/ui';
import { normalizeRoPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export default function Login() {
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    const p = normalizeRoPhone(phone);
    if (!p) return setError('Număr de telefon invalid');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: p });
    setBusy(false);
    if (error) return setError('Nu am putut trimite codul. Încearcă din nou.');
    setSentTo(p);
  }

  async function verify() {
    if (!sentTo || !/^\d{6}$/.test(code)) return setError('Codul are 6 cifre');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone: sentTo, token: code, type: 'sms' });
    setBusy(false);
    if (error) setError('Cod greșit sau expirat');
    // On success the root layout sees the session and leaves this screen.
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={{ justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <BeeMark size={64} />
          <View>
            <Text style={{ fontFamily: theme.font.black, fontSize: 36, letterSpacing: -1, color: theme.ink, lineHeight: 38 }}>beezly</Text>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.muted }}>roi de vecini harnici</Text>
          </View>
        </View>
        <H1>Bine ai venit în roi</H1>
        <Body muted style={{ marginBottom: 24 }}>
          {sentTo ? `Ți-am trimis un cod prin SMS la ${sentTo}.` : 'Intră cu numărul de telefon. Îți trimitem un cod prin SMS.'}
        </Body>
        {sentTo ? (
          <>
            <Field label="Codul din SMS" value={code} onChangeText={setCode} keyboardType="number-pad"
              maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" placeholder="123456" />
            <Button title="Intră în cont" onPress={verify} busy={busy} />
            <Button title="Schimbă numărul" variant="ghost" onPress={() => { setSentTo(null); setCode(''); }} />
          </>
        ) : (
          <>
            <Field label="Număr de telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
              autoComplete="tel" textContentType="telephoneNumber" placeholder="07xx xxx xxx" />
            <Button title="Trimite codul" onPress={sendCode} busy={busy} />
          </>
        )}
        <ErrorText>{error}</ErrorText>
        <Body muted style={{ marginTop: 24, fontSize: 12, color: theme.muted }}>
          Continuând, vei accepta{' '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/termeni')}>Termenii</Text>
          {' și '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/confidentialitate')}>Politica de confidențialitate</Text>
          {' Beezly.'}
        </Body>
      </Screen>
    </KeyboardAvoidingView>
  );
}
