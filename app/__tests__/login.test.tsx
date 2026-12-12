import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockSignIn = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockVerify = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockSignUp = jest.fn((_a?: unknown) => Promise.resolve({ data: { session: {} }, error: null as null | { code: string } }));
const mockPassword = jest.fn((_a?: unknown) => Promise.resolve({ error: null as null | { code: string } }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: {
    signInWithOtp: (a: unknown) => mockSignIn(a), verifyOtp: (a: unknown) => mockVerify(a),
    signUp: (a: unknown) => mockSignUp(a), signInWithPassword: (a: unknown) => mockPassword(a),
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
    await fill({ Email: ' Ana@Test.ro ', Parola: 'secret123' });
    await fireEvent.press(screen.getByText('Intră în cont'));
    expect(mockPassword).toHaveBeenCalledWith({ email: 'ana@test.ro', password: 'secret123' });
  });

  it('shows a plain error on a wrong password', async () => {
    mockPassword.mockResolvedValueOnce({ error: { code: 'invalid_credentials' } });
    await render(<Login />);
    await fill({ Email: 'ana@test.ro', Parola: 'gresit' });
    await fireEvent.press(screen.getByText('Intră în cont'));
    expect(await screen.findByText('Email sau parolă greșită')).toBeTruthy();
  });

  it('creates an account with email, +40 phone and password', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByText('Cont nou'));
    await fill({ Email: 'ana@test.ro', 'Număr de telefon': '0721 234 567', Parola: 'secret123', 'Repetă parola': 'secret123' });
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(mockSignUp).toHaveBeenCalledWith({ email: 'ana@test.ro', password: 'secret123', options: { data: { phone: '+40721234567' } } });
  });

  it.each([
    [{ Email: 'ana', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret123' }, 'Email invalid'],
    [{ Email: 'ana@test.ro', 'Număr de telefon': '123', Parola: 'secret123', 'Repetă parola': 'secret123' }, 'Număr de telefon invalid'],
    [{ Email: 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'scurt', 'Repetă parola': 'scurt' }, 'Parola are cel puțin 8 caractere'],
    [{ Email: 'ana@test.ro', 'Număr de telefon': '0721234567', Parola: 'secret123', 'Repetă parola': 'secret124' }, 'Parolele nu se potrivesc'],
  ])('rejects bad signup input without calling Supabase (%#)', async (fields, msg) => {
    await render(<Login />);
    await fireEvent.press(screen.getByText('Cont nou'));
    await fill(fields);
    await fireEvent.press(screen.getByText('Creează contul'));
    expect(await screen.findByText(msg)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('still offers SMS sign-in: rejects a bad phone, sends to +407xx…', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByText('Intră cu cod SMS'));
    await fill({ 'Număr de telefon': '+4072123' });
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(await screen.findByText('Număr de telefon invalid')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
    await fill({ 'Număr de telefon': '0721 234 567' });
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(await screen.findByLabelText('Codul din SMS')).toBeTruthy();
    expect(mockSignIn).toHaveBeenCalledWith({ phone: '+40721234567' });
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
