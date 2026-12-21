import { cnpBirth, validCnp } from '@/lib/cnp';

it('accepts a CNP with the right control digit and rejects typos', () => {
  expect(validCnp('1960529460012')).toBe(true);
  expect(validCnp('1960529460013')).toBe(false);
  expect(validCnp('196052946001')).toBe(false);
  expect(validCnp('0960529460012')).toBe(false);
});

it('reads the birth date from a CNP', () => {
  expect(cnpBirth('1960529460012')).toBe('1996-05-29');
  expect(cnpBirth('5010203460012')).toBe('2001-02-03');
  expect(cnpBirth('7960529460012')).toBeNull();
});
