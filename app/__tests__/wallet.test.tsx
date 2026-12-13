import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

let mockWallet = { available: 12345, pending: 3000, payoutsEnabled: true, payouts: [], earnings: [
  { id: 'tr_1', amount: 3000, created: 1765000000, taskId: 't1', part: 'labor' }] };
const mockCallFn = jest.fn((_n: string, b: { action: string }) =>
  Promise.resolve(b.action === 'payout' ? { amount: 12345, arrivalDate: 1765100000 } : mockWallet));
jest.mock('@/lib/supabase', () => ({ callFn: (n: string, b: { action: string }) => mockCallFn(n, b) }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { router: { push: jest.fn() }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

import WalletScreen from '@/app/wallet';

beforeEach(() => jest.clearAllMocks());

it('shows the balance and withdraws only after a confirmation', async () => {
  await render(<WalletScreen />);
  expect(await screen.findByLabelText('Disponibil 123,45 lei')).toBeTruthy();
  expect(screen.getByText('Manoperă')).toBeTruthy();
  await fireEvent.press(screen.getByText('Retrage pe IBAN'));
  expect(mockCallFn).not.toHaveBeenCalledWith('wallet', { action: 'payout' });
  await fireEvent.press(screen.getByText('Da, retrage'));
  await waitFor(() => expect(mockCallFn).toHaveBeenCalledWith('wallet', { action: 'payout' }));
  expect(await screen.findByText(/Am trimis 123,45 lei spre IBAN-ul tău/)).toBeTruthy();
});

it('sends an unverified provider to finish Stripe verification instead of withdrawing', async () => {
  mockWallet = { ...mockWallet, payoutsEnabled: false };
  await render(<WalletScreen />);
  expect(await screen.findByText('Termină verificarea')).toBeTruthy();
  expect(screen.queryByText('Retrage pe IBAN')).toBeNull();
});
