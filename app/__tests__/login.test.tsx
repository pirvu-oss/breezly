import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockVerify = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockSignUp = jest.fn((_a?: unknown) => Promise.resolve({ data: { session: {} }, error: null as null | { code: string } }));
const mockOAuth = jest.fn((_a?: unknown) => Promise.resolve({ data: { url: 'https://x.supabase.co/auth/v1/authorize?provider=google' }, error: null }));
const mockReset = jest.fn((_a?: unknown) => Promise.resolve({ error: null as null | { status: number } }));
const mockUpdateUser = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockSetSession = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockOpen = jest.fn((_u: string, _r: string) => Promise.resolve({ type: 'success', url: 'beezly://auth#access_token=AT&refresh_token=RT' } as { type: string; url?: string }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (u: string, r: string) => mockOpen(u, r) }));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `beezly://${p}` }));
const mockResend = jest.fn((_a?: unknown) => Promise.resolve({ error: null as null | { status: number } }));
const mockPassword = jest.fn((_a?: unknown) => Promise.resolve({ error: null as null | { code: string } }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: {
    verifyOtp: (a: unknown) => mockVerify(a),
    signUp: (a: unknown) => mockSignUp(a), signInWithOAuth: (a: unknown) => mockOAuth(a), setSession: (a: unknown) => mockSetSession(a), signInWithPassword: (a: unknown) => mockPassword(a),
    resetPasswordForEmail: (a: unknown) => mockReset(a), resend: (a: unknown) => mockResend(a), updateUser: (a: unknown) => mockUpdateUser(a),
  } },
}));

import Login from '@/app/(auth)/login';
import { BeeIntro } from '@/components/BeeIntro';

async function fill(fields: Record<string, string>) {
  for (const [label, v] of Object.entries(fields)) await fireEvent.changeText(screen.getByLabelText(label), v);
}

describe('Login', () => {
  beforeEach(() => jest.clearAllMocks());

  it('signs in with email and password', async () => {
    await render(<Login />);
    await fill({ 'Adresa de email': ' Ana@Test.ro ', Parola: 'secret123' });
    await fireEvent.press(screen.getByText('Intră'));
    expect(mockPassword).toHaveBeenCalledWith({ email: 'ana@test.ro', password: 'secret123' });
  });

  it('shows a plain error on a wrong password', async () => {
    mockPassword.mockResolvedValueOnce({ error: { code: 'invalid_credentials' } });
    await render(<Login />);
    await fill({ 'Adresa de email': 'ana@test.ro', Parola: 'gresit' });
    await fireEvent.press(screen.getByText('Intră'));
    expect(await screen.findByText('Email sau parolă greșită')).toBeTruthy();
  });

  it('creates an account with email, +40 phone and password', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByText('Înregistrează-te'));
    await fill({ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '0721 234 567', Parola: 'secret123', 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(mockSignUp).toHaveBeenCalledWith({ email: 'ana@test.ro', password: 'secret123', options: { data: { phone: '+40721234567' } } });
  });

  it('says the email is taken when Supabase hides it behind an empty user', async () => {
    mockSignUp.mockResolvedValueOnce({ data: { session: null, user: { identities: [] } }, error: null } as never);
    await render(<Login />);
    await fireEvent.press(screen.getByText('Înregistrează-te'));
    await fill({ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(await screen.findByText('Există deja un cont cu acest email. Intră în cont sau apasă „Ai uitat parola?”.')).toBeTruthy();
  });

  it('confirms a new account with the 6-digit emailed code', async () => {
    mockSignUp.mockResolvedValueOnce({ data: { session: null as never }, error: null });
    await render(<Login />);
    await fireEvent.press(screen.getByText('Înregistrează-te'));
    await fill({ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(await screen.findByText('Confirmă-ți contul')).toBeTruthy();
    await fill({ 'Codul din email': '654321' });
    await fireEvent.press(screen.getByText('Confirmă contul'));
    expect(mockVerify).toHaveBeenCalledWith({ email: 'ana@test.ro', token: '654321', type: 'signup' });
  });

  it('sends a fresh confirm code when an unconfirmed account tries to sign in', async () => {
    mockPassword.mockResolvedValueOnce({ error: { code: 'email_not_confirmed' } });
    await render(<Login />);
    await fill({ 'Adresa de email': 'ana@test.ro', Parola: 'secret123' });
    await fireEvent.press(screen.getByText('Intră'));
    expect(await screen.findByText('Confirmă-ți contul')).toBeTruthy();
    expect(mockResend).toHaveBeenCalledWith({ type: 'signup', email: 'ana@test.ro' });
  });

  it.each([
    [{ 'Adresa de email': 'ana', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret123' }, 'Email invalid'],
    [{ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '123', Parola: 'secret123', 'Repetă parola': 'secret123' }, 'Număr de telefon invalid'],
    [{ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'scurt', 'Repetă parola': 'scurt' }, 'Parola are cel puțin 8 caractere'],
    [{ 'Adresa de email': 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret124' }, 'Parolele nu se potrivesc'],
  ])('rejects bad signup input without calling Supabase (%#)', async (fields, msg) => {
    await render(<Login />);
    await fireEvent.press(screen.getByText('Înregistrează-te'));
    await fill(fields);
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(await screen.findByText(msg)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('signs in with Google through the browser and keeps the returned session', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByLabelText('Continuă cu Google'));
    await act(async () => {});
    expect(mockOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'beezly://auth', skipBrowserRedirect: true } });
    expect(mockOpen).toHaveBeenCalledWith('https://x.supabase.co/auth/v1/authorize?provider=google', 'beezly://auth');
    expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'AT', refresh_token: 'RT' });
  });

  it('says nothing when the person closes the browser, and errors when tokens are missing', async () => {
    mockOpen.mockResolvedValueOnce({ type: 'cancel' });
    await render(<Login />);
    await fireEvent.press(screen.getByLabelText('Continuă cu Apple'));
    await act(async () => {});
    expect(screen.queryByRole('alert')).toBeNull();
    mockOpen.mockResolvedValueOnce({ type: 'success', url: 'beezly://auth#error=access_denied' });
    await fireEvent.press(screen.getByLabelText('Continuă cu Facebook'));
    expect(await screen.findByText('Conectarea nu a reușit. Încearcă din nou.')).toBeTruthy();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('resets a forgotten password in three steps', async () => {
    await render(<Login />);
    await fill({ 'Adresa de email': ' Ana@Test.ro ' });
    await fireEvent.press(screen.getByText('Ai uitat parola?'));
    expect(screen.getByLabelText('Adresa de email').props.value).toBe(' Ana@Test.ro ');
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(mockReset).toHaveBeenCalledWith('ana@test.ro');
    expect(await screen.findByText('Scrie codul')).toBeTruthy();
    expect(screen.getByText('Nu ai primit codul? Poți retrimite în 60 s')).toBeTruthy();
    expect(screen.queryByLabelText('Parola nouă')).toBeNull();
    await fill({ 'Codul din email': '12345' });
    await fireEvent.press(screen.getByText('Continuă'));
    expect(await screen.findByText('Scrie cele 6 cifre din email')).toBeTruthy();
    await fill({ 'Codul din email': '123 456' });
    await fireEvent.press(screen.getByText('Continuă'));
    expect(await screen.findByText('Alege parola nouă')).toBeTruthy();
    expect(mockVerify).not.toHaveBeenCalled();
    await fill({ 'Parola nouă': 'secret123', 'Repetă parola': 'secret124' });
    await fireEvent.press(screen.getByText('Schimbă parola'));
    expect(await screen.findByText('Parolele nu se potrivesc')).toBeTruthy();
    await fill({ 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Schimbă parola'));
    await act(async () => {});
    expect(mockVerify).toHaveBeenCalledWith({ email: 'ana@test.ro', token: '123456', type: 'recovery' });
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'secret123' });
  });

  it('sends a wrong code back to the code step, without changing the password', async () => {
    mockVerify.mockResolvedValueOnce({ error: { message: 'bad' } } as never);
    await render(<Login />);
    await fill({ 'Adresa de email': 'ana@test.ro' });
    await fireEvent.press(screen.getByText('Ai uitat parola?'));
    await fireEvent.press(screen.getByText('Trimite codul'));
    await fill({ 'Codul din email': '654321' });
    await fireEvent.press(await screen.findByText('Continuă'));
    await fill({ 'Parola nouă': 'secret123', 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Schimbă parola'));
    expect(await screen.findByText('Cod greșit sau expirat')).toBeTruthy();
    expect(screen.getByText('Scrie codul')).toBeTruthy();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('lets the code be sent again only after 60 seconds', async () => {
    jest.useFakeTimers();
    await render(<Login />);
    await fireEvent.press(screen.getByText('Ai uitat parola?'));
    await fill({ 'Adresa de email': 'ana@test.ro' });
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(screen.queryByText('Retrimite')).toBeNull();
    for (let k = 0; k < 60; k++) await act(async () => { jest.advanceTimersByTime(1000); });
    await fireEvent.press(screen.getByText('Retrimite'));
    expect(mockReset).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('has no SMS sign-in any more', async () => {
    await render(<Login />);
    expect(screen.queryByText('Intră cu cod SMS')).toBeNull();
  });
});

describe('BeeIntro', () => {
  it('plays and then hands over to the app on its own', async () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    await render(<BeeIntro onDone={onDone} />);
    expect(screen.getByText('beezly')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(4000); });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
