const W = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];

/** Romanian CNP: 13 digits whose last one is the control digit (catches typos before DAC7 reports go to ANAF). */
export function validCnp(cnp: string): boolean {
  if (!/^[1-9]\d{12}$/.test(cnp)) return false;
  const r = W.reduce((s, w, i) => s + w * +cnp[i], 0) % 11;
  return (r === 10 ? 1 : r) === +cnp[12];
}

/** Birth date "YYYY-MM-DD" from a CNP, or null for foreign residents (7–9), whose century the CNP doesn't say. */
export function cnpBirth(cnp: string): string | null {
  const century = ({ 1: 19, 2: 19, 3: 18, 4: 18, 5: 20, 6: 20 } as Record<string, number>)[cnp[0]];
  return century ? `${century}${cnp.slice(1, 3)}-${cnp.slice(3, 5)}-${cnp.slice(5, 7)}` : null;
}
