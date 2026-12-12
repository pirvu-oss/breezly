import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockUpsert = jest.fn((_rows: unknown, _o?: unknown) => Promise.resolve({ error: null }));
const mockRpc = jest.fn((_n: string) => Promise.resolve({ error: null }));
const mockSignOut = jest.fn(() => Promise.resolve({ error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }), signOut: () => mockSignOut() },
    from: () => ({ upsert: (r: unknown, o: unknown) => mockUpsert(r, o) }),
    rpc: (n: string) => mockRpc(n),
  },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
const mockRefresh = jest.fn();
jest.mock('@/lib/account', () => ({ refreshAccountGate: () => mockRefresh() }));

import Consent from '@/app/consent';
import DeleteAccount from '@/app/delete-account';
import { TERMS_TEXT, UNUSUAL_CLAUSES_TEXT } from '@/lib/legal';

beforeEach(() => jest.clearAllMocks());

describe('Consent', () => {
  it('needs both separate boxes, then saves both with version 1.0', async () => {
    await render(<Consent />);
    const go = screen.getByText('Continuă');
    await fireEvent.press(go);
    expect(mockUpsert).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText(TERMS_TEXT));
    await fireEvent.press(go);
    expect(mockUpsert).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText(UNUSUAL_CLAUSES_TEXT));
    await fireEvent.press(go);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockUpsert).toHaveBeenCalledWith(
      [{ user_id: 'u1', kind: 'terms', version: '1.0' }, { user_id: 'u1', kind: 'unusual_clauses', version: '1.0' }],
      { ignoreDuplicates: true });
  });
});

describe('DeleteAccount', () => {
  it('requests deletion, then signs out', async () => {
    await render(<DeleteAccount />);
    await fireEvent.press(screen.getByText('Da, șterge contul'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    expect(mockRpc).toHaveBeenCalledWith('request_account_deletion');
  });

  it('keeps the user signed in and shows an error if the request fails', async () => {
    mockRpc.mockResolvedValueOnce({ error: { message: 'x' } } as never);
    await render(<DeleteAccount />);
    await fireEvent.press(screen.getByText('Da, șterge contul'));
    expect(await screen.findByText('Nu am putut trimite cererea. Încearcă din nou.')).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
