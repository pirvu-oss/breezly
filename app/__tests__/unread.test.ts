jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { lastRead, markRead } from '@/lib/unread';

it('remembers the highest message id seen, never going back', async () => {
  expect(await lastRead('t1')).toBe(0);
  await markRead('t1', 7);
  await markRead('t1', 3);
  expect(await lastRead('t1')).toBe(7);
  expect(await lastRead('t2')).toBe(0);
});
