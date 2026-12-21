import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn((_row: Record<string, unknown>) => ({
  select: () => ({ single: () => Promise.resolve({ data: { id: 't1' }, error: null }) }),
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
    rpc: () => Promise.resolve({ data: { low: 4000, high: 6000 } }),
    from: (t: string) => t === 'categories'
      ? { select: () => ({ eq: () => Promise.resolve({ data: [{ id: 'assembly', name_ro: 'Montaj', requires_receipt: false }] }) }) }
      : t === 'profiles'
        ? { select: () => ({ single: () => Promise.resolve({ data: { default_payment_method: 'pm_1' } }) }) }
        : { insert: (r: Record<string, unknown>) => mockInsert(r) },
  },
}));
jest.mock('@/lib/stripe', () => ({ saveCard: jest.fn() }));
jest.mock('@/lib/location', () => ({
  currentCoords: () => Promise.resolve({ lat: 44.42, lng: 26.15 }),
  addressFromCoords: () => Promise.resolve('Strada Lunca Bradului 4'),
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useLocalSearchParams: () => ({}) }));

import NewTask from '@/app/task/new';
import { WITHDRAWAL_TEXT } from '@/lib/legal';

it('posts only after the withdrawal box is ticked, and stores its version', async () => {
  await render(<NewTask />);
  await fireEvent.press(await screen.findByText('Montaj'));
  await fireEvent.press(screen.getByText('Continuă →'));
  await fireEvent.changeText(screen.getByLabelText('Ce e de făcut'), 'Montez o etajeră');
  await fireEvent.press(screen.getByText('Mâine'));
  await fireEvent.changeText(screen.getByLabelText('Ora'), '14:30');
  await fireEvent.changeText(screen.getByLabelText('Adresa (București, Sector 3)'), 'Str. Exemplu 1');
  await fireEvent.press(screen.getByText('Continuă →'));
  await fireEvent.changeText(screen.getByLabelText('Manoperă (lei)'), '50');
  expect(screen.getByText('De obicei vecinii plătesc 40–60 lei pentru asta.')).toBeTruthy();

  await fireEvent.press(screen.getByText('Postează task-ul'));
  expect(mockInsert).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByLabelText(WITHDRAWAL_TEXT));
  await fireEvent.press(screen.getByText('Postează task-ul'));
  await waitFor(() => expect(mockInsert).toHaveBeenCalled());
  expect(mockInsert.mock.calls[0][0]).toMatchObject({ withdrawal_consent_version: 'B2-1.0', labor_bani: 5000 });
});

it('fills the address from the phone location', async () => {
  await render(<NewTask />);
  await fireEvent.press(await screen.findByText('Montaj'));
  await fireEvent.press(screen.getByText('Continuă →'));
  await fireEvent.press(screen.getByText('Folosește locația mea'));
  await waitFor(() => expect(screen.getByLabelText('Adresa (București, Sector 3)').props.value).toBe('Strada Lunca Bradului 4'));
});
