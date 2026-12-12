import { fireEvent, render, screen } from '@testing-library/react-native';

const tasks = [
  { id: 't1', client_id: 'other', provider_id: null, category_id: 'pets', description: 'Plimbat Rex', address: 'x',
    scheduled_at: '2026-12-13T10:00:00Z', labor_bani: 4000, budget_bani: 0, fee_bani: 320, receipt_bani: null, status: 'open',
    done_at: null, categories: { name_ro: 'Plimbări animale & Pet care' } },
  { id: 't2', client_id: 'me', provider_id: null, category_id: 'assembly', description: 'Montat suport TV', address: 'x',
    scheduled_at: '2026-12-13T18:30:00Z', labor_bani: 9000, budget_bani: 0, fee_bani: 720, receipt_bani: null, status: 'open',
    done_at: null, categories: { name_ro: 'Montaj & Mici reparații' } },
];
const cats = [{ id: 'shopping', name_ro: 'Cumpărături & Comisioane' }, { id: 'pets', name_ro: 'Plimbări animale & Pet care' }];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'me' } } }) },
    from: (t: string) => t === 'tasks'
      ? { select: () => ({ not: () => ({ order: () => ({ limit: () => Promise.resolve({ data: tasks, error: null }) }) }) }) }
      : t === 'categories'
        ? { select: () => ({ eq: () => Promise.resolve({ data: cats }) }) }
        : { select: () => ({ single: () => Promise.resolve({ data: { full_name: 'Maria Ionescu' } }) }) },
  },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { router: { push: (u: string) => mockPush(u) }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import Home from '@/app/(tabs)/index';
import { initials } from '@/components/ui';

it('counts open tasks nearby, shows my initials and opens posting with the tapped category', async () => {
  await render(<Home />);
  expect(await screen.findByText('1 task deschis lângă tine')).toBeTruthy();
  expect(screen.getByText('MI')).toBeTruthy();
  expect(screen.getByText('Plimbat Rex')).toBeTruthy();
  expect(screen.getByText('Montat suport TV')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cumpărături & Comisioane'));
  expect(mockPush).toHaveBeenCalledWith('/task/new?category=shopping');
});

it('makes initials from a name', () => {
  expect(initials('Maria Ionescu')).toBe('MI');
  expect(initials('Ion I.')).toBe('II');
  expect(initials('  ')).toBe('?');
});
