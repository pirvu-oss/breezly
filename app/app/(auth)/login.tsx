import { useState } from 'react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BeeMark } from '@/components/Hex';
import { Body, Button, ErrorText, Field, H1 } from '@/components/ui';
import { normalizeRoPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Mode = 'login' | 'signup' | 'sms';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const SOCIAL = [
  { provider: 'google', label: 'Continuă cu Google' },
  { provider: 'apple', label: 'Continuă cu Apple' },
  { provider: 'facebook', label: 'Continuă cu Facebook' },
] as const;

/** Supabase OAuth in the system browser; tokens come back in the beezly:// redirect's #fragment. */
async function socialSignIn(provider: (typeof SOCIAL)[number]['provider']): Promise<string | null> {
  const redirectTo = Linking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) return 'Nu am putut porni conectarea. Încearcă din nou.';
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return null; // closed by the user
  const p = new URLSearchParams(res.url.split('#')[1] ?? res.url.split('?')[1] ?? '');
  const access_token = p.get('access_token'), refresh_token = p.get('refresh_token');
  if (!access_token || !refresh_token) return 'Conectarea nu a reușit. Încearcă din nou.';
  const { error: e } = await supabase.auth.setSession({ access_token, refresh_token });
  return e ? 'Conectarea nu a reușit. Încearcă din nou.' : null;
}

export default function Login() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function switchTo(m: Mode) { setMode(m); setError(''); setSentTo(null); setCode(''); }

  // On success the root layout sees the session and moves on (to the Terms checkboxes for a new account).
  async function signIn() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError('Email invalid');
    if (!password) return setError('Scrie parola');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: e, password });
    setBusy(false);
    if (error) setError(error.code === 'email_not_confirmed'
      ? 'Confirmă mai întâi adresa de email din mesajul primit.' : 'Email sau parolă greșită');
  }

  async function signUp() {
    const e = email.trim().toLowerCase();
    const p = normalizeRoPhone(phone);
    if (!EMAIL.test(e)) return setError('Email invalid');
    if (!p) return setError('Număr de telefon invalid');
    if (password.length < MIN_PASSWORD) return setError(`Parola are cel puțin ${MIN_PASSWORD} caractere`);
    if (password !== password2) return setError('Parolele nu se potrivesc');
    setError(''); setBusy(true);
    // The phone goes to the profile through the signup trigger; it is not SMS-verified.
    const { data, error } = await supabase.auth.signUp({ email: e, password, options: { data: { phone: p } } });
    setBusy(false);
    if (error) return setError(error.code === 'user_already_exists'
      ? 'Există deja un cont cu acest email. Intră în cont.' : 'Nu am putut crea contul. Încearcă din nou.');
    // Only when "Confirm email" is on in Supabase: no session until the link is clicked.
    if (!data.session) setError('Ți-am trimis un email de confirmare. Apasă linkul din el, apoi intră.');
  }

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
  }

  async function social(provider: (typeof SOCIAL)[number]['provider']) {
    setError(''); setBusy(true);
    const msg = await socialSignIn(provider);
    setBusy(false);
    if (msg) setError(msg);
  }

  const emailField = <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
    autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="nume@exemplu.ro" />;
  const phoneField = <Field label="Număr de telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
    autoComplete="tel" textContentType="telephoneNumber" placeholder="07xx xxx xxx" />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, paddingVertical: 48 }}
        keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <BeeMark size={64} />
          <View>
            <Text style={{ fontFamily: theme.font.black, fontSize: 36, letterSpacing: -1, color: theme.ink, lineHeight: 38 }}>beezly</Text>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.muted }}>roi de vecini harnici</Text>
          </View>
        </View>

        {mode !== 'sms' && (
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: theme.white, borderRadius: 999,
            borderWidth: 1, borderColor: theme.line, padding: 4, marginBottom: 22 }}>
            {(['login', 'signup'] as const).map((m) => (
              <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => switchTo(m)}
                style={{ flex: 1, paddingVertical: 11, borderRadius: 999, alignItems: 'center',
                  backgroundColor: mode === m ? theme.ink : 'transparent' }}>
                <Text style={{ fontFamily: theme.font.bold, fontSize: 14, color: mode === m ? theme.honey : theme.ink }}>
                  {m === 'login' ? 'Intră' : 'Cont nou'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {mode === 'login' && (
          <>
            <H1>Bine ai revenit în roi</H1>
            {emailField}
            <Field label="Parola" value={password} onChangeText={setPassword} secureTextEntry
              autoComplete="current-password" textContentType="password" />
            <Button title="Intră în cont" onPress={signIn} busy={busy} />
          </>
        )}

        {mode === 'signup' && (
          <>
            <H1>Intră în roi</H1>
            <Body muted style={{ marginBottom: 18 }}>Îți faci contul în 30 de secunde.</Body>
            {emailField}
            {phoneField}
            <Field label="Parola" value={password} onChangeText={setPassword} secureTextEntry
              autoComplete="new-password" textContentType="newPassword" placeholder={`cel puțin ${MIN_PASSWORD} caractere`} />
            <Field label="Repetă parola" value={password2} onChangeText={setPassword2} secureTextEntry
              autoComplete="new-password" textContentType="newPassword" />
            <Button title="Creează contul" onPress={signUp} busy={busy} />
          </>
        )}

        {mode === 'sms' && (
          <>
            <H1>Intră cu cod SMS</H1>
            <Body muted style={{ marginBottom: 18 }}>
              {sentTo ? `Ți-am trimis un cod prin SMS la ${sentTo}.` : 'Îți trimitem un cod prin SMS.'}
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
                {phoneField}
                <Button title="Trimite codul" onPress={sendCode} busy={busy} />
              </>
            )}
          </>
        )}

        <ErrorText>{error}</ErrorText>
        {mode !== 'sms' && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18, marginBottom: 6 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: theme.line }} />
              <Text style={{ fontFamily: theme.font.bold, fontSize: 12, color: theme.muted }}>sau</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: theme.line }} />
            </View>
            {SOCIAL.map((x) => <Button key={x.provider} title={x.label} variant="ghost" disabled={busy} onPress={() => social(x.provider)} />)}
          </>
        )}
        <Text accessibilityRole="button" onPress={() => switchTo(mode === 'sms' ? 'login' : 'sms')}
          style={{ fontFamily: theme.font.bold, fontSize: 14, color: theme.ink, textAlign: 'center', marginTop: 14,
            textDecorationLine: 'underline' }}>
          {mode === 'sms' ? 'Intră cu email și parolă' : 'Intră cu cod SMS'}
        </Text>
        <Body muted style={{ marginTop: 24, fontSize: 12, color: theme.muted }}>
          Continuând, vei accepta{' '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/termeni')}>Termenii</Text>
          {' și '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/confidentialitate')}>Politica de confidențialitate</Text>
          {' Beezly.'}
        </Body>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
