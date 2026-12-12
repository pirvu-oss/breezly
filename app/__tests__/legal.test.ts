import { LEGAL_DOCS } from '@/lib/legal';

const doc = (slug: string) => LEGAL_DOCS.find((d) => d.slug === slug)!.body;

describe('legal texts match the app', () => {
  it.each(LEGAL_DOCS.map((d) => [d.slug, d.body]))('%s has no offers, 4% fee or passwords', (_slug, body) => {
    expect(body).not.toMatch(/Ofert|4%|Taxa de Procesare|Comisionul de Platformă|parolă \(|Sign in with/);
  });

  it('terms state the 8% client fee on labour, 12h free cancellation and the 300 lei shopping cap', () => {
    const t = doc('termeni');
    expect(t).toContain('Comisionul Beezly de 8%');
    expect(t).toContain('cu cel puțin 12 ore înainte');
    expect(t).toContain('30% din Prețul Sarcinii');
    expect(t).toContain('de cel mult 300 lei');
    expect(t).toContain('Taskerul nu plătește comision');
  });

  it('every document starts with a title', () => {
    for (const d of LEGAL_DOCS) expect(d.body.startsWith('# ')).toBe(true);
  });
});
