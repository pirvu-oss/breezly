/** One CSV field: quoted when it holds a comma, quote or line break. */
const field = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(field).join(',')).join('\n');

/** Bani → "1234.50": a plain number any spreadsheet reads. */
const leiNum = (bani: number) => (bani / 100).toFixed(2);

export type Dac7Row = {
  provider_id: string; legal_name: string; cnp: string; address: string; birth_date: string;
  tasks_paid: number; income_bani: number; fees_bani: number;
};

export const dac7Csv = (rows: Dac7Row[]) => toCsv([
  ['id_prestator', 'nume_legal', 'cnp', 'adresa', 'data_nasterii', 'task_uri_platite', 'venit_lei', 'comision_beezly_lei'],
  ...rows.map((r) => [r.provider_id, r.legal_name, r.cnp, r.address, r.birth_date, r.tasks_paid, leiNum(r.income_bani), leiNum(r.fees_bani)]),
]);
