# Beezly v1 — Plan 7: intrare cu Google, Apple și Facebook

*12 decembrie 2026. Cerut de fondator: „să te poți loga și prin mail/google/facebook/apple id”.*

- Emailul există deja (plan 6: email + parolă).
- Google, Apple, Facebook: **Supabase Auth OAuth**, același cod pentru toate trei. Aplicația deschide
  browserul sistemului (`expo-web-browser`), omul alege contul, Supabase trimite înapoi la
  `beezly://auth` cu sesiunea, aplicația o păstrează. Fără pachete noi.
- Un cont nou intrat așa trece tot prin „Regulile roiului” (bifele + acordul versionat), ca orice cont.
- Telefonul nu vine de la Google/Apple/Facebook, deci profilul rămâne fără telefon.
- Pe iPhone, Apple cere „Sign in with Apple” dacă oferi Google/Facebook (regula App Store 4.8). Butonul
  „Continuă cu Apple” o acoperă.

## Ce trebuie făcut în afara codului (fondatorul, o dată)
Pași în `docs/beta-checklist.md`: chei OAuth la Google, Apple, Meta, puse în Supabase → Authentication →
Providers, și `beezly://**` în Redirect URLs.

## Nu facem acum
- Fereastra nativă Apple / Google (fără browser). Merge și prin browser; o facem la lansare dacă vrem.
- Legarea a două metode de intrare la același cont (Supabase leagă singur conturile cu același email verificat).
