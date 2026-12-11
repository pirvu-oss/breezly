import { fireEvent, render, screen } from '@testing-library/react-native';

const mockSignIn = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
const mockVerify = jest.fn((_a?: unknown) => Promise.resolve({ error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signInWithOtp: (a: unknown) => mockSignIn(a), verifyOtp: (a: unknown) => mockVerify(a) } },
}));

import Login from '@/app/(auth)/login';

describe('Login', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects a phone that is not +40 and 9 digits, without calling Supabase', async () => {
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Număr de telefon'), '+4072123');
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(await screen.findByText('Număr de telefon invalid')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('accepts 07xx… and sends the code to +407xx…', async () => {
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Număr de telefon'), '0721 234 567');
    await fireEvent.press(screen.getByText('Trimite codul'));
    expect(await screen.findByLabelText('Codul din SMS')).toBeTruthy();
    expect(mockSignIn).toHaveBeenCalledWith({ phone: '+40721234567' });
  });
});
