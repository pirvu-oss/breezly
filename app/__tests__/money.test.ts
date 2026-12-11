import { feeFor, holdAmount, validateTask } from '@/lib/money';

it('app uses the shared money module', () => {
  expect(feeFor(3000)).toBe(240);
  expect(holdAmount({ laborBani: 3000, budgetBani: 20000 })).toBe(23240);
  const now = new Date();
  expect(validateTask({ laborBani: 1000, budgetBani: 0, categoryRequiresReceipt: false, scheduledAt: now, now })).toBe('Manopera minimă este 20 lei.');
});
