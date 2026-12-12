const mockRpc = jest.fn((_n: string, _a: unknown) => Promise.resolve({ error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (n: string, a: unknown) => mockRpc(n, a) } }));
const mockPerm = jest.fn();
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockPerm(),
  requestPermissionsAsync: () => mockPerm(),
  getExpoPushTokenAsync: () => Promise.resolve({ data: 'ExponentPushToken[x]' }),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { HIGH: 4 },
}));

import { registerForPush } from '@/lib/push';

beforeEach(() => jest.clearAllMocks());

it('saves the token when notifications are allowed', async () => {
  mockPerm.mockResolvedValue({ granted: true });
  await registerForPush();
  expect(mockRpc).toHaveBeenCalledWith('register_push_token', { p_token: 'ExponentPushToken[x]' });
});

it('does nothing when the user says no', async () => {
  mockPerm.mockResolvedValue({ granted: false });
  await registerForPush();
  expect(mockRpc).not.toHaveBeenCalled();
});
