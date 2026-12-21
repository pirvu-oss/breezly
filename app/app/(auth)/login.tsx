import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BeeMark } from '@/components/Hex';
import { Body, Button, Card, CodeField, ErrorText, Field, H1 } from '@/components/ui';
import { normalizeRoPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

// Password reset is three screens: email -> code -> new password (forgot -> code -> newpass).
type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'code' | 'newpass';
const RESEND_SECONDS = 60;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
// Official brand marks (Apple in our ink, Google and Facebook in their own colours, as their guidelines ask).
const SOCIAL = [
  { provider: 'apple', label: 'Apple', icon: (
    <Svg width={24} height={24} viewBox="0 0 384 512"><Path fill={theme.ink} d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" /></Svg>
  ) },
  { provider: 'google', label: 'Google', icon: (
    <Svg width={24} height={24} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  ) },
  { provider: 'facebook', label: 'Facebook', icon: (
    <Svg width={24} height={24} viewBox="0 0 512 512"><Path fill="#1877F2" d="M512 256C512 114.6 397.4 0 256 0S0 114.6 0 256C0 376 82.7 476.8 194.2 504.5V334.2H141.4V256h52.8V222.3c0-87.1 39.4-127.5 125-127.5c16.2 0 44.2 3.2 55.7 6.4V172c-6-.6-16.5-1-29.6-1c-42 0-58.2 15.9-58.2 57.2V256h83.6l-14.4 78.2H287V510.1C413.8 494.8 512 386.9 512 256z" /></Svg>
  ) },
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
    // With "Confirm email" on, Supabase answers a taken email with a user that has no identities instead of an error.
    if (error?.code === 'user_already_exists' || (!error && data.user?.identities?.length === 0))
      return setError('Există deja un cont cu acest email. Intră în cont sau apasă „Ai uitat parola?”.');
    if (error) return setError(error.status === 429
      ? 'Prea multe încercări. Așteaptă puțin și încearcă din nou.' : 'Nu am putut crea contul. Încearcă din nou.');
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
    waitForCode('code', e);
  }

  // The code is only checked by Supabase at the last step: verifyOtp signs the person in, and a session
  // here would swap the login screen for the app before a new password exists.
  function codeEntered() {
    if (!/^\d{6}$/.test(code)) return setError('Scrie cele 6 cifre din email');
    setError(''); setMode('newpass');
  }

  async function resetPassword() {
    const e = email.trim().toLowerCase();
    const token = code;
    if (!/^\d{6}$/.test(token)) return setError('Scrie cele 6 cifre din email');
    if (password.length < MIN_PASSWORD) return setError(`Parola are cel puțin ${MIN_PASSWORD} caractere`);
    if (password !== password2) return setError('Parolele nu se potrivesc');
    setError(''); setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: e, token, type: 'recovery' });
    if (error) { setBusy(false); setMode('code'); return setError('Cod greșit sau expirat'); }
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
  const back = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={{ alignSelf: 'flex-start', marginBottom: 14 }}>
      <Text style={{ fontFamily: theme.font.bold, fontSize: 14, color: theme.muted }}>‹ {label}</Text>
    </Pressable>
  );
  // "Pasul 2 din 3" as three honey bars, for the reset flow.
  const steps = (n: number) => (
    <View accessible accessibilityLabel={`Pasul ${n} din 3`} style={{ flexDirection: 'row', gap: 6, marginBottom: 16 }}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= n ? theme.honey : theme.line }} />
      ))}
    </View>
  );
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
            <View aria-hidden style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}>{x.icon}</View>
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
        <View style={{ alignItems: 'center', marginBottom: 22 }}>
          <BeeMark size={58} />
          <Text accessibilityRole="header" style={{ fontFamily: 'Pacifico_400Regular', fontSize: 46, color: theme.ink, marginTop: 2 }}>
            beezl<Text style={{ color: '#E89B00' }}>y</Text>
          </Text>
          <Text style={{ fontFamily: theme.font.bold, fontSize: 13, letterSpacing: 0.4, color: theme.muted, marginTop: -4 }}>Need Help? Bee Happy</Text>
        </View>

        <Card style={{ padding: 24, borderRadius: 28, borderWidth: 1, borderColor: theme.line, marginBottom: 0 }}>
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
              {back('Înapoi la logare', () => switchTo('login'))}
              {steps(1)}
              <H1>Ai uitat parola?</H1>
              <Body muted style={{ marginBottom: 18 }}>Scrie emailul contului. Îți trimitem un cod ca să-ți faci o parolă nouă.</Body>
              {emailField}
              <Button title="Trimite codul" onPress={sendResetCode} busy={busy} />
              <ErrorText>{error}</ErrorText>
            </>
          )}

          {mode === 'code' && (
            <>
              {back('Schimbă emailul', () => switchTo('forgot'))}
              {steps(2)}
              <H1>Scrie codul</H1>
              <Body muted style={{ marginBottom: 18 }}>{info}</Body>
              {codeField}
              <Button title="Continuă" onPress={codeEntered} busy={busy} />
              <ErrorText>{error}</ErrorText>
              {resendRow(sendResetCode)}
            </>
          )}

          {mode === 'newpass' && (
            <>
              {back('Înapoi la cod', () => { setError(''); setMode('code'); })}
              {steps(3)}
              <H1>Alege parola nouă</H1>
              <Body muted style={{ marginBottom: 18 }}>Ultimul pas. După asta intri direct în cont.</Body>
              {newPassword('Parola nouă')}
              <Button title="Schimbă parola" onPress={resetPassword} busy={busy} />
              <ErrorText>{error}</ErrorText>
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
