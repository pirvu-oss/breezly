import type { TaskRow } from '@/components/TaskCard';
import { matches } from '@/lib/search';

const t = { description: 'Montez o etajeră', address: 'Bd. Nicolae Grigorescu 10', category_id: 'assembly', categories: { name_ro: 'Montaj & Mici reparații' } } as TaskRow;

it('matches every word, ignoring case and diacritics', () => {
  expect(matches(t, 'ETAJERA grigorescu', null)).toBe(true);
  expect(matches(t, 'reparatii', null)).toBe(true);
  expect(matches(t, 'etajeră farmacie', null)).toBe(false);
  expect(matches(t, '', null)).toBe(true);
});

it('filters by category', () => {
  expect(matches(t, '', 'assembly')).toBe(true);
  expect(matches(t, '', 'pets')).toBe(false);
});
