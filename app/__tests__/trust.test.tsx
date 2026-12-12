import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn((_r: Record<string, unknown>) => Promise.resolve({ error: null as null | { code: string } }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'me' } } }) },
    from: () => ({ insert: (r: Record<string, unknown>) => mockInsert(r) }),
    rpc: () => Promise.resolve({ data: {
      id: 'p1', name: 'Ion I.', member_since: '2026-12-01T00:00:00Z', is_provider: true, rating: 4.8, reviews_count: 12,
      tasks_done: 11, on_time_pct: 92, can_request: true, badges: ['telefon', 'identitate', 'albina_harnica'],
      reviews: [{ task_id: 't1', author_id: 'a1', stars: 5, body: 'Punctual și atent', created_at: '2026-12-10T00:00:00Z', author_name: 'Ana P.' }],
    } }),
  },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({ id: 'p1' }), router: { push: (u: string) => mockPush(u) } }));

import UserProfile from '@/app/user/[id]';
import { ReviewForm } from '@/components/ReviewForm';

beforeEach(() => jest.clearAllMocks());

describe('ReviewForm', () => {
  it('needs stars, then saves the review', async () => {
    const onDone = jest.fn();
    await render(<ReviewForm taskId="t1" me="c1" otherName="Ion I." onDone={onDone} />);
    await fireEvent.press(screen.getByText('Trimite nota'));
    expect(mockInsert).not.toHaveBeenCalled();
    expect(screen.getByText('Alege câte stele.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('4 stele'));
    await fireEvent.changeText(screen.getByLabelText('Câteva cuvinte (opțional)'), ' A venit la timp ');
    await fireEvent.press(screen.getByText('Trimite nota'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockInsert).toHaveBeenCalledWith({ task_id: 't1', author_id: 'c1', stars: 4, body: 'A venit la timp' });
  });

  it('says so when already rated', async () => {
    mockInsert.mockResolvedValueOnce({ error: { code: '23505' } });
    await render(<ReviewForm taskId="t1" me="c1" otherName="Ion I." onDone={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('5 stele'));
    await fireEvent.press(screen.getByText('Trimite nota'));
    expect(await screen.findByText('Ai notat deja.')).toBeTruthy();
  });
});

describe('Public profile', () => {
  it('shows rating, badges and reviews', async () => {
    await render(<UserProfile />);
    expect(await screen.findByText('4,8')).toBeTruthy();
    expect(screen.getByText('12 recenzii')).toBeTruthy();
    expect(screen.getByText('🐝 Albină harnică')).toBeTruthy();
    expect(screen.getByText('🪪 Identitate verificată')).toBeTruthy();
    expect(screen.getByText('Punctual și atent')).toBeTruthy();
  });

  it('shows % on time and asks this provider for help', async () => {
    await render(<UserProfile />);
    expect(await screen.findByText('92%')).toBeTruthy();
    expect(screen.getByText('la timp')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Cere ajutor de la Ion I.'));
    expect(mockPush).toHaveBeenCalledWith('/task/new?provider=p1');
  });
});
