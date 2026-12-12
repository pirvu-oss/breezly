import confidentialitate from './confidentialitate';
import cookies from './cookies';
import moderare from './moderare';
import stergere from './stergere';
import termeni from './termeni';

// Bump when a text changes: users re-accept Terms, new tasks store the new withdrawal version.
export const TERMS_VERSION = '1.0';
export const WITHDRAWAL_VERSION = 'B2-1.0';

export const LEGAL_DOCS = [
  { slug: 'termeni', title: 'Termeni și condiții', body: termeni },
  { slug: 'confidentialitate', title: 'Politica de confidențialitate', body: confidentialitate },
  { slug: 'cookies', title: 'Politica de cookies', body: cookies },
  { slug: 'moderare', title: 'Moderare și raportarea abuzurilor', body: moderare },
  { slug: 'stergere', title: 'Ștergere cont și date', body: stergere },
] as const;

export const TERMS_TEXT =
  'Am cel puțin 18 ani, am citit și accept Termenii și Condițiile și am luat la cunoștință Politica de confidențialitate.';

// T&C art. 26.7: separate box, required by art. 1203 Cod civil.
export const UNUSUAL_CLAUSES_TEXT =
  'Accept în mod expres, în sensul art. 1203 Cod civil, clauzele privind: limitarea răspunderii Beezly (Capitolul 18), ' +
  'mandatul privind Fondurile Blocate și eliberarea automată după 48 de ore (art. 9.3 și 10.3), natura deciziei în ' +
  'Dispute (art. 12.6), penalitățile de anulare (Capitolul 11), dreptul Beezly de a suspenda sau închide Contul ' +
  '(Capitolul 21), reținerea plăților (art. 6.7 și 9.8) și dreptul de a modifica Termenii (Capitolul 4).';

// Varianta B.2 (Tasker persoană fizică), T&C art. 13.3. Text changes need a new WITHDRAWAL_VERSION.
export const WITHDRAWAL_TEXT =
  'Solicit ca Beezly să înceapă imediat serviciile platformei (procesarea plății și protecția fondurilor) pentru această ' +
  'Sarcină, înainte de expirarea termenului de retragere de 14 zile. Am luat la cunoștință că îmi pierd dreptul de ' +
  'retragere pentru comisionul Beezly după ce Sarcina a fost finalizată și plata eliberată. Am înțeles că Taskerul este ' +
  'o persoană fizică ce nu acționează ca profesionist, astfel încât legislația privind protecția consumatorilor nu se ' +
  'aplică contractului meu cu acesta.';
