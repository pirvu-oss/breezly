import type { TaskRow } from '@/components/TaskCard';

// Romanian without diacritics, lower case, so "curatenie" finds "Curățenie".
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(t: TaskRow, q: string, cat: string | null) {
  if (cat && t.category_id !== cat) return false;
  const words = fold(q).split(/\s+/).filter(Boolean);
  const hay = fold(`${t.description} ${t.address} ${t.categories?.name_ro ?? ''}`);
  return words.every((w) => hay.includes(w));
}
