import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

const mockInsert = jest.fn((_r: Record<string, unknown>) => Promise.resolve({ error: null }));
const mockRpc = jest.fn((_n: string, _a?: unknown) => Promise.resolve({ data: 'Ion I.', error: null }));
const mockCallFn = jest.fn((_n: string, _b: unknown) => Promise.resolve({}));
const task = {
  id: 't1', client_id: 'c1', provider_id: 'p1', category_id: 'assembly', description: 'Montez un dulap', address: 'Str. Y 2',
  scheduled_at: '2026-12-12T15:00:00Z', labor_bani: 3000, budget_bani: 0, fee_bani: 240, receipt_bani: null, status: 'accepted',
  done_at: null, checked_in_at: null, categories: { name_ro: 'Montaj', requires_receipt: false },
  dispute_text: 'S-a dărâmat', dispute_photos: [], receipt_path: null, receipt_released_at: null,
};
let mockTask: Record<string, unknown> = task;
jest.mock('@/lib/supabase', () => {
  const chain = () => ({
    eq: () => chain(),
    maybeSingle: () => Promise.resolve({ data: mockTask }),
    then: (f: (r: unknown) => unknown) => Promise.resolve({ count: 0 }).then(f),
  });
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'c1' } } }) },
      from: () => ({ select: () => chain(), insert: (r: Record<string, unknown>) => mockInsert(r) }),
      rpc: (n: string, a?: unknown) => mockRpc(n, a),
      channel: () => { const ch: { on: () => unknown; subscribe: () => unknown } = { on: () => ch, subscribe: () => ch }; return ch; },
      removeChannel: () => undefined,
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null }),
        getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x.supabase.co/avatars/${p}` } }) }) },
    },
    callFn: (n: string, b: unknown) => mockCallFn(n, b),
  };
});
jest.mock('@/lib/location', () => ({
  currentCoords: () => Promise.resolve({ lat: 44.4268, lng: 26.1025 }),
  mapsLink: () => 'https://maps.google.com/?q=44.4268,26.1025',
  addressLink: (a: string) => `maps:${a}`,
}));
jest.mock('@/lib/stripe', () => ({ ensureStripe: jest.fn() }));
jest.mock('@stripe/stripe-react-native', () => ({ handleNextAction: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));
// The map and GPS are native; the walk card has its own tests.
jest.mock('@/components/WalkCard', () => ({ WalkCard: () => null }));
jest.mock('@/lib/walk', () => ({ endWalk: jest.fn() }));
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    Stack: { Screen: () => null }, useLocalSearchParams: () => ({ id: 't1' }),
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]), router: { push: (a: unknown) => mockPush(a), back: () => mockBack() },
  };
});

import ResolveDispute from '@/app/admin/dispute/[id]';
import TaskScreen from '@/app/task/[id]';
import { ReportButton } from '@/components/ReportButton';
import { dac7Csv, toCsv } from '@/lib/admin';

beforeEach(() => { jest.clearAllMocks(); mockTask = task; });

describe('CSV', () => {
  it('quotes fields with commas, quotes and line breaks', () => {
    expect(toCsv([['a', 'b,c', 'd "e"', 'f\ng', 3, null]])).toBe('a,"b,c","d ""e""","f\ng",3,');
  });
  it('writes DAC7 income in lei with 2 decimals', () => {
    const csv = dac7Csv([{ provider_id: 'p1', legal_name: 'Ion Ionescu', cnp: '1900101123456', address: 'Str. X 1, București',
      birth_date: '1990-01-01', tasks_paid: 2, income_bani: 900050, fees_bani: 720 }]);
    expect(csv.split('\n')[1]).toBe('p1,Ion Ionescu,1900101123456,"Str. X 1, București",1990-01-01,2,9000.50,7.20');
  });
});

describe('Raportează', () => {
  it('needs a reason, then saves the report', async () => {
    await render(<ReportButton targetType="message" targetId="42" />);
    await fireEvent.press(screen.getByLabelText('Raportează'));
    await fireEvent.press(screen.getByText('Trimite raportarea'));
    expect(screen.getByText('Alege motivul.')).toBeTruthy();
    expect(mockInsert).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Spam'));
    await fireEvent.changeText(screen.getByLabelText('Detalii (opțional)'), '  link dubios ');
    await fireEvent.press(screen.getByText('Trimite raportarea'));
    await waitFor(() => expect(mockInsert).toHaveBeenCalledWith(
      { reporter_id: 'c1', target_type: 'message', target_id: '42', reason: 'spam', details: 'link dubios' }));
    expect(await screen.findByText('Mulțumim. Analizăm raportarea și îți spunem ce am decis.')).toBeTruthy();
  });
});

describe('SOS', () => {
  it('calls 112 and shows the address and GPS position', async () => {
    const call = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<TaskScreen />);
    await fireEvent.press(await screen.findByText('🆘 SOS 112'));
    expect(call).toHaveBeenCalledWith('tel:112');
    expect(await screen.findByText('GPS: 44.42680, 26.10250')).toBeTruthy();
    expect(screen.getByText('Spune la 112: Str. Y 2, Sector 3, București')).toBeTruthy();
    expect(screen.getByText('Trimite locația unui apropiat')).toBeTruthy();
  });
});

describe('Anulare', () => {
  it('lets the client cancel an open task after confirming', async () => {
    mockTask = { ...task, status: 'open', provider_id: null };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1].onPress?.());
    await render(<TaskScreen />);
    await fireEvent.press(await screen.findByText('Anulează task-ul'));
    expect(alert).toHaveBeenCalled();
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('cancel_task', { p_task: 't1' }));
    expect(await screen.findByText('Am anulat task-ul.')).toBeTruthy();
  });
});

describe('Anulare după acceptare', () => {
  it('the client cancels an accepted task through cancel-accepted', async () => {
    mockTask = { ...task, scheduled_at: new Date(Date.now() + 2 * 86400_000).toISOString() };
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1].onPress?.());
    await render(<TaskScreen />);
    await fireEvent.press(await screen.findByText('Anulează task-ul'));
    await waitFor(() => expect(mockCallFn).toHaveBeenCalledWith('cancel-accepted', { taskId: 't1' }));
  });
});

describe('Anulare sub 12h', () => {
  it('shows the chat hint instead of a button that would fail', async () => {
    mockTask = { ...task, scheduled_at: new Date(Date.now() + 3600_000).toISOString() };
    await render(<TaskScreen />);
    expect(await screen.findByText('Mai sunt sub 12 ore: dacă nu mai ai nevoie, vorbește cu prestatorul în chat.')).toBeTruthy();
    expect(screen.queryByText('Anulează task-ul')).toBeNull();
  });
});

describe('Repetă', () => {
  it('reposts a paid task to the same provider, prefilled', async () => {
    mockTask = { ...task, status: 'paid_out' };
    await render(<TaskScreen />);
    await fireEvent.press(await screen.findByText('Repetă cu Ion I.'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/new', params: {
      category: 'assembly', description: 'Montez un dulap', address: 'Str. Y 2', provider: 'p1' } });
  });
});

describe('Admin: dispute', () => {
  beforeEach(() => { mockTask = { ...task, status: 'disputed' }; });

  it('refuses without reasons, then sends a partial refund', async () => {
    await render(<ResolveDispute />);
    await fireEvent.press(await screen.findByLabelText('Rambursare parțială'));
    await fireEvent.changeText(screen.getByLabelText('Cât returnezi clientului din manoperă (lei)'), '10');
    expect(screen.getByText('Clientul primește înapoi: 10,80 lei')).toBeTruthy();
    expect(screen.getByText('Prestatorul primește: 20 lei')).toBeTruthy();

    await fireEvent.press(screen.getByText('Aplică decizia'));
    expect(screen.getByText('Scrie motivarea (minim 10 caractere). O primesc amândoi.')).toBeTruthy();
    expect(mockCallFn).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Motivarea (o primesc clientul și prestatorul)'), 'Un raft lipsă, se vede în poze.');
    await fireEvent.press(screen.getByText('Aplică decizia'));
    await waitFor(() => expect(mockCallFn).toHaveBeenCalledWith('resolve-dispute',
      { taskId: 't1', outcome: 'partial', note: 'Un raft lipsă, se vede în poze.', refundBani: 1000 }));
    expect(mockBack).toHaveBeenCalled();
  });
});
