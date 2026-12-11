/** Normalises a Romanian phone to +40 followed by 9 digits, or null if invalid. */
export function normalizeRoPhone(input: string): string | null {
  const d = input.replace(/[\s().-]/g, '');
  const m = d.match(/^(?:\+40|0040|0)?(\d{9})$/);
  return m ? '+40' + m[1] : null;
}
