import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BeeMark } from '@/components/Hex';
import { Body, Button, Card, CodeField, ErrorText, Field, H1 } from '@/components/ui';
import { normalizeRoPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'reset';
const RESEND_SECONDS = 60;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const SOCIAL = [
  { provider: 'apple', label: 'Apple' },
  { provider: 'google', label: 'Google' },
  { provider: 'facebook', label: 'Facebook' },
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
  const [code, setCode] = useState('');
  const [info, setInfo] = useState('');
  const [wait, setWait] = useState(0); // seconds until "Retrimite" is allowed
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Email is kept across modes so "Ai uitat parola?" starts with it filled in.
  function switchTo(m: Mode) { setMode(m); setError(''); setInfo(''); setCode(''); setPassword(''); setPassword2(''); }

  // On success the root layout sees the session and moves on (to the Terms checkboxes for a new account).
  async function signIn() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError('Email invalid');
    if (!password) return setError('Scrie parola');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: e, password });
    setBusy(false);
    if (error?.code === 'email_not_confirmed') return sendSignupCode();
    if (error) setError('Email sau parolă greșită');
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
    // Only when "Confirm email" is on in Supabase: no session until the emailed code is typed in.
    if (!data.session) waitForCode('confirm', e);
  }

  function waitForCode(m: Mode, e: string) {
    setMode(m); setCode('');
    setInfo(`Ți-am trimis un cod de 6 cifre la ${e}. Dacă nu-l vezi, uită-te și în Spam.`);
    setWait(RESEND_SECONDS);
  }

  // The "Confirm signup" email template sends {{ .Token }}, like the reset one.
  async function sendSignupCode() {
    const e = email.trim().toLowerCase();
    setError(''); setBusy(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email: e });
    setBusy(false);
    if (error) return setError(error.status === 429
      ? 'Prea multe încercări. Așteaptă puțin și încearcă din nou.' : 'Nu am putut trimite codul. Încearcă din nou.');
    waitForCode('confirm', e);
  }

  async function confirmEmail() {
    const e = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(code)) return setError('Scrie cele 6 cifre din email');
    setError(''); setBusy(true);
    // On success verifyOtp signs the person in and the root layout moves on.
    const { error } = await supabase.auth.verifyOtp({ email: e, token: code, type: 'signup' });
    setBusy(false);
    if (error) setError('Cod greșit sau expirat');
  }

  // The "Reset Password" email template sends {{ .Token }}, so the person types the code here.
  async function sendResetCode() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError('Email invalid');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(e);
    setBusy(false);
    if (error) return setError(error.status === 429
      ? 'Prea multe încercări. Așteaptă puțin și încearcă din nou.' : 'Nu am putut trimite codul. Încearcă din nou.');
    waitForCode('reset', e);
  }

  async function resetPassword() {
    const e = email.trim().toLowerCase();
    const token = code;
    if (!/^\d{6}$/.test(token)) return setError('Scrie cele 6 cifre din email');
    if (password.length < MIN_PASSWORD) return setError(`Parola are cel puțin ${MIN_PASSWORD} caractere`);
    if (password !== password2) return setError('Parolele nu se potrivesc');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: e, token, type: 'recovery' });
    if (error) { setBusy(false); return setError('Cod greșit sau expirat'); }
    // verifyOtp signed the person in; the root layout moves on once this finishes.
    const { error: e2 } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e2) setError('Nu am putut schimba parola. Încearcă din nou.');
  }

  async function social(provider: (typeof SOCIAL)[number]['provider']) {
    setError(''); setBusy(true);
    const msg = await socialSignIn(provider);
    setBusy(false);
    if (msg) setError(msg);
  }

  const link = { fontFamily: theme.font.bold, color: theme.ink, textDecorationLine: 'underline' } as const;
  const muted = { fontFamily: theme.font.medium, fontSize: 14, color: theme.muted, textAlign: 'center' } as const;
  const footer = (q: string, action: string, onPress: () => void) => (
    <>
      <View style={{ height: 1, backgroundColor: theme.line, marginTop: 20, marginBottom: 16 }} />
      <Text style={muted}>{q}{' '}<Text accessibilityRole="button" onPress={onPress} style={link}>{action}</Text></Text>
    </>
  );
  const resendRow = (onPress: () => void) => wait > 0
    ? (<>
        <View style={{ height: 1, backgroundColor: theme.line, marginTop: 20, marginBottom: 16 }} />
        <Text style={muted}>Nu ai primit codul? Poți retrimite în {wait} s</Text>
      </>)
    : footer('Nu ai primit codul?', 'Retrimite', onPress);
  const codeField = <CodeField label="Codul din email" value={code} onChangeText={setCode} />;
  const emailField = <Field label="Adresa de email" value={email} onChangeText={setEmail} keyboardType="email-address"
    autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="Scrie emailul" />;
  const newPassword = (label: string) => (
    <>
      <Field label={label} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
        textContentType="newPassword" placeholder={`cel puțin ${MIN_PASSWORD} caractere`} />
      <Field label="Repetă parola" value={password2} onChangeText={setPassword2} secureTextEntry
        autoComplete="new-password" textContentType="newPassword" />
    </>
  );
  const socialRow = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 14 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.line }} />
        <Text style={{ fontFamily: theme.font.bold, fontSize: 12, letterSpacing: 0.6, color: theme.muted }}>SAU CONTINUĂ CU</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.line }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {SOCIAL.map((x) => (
          <Pressable key={x.provider} accessibilityRole="button" accessibilityLabel={`Continuă cu ${x.label}`} disabled={busy}
            onPress={() => social(x.provider)}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 16,
              borderWidth: 1, borderColor: theme.line, backgroundColor: pressed ? theme.cream : theme.white, opacity: busy ? 0.6 : 1 })}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: theme.honeyPale, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: theme.font.black, fontSize: 14, color: theme.ink }}>{x.label[0]}</Text>
            </View>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.ink }}>{x.label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, paddingVertical: 40 }}
        keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <BeeMark size={64} />
          <View>
            <Text style={{ fontFamily: theme.font.black, fontSize: 36, letterSpacing: -1, color: theme.ink, lineHeight: 38 }}>beezly</Text>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.muted }}>roi de vecini harnici</Text>
          </View>
        </View>

        <Card style={{ padding: 22, borderWidth: 1, borderColor: theme.line, marginBottom: 0 }}>
          {mode === 'login' && (
            <>
              <H1>Bine ai revenit!</H1>
              <Body muted style={{ marginBottom: 18 }}>Intră în cont ca să continui în Beezly.</Body>
              {emailField}
              <View>
                <Field label="Parola" value={password} onChangeText={setPassword} secureTextEntry
                  autoComplete="current-password" textContentType="password" placeholder="Scrie parola" />
                <Text accessibilityRole="button" onPress={() => switchTo('forgot')}
                  style={[link, { position: 'absolute', top: 0, right: 0, fontSize: 13 }]}>Ai uitat parola?</Text>
              </View>
              <Button title="Intră" onPress={signIn} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {socialRow}
              {footer('Nu ai cont?', 'Înregistrează-te', () => switchTo('signup'))}
            </>
          )}

          {mode === 'signup' && (
            <>
              <H1>Cont nou</H1>
              <Body muted style={{ marginBottom: 18 }}>Îți faci contul în 30 de secunde.</Body>
              {emailField}
              <Field label="Număr de telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
                autoComplete="tel" textContentType="telephoneNumber" placeholder="07xx xxx xxx" />
              {newPassword('Parola')}
              <Button title="Creează contul" onPress={signUp} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {socialRow}
              {footer('Ai deja cont?', 'Intră', () => switchTo('login'))}
            </>
          )}

          {mode === 'confirm' && (
            <>
              <H1>Confirmă-ți contul</H1>
              <Body muted style={{ marginBottom: 18 }}>{info}</Body>
              {codeField}
              <Button title="Confirmă contul" onPress={confirmEmail} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {resendRow(sendSignupCode)}
              <Text accessibilityRole="button" onPress={() => switchTo('signup')}
                style={[link, { fontSize: 13, textAlign: 'center', marginTop: 12 }]}>Schimbă emailul</Text>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <H1>Ai uitat parola?</H1>
              <Body muted style={{ marginBottom: 18 }}>Scrie emailul contului. Îți trimitem un cod ca să-ți faci o parolă nouă.</Body>
              {emailField}
              <Button title="Trimite codul" onPress={sendResetCode} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {footer('Ți-ai amintit?', 'Intră', () => switchTo('login'))}
            </>
          )}

          {mode === 'reset' && (
            <>
              <H1>Parolă nouă</H1>
              <Body muted style={{ marginBottom: 18 }}>{info}</Body>
              {codeField}
              {newPassword('Parola nouă')}
              <Button title="Schimbă parola" onPress={resetPassword} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {resendRow(sendResetCode)}
              <Text accessibilityRole="button" onPress={() => switchTo('forgot')}
                style={[link, { fontSize: 13, textAlign: 'center', marginTop: 12 }]}>Schimbă emailul</Text>
            </>
          )}
        </Card>

        <Body muted style={{ marginTop: 18, fontSize: 12, color: theme.muted }}>
          Continuând, accepți{' '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/termeni')}>Termenii</Text>
          {' și '}
          <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal/confidentialitate')}>Politica de confidențialitate</Text>
          {' Beezly.'}
        </Body>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
