import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

let mockStatus = 'accepted';
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'c1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({
      data: { status: mockStatus, client_id: 'c1', provider_id: 'p1', description: 'Montez un dulap' } }) }) }) }),
    rpc: () => Promise.resolve({ data: 'Ion I.' }),
  },
}));
const mockSendText = jest.fn((_t: string, _m: string, _b: string) => Promise.resolve());
jest.mock('@/lib/chat', () => ({
  CHAT_WRITABLE: ['needs_client_auth', 'accepted', 'done', 'disputed'],
  loadMessages: () => Promise.resolve([{ id: 1, task_id: 't1', sender_id: 'p1', body: 'Ajung la 18', image_path: null, created_at: '' }]),
  onNewMessage: () => () => {},
  sendText: (t: string, m: string, b: string) => mockSendText(t, m, b),
  sendPhoto: jest.fn(),
  photoUrl: () => Promise.resolve(null),
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({ taskId: 't1' }) }));
jest.mock('expo-image-picker', () => ({}));

import Chat from '@/app/chat/[taskId]';

beforeEach(() => { jest.clearAllMocks(); mockStatus = 'accepted'; });

it('shows messages and sends a trimmed text', async () => {
  await render(<Chat />);
  expect(await screen.findByText('Ajung la 18')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Mesaj'), '  Perfect, vă aștept  ');
  await fireEvent.press(screen.getByLabelText('Trimite'));
  await waitFor(() => expect(mockSendText).toHaveBeenCalledWith('t1', 'c1', 'Perfect, vă aștept'));
});

it('does not send an empty message', async () => {
  await render(<Chat />);
  await screen.findByText('Ajung la 18');
  await fireEvent.changeText(screen.getByLabelText('Mesaj'), '   ');
  await fireEvent.press(screen.getByLabelText('Trimite'));
  expect(mockSendText).not.toHaveBeenCalled();
});

it('is read-only after payout', async () => {
  mockStatus = 'paid_out';
  await render(<Chat />);
  expect(await screen.findByText('Conversația s-a încheiat.')).toBeTruthy();
  expect(screen.queryByLabelText('Mesaj')).toBeNull();
});
