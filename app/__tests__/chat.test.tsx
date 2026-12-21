import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

let mockStatus = 'accepted';
let mockClient = 'c1';
let mockProvider = 'p1';
let mockMsgs: unknown[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'c1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({
      data: { status: mockStatus, client_id: mockClient, provider_id: mockProvider, description: 'Montez un dulap' } }) }) }) }),
    rpc: () => Promise.resolve({ data: 'Ion I.' }),
  },
}));
const mockSendText = jest.fn((..._a: unknown[]) => Promise.resolve());
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/chat', () => ({
  CHAT_WRITABLE: ['needs_client_auth', 'accepted', 'done', 'disputed'],
  ISSUES: ['Șchiopătează / îl doare piciorul'],
  loadMessages: () => Promise.resolve([{ id: 1, task_id: 't1', sender_id: 'p1', body: 'Ajung la 18', image_path: null, created_at: '' }, ...mockMsgs]),
  onNewMessage: () => () => {},
  sendText: (...a: unknown[]) => mockSendText(...a),
  sendPhoto: jest.fn(),
  photoUrl: () => Promise.resolve(null),
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({ taskId: 't1' }) }));
jest.mock('expo-image-picker', () => ({}));

import Chat from '@/app/chat/[taskId]';

beforeEach(() => { jest.clearAllMocks(); mockStatus = 'accepted'; mockClient = 'c1'; mockProvider = 'p1'; mockMsgs = []; });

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

describe('quick actions', () => {
  it('lets the owner ask for a photo and ask if all is well', async () => {
    await render(<Chat />);
    await fireEvent.press(await screen.findByText('📸 Cere o poză'));
    await waitFor(() => expect(mockSendText).toHaveBeenCalledWith('t1', 'c1', 'Îmi trimiți o poză?', 'photo_request'));
    await fireEvent.press(screen.getByText('Totul ok?'));
    await waitFor(() => expect(mockSendText).toHaveBeenCalledWith('t1', 'c1', 'E totul în regulă?', 'ok_check'));
    expect(screen.queryByText('⚠️ Problemă')).toBeNull();
  });

  it('lets the walker report a problem in two taps, and answer "all ok" in one', async () => {
    mockClient = 'x1'; mockProvider = 'c1';
    mockMsgs = [{ id: 2, task_id: 't1', sender_id: 'x1', body: 'E totul în regulă?', image_path: null, created_at: '', kind: 'ok_check' }];
    await render(<Chat />);
    expect(await screen.findByText('Ion I. întreabă dacă e totul ok.')).toBeTruthy();
    await fireEvent.press(screen.getByText('⚠️ Problemă'));
    await fireEvent.press(screen.getByText('Șchiopătează / îl doare piciorul'));
    await waitFor(() => expect(mockSendText).toHaveBeenCalledWith('t1', 'c1', 'Șchiopătează / îl doare piciorul', 'issue'));
    expect(screen.queryByText('📸 Cere o poză')).toBeNull();
  });

  it('shows a reported problem highlighted to the owner', async () => {
    mockMsgs = [{ id: 3, task_id: 't1', sender_id: 'p1', body: 'A mâncat ceva de pe jos', image_path: null, created_at: '', kind: 'issue' }];
    await render(<Chat />);
    expect(await screen.findByText('⚠️ Problemă')).toBeTruthy();
    expect(screen.getByText('A mâncat ceva de pe jos')).toBeTruthy();
  });
});
