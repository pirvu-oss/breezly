# Beezly v1 — Plan 6: cont cu email, telefon și parolă + animația de intrare

*12 decembrie 2026. Cerut de fondator: „să generez un cont pe bază de email, număr și parolă și la început
să fie o animație cu o albină prin mijloc”.*

## Ce alegem
- **Supabase Auth, email + parolă** (`signUp` / `signInWithPassword`). Nu alt sistem.
- **Fără confirmare pe email în beta.** Contul intră direct după creare, ca beta-ul să nu se blocheze
  în emailuri (serverul de email implicit Supabase trimite doar câteva pe oră). Local e deja
  `enable_confirmations: false`; pe proiectul Supabase real trebuie oprit „Confirm email”
  (Authentication → Providers → Email). Pus în `docs/beta-checklist.md`.
- **Telefonul** se cere la creare (format +40), se salvează în profil, dar **nu e verificat prin SMS**.
  De aceea insigna „telefon” apare doar pentru cei care au intrat cu cod SMS (telefon verificat),
  nu pentru orice număr scris de mână.
- **Parola**: minim 8 caractere, scrisă de două ori.
- **Bifele legale rămân** pe ecranul „Regulile roiului”, imediat după creare, cu acordul versionat
  (`consents`, `TERMS_VERSION`), exact ca înainte. Nu intri în aplicație fără ele.
- **Intrarea cu cod SMS rămâne** ca a doua opțiune, mică, pe același ecran.

## Pași
1. Ecranul de intrare cu două file: „Intră” (email + parolă) și „Cont nou” (email, telefon, parolă,
   confirmare parolă). Validare în aplicație înainte de Supabase.
2. Migrare: profilul nou ia telefonul din datele de creare (doar dacă e +40 și 9 cifre); insigna
   „telefon” se calculează din telefonul verificat al contului.
3. Animație de intrare (`BeeIntro`): fundal crem, câteva hexagoane de fagure care apar pe rând,
   albina zboară în buclă prin mijloc, se așază pe hexagonul-marcă, apare „beezly”, apoi totul se
   estompează (~2,4 s). Se poate sări cu o atingere; cine are „Reduce mișcarea” pornit o vede statică, scurt.
4. Teste: creare cont (validări + apel corect), intrare cu parolă, animația se termină singură.

## Nu facem acum
- „Am uitat parola” (cere email trimis + link înapoi în aplicație; vine după ce avem un SMTP propriu).
- Verificarea prin SMS a telefonului scris la creare.
