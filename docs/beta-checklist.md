# Beezly beta: verificare manuală în Stripe Test mode

Testele automate acoperă toată logica de bani pe date false (fără rețea). Pașii de aici confirmă că totul merge și cu Supabase și Stripe adevărate (în Test mode). Fă-i o dată înainte de beta și după orice schimbare la plăți.

Conturi de test (OTP-ul e mereu `123456` local): client `0700000001`, prestator `0700000002`, admin `0700000003`.

## 0. Pregătire
- [ ] `supabase start` și `supabase test db` → toate testele trec (pe Postgres-ul real Supabase, nu doar pe shim)
- [ ] `stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook` rulează; secretul `whsec_…` e în `supabase/functions/.env`
- [ ] `supabase functions serve` rulează; aplicația pornește pe telefon (development build, vezi README)

## 1. Prestatorul
- [ ] Prestatorul: Profil → Devino prestator → date fiscale → onboarding Stripe cu datele de test (IBAN `RO49AAAA1B31007593840000`, telefon `000 000 0000`, cod SMS `000000`)
- [ ] În `profiles`: `payouts_enabled = true` a venit prin webhook
- [ ] Supabase (proiectul real) → Authentication → Providers → Email: **Enable** pornit, **Confirm email** oprit (în beta nu cerem confirmarea pe email)
- [ ] Supabase → Authentication → URL Configuration → Redirect URLs: adaugă `beezly://**` (și `exp://**` pentru Expo Go)
- [ ] Google: Google Cloud Console → APIs & Services → Credentials → OAuth client „Web application”, redirect `https://<proiect>.supabase.co/auth/v1/callback`; ID + secret în Supabase → Providers → Google
- [ ] Apple: developer.apple.com → Identifiers → Services ID cu „Sign in with Apple”, același callback; cheie .p8 → Supabase → Providers → Apple (generează secretul acolo)
- [ ] Facebook: developers.facebook.com → aplicație nouă „Facebook Login”, același callback; App ID + secret în Supabase → Providers → Facebook
- [ ] Pe telefon: „Continuă cu Google / Apple / Facebook” deschide browserul, alegi contul, revii în aplicație la „Regulile roiului”
- [ ] Cont nou cu email + telefon + parolă: intră direct la „Regulile roiului”; după bife ajungi pe Acasă; ieși și intri din nou cu email + parolă
- [ ] La pornirea aplicației: albina zboară prin fagure și se așază, apoi apare ecranul; o atingere o sare
- [ ] O singură dată: `update profiles set is_admin = true where id = (select id from auth.users where email = 'adresa-ta@exemplu.ro');` (sau `where phone = '+40700000003'` pentru cont creat cu email, `'40700000003'` pentru cont prin SMS)
- [ ] Adminul (Profil → Panou admin → Prestatori) bifează „Identitate verificată” după apelul video → prestatorul primește „Ești verificat”

## 2. Fluxul de bani (Cumpărături)
- [ ] Clientul postează: Cumpărături, manoperă 30 lei, buget 200 lei, card `4242 4242 4242 4242`
- [ ] Prestatorul vede task-ul în „Lângă tine acum” și apasă Accept → în Stripe Dashboard: PaymentIntent **232,40 lei**, „Uncaptured”
- [ ] Prestatorul: Gata, poză bon, suma 187,50 → Stripe: **219,90 lei** capturat, restul eliberat
- [ ] Clientul: Am primit → Stripe: două transferuri către contul prestatorului, **187,50** și **30,00 lei**
- [ ] Evidența se închide (rezultat `ok = true`):

```sql
select task_id,
  sum(amount_bani) filter (where kind = 'capture') as capture,
  sum(amount_bani) filter (where kind = 'fee') as fee,
  sum(amount_bani) filter (where kind = 'receipt_transfer') as receipt,
  sum(amount_bani) filter (where kind = 'labor_transfer') as labor,
  sum(amount_bani) filter (where kind = 'refund') as refund,
  sum(amount_bani) filter (where kind = 'capture')
    = coalesce(sum(amount_bani) filter (where kind in ('fee', 'receipt_transfer', 'labor_transfer', 'refund')), 0) as ok
from ledger_entries group by task_id;
```

## 3. Cazurile grele
- [ ] Doi prestatori apasă Accept în același timp → unul primește task-ul, celălalt vede „Task-ul a fost luat”
- [ ] Card cu 3D Secure la plăți off-session `4000 0027 6000 3184` → task-ul intră în „Așteaptă confirmarea plății”; clientul apasă Confirmă plata → Acceptat
- [ ] Același card, clientul nu confirmă 2h → task-ul redevine Deschis (sau rulează `release-due` manual după ce schimbi `accepted_at`)
- [ ] Card care se salvează dar e refuzat la blocare `4000 0000 0000 0341` → „Plata clientului a eșuat”, task-ul rămâne deschis
- [ ] Bon peste buget → „Suma de pe bon depășește bugetul.”, nimic încasat
- [ ] Reclamație în 48h → nimic transferat la rularea `release-due`
- [ ] Fără „Am primit”: după 30 min pleacă bonul, după 48h manopera (poți muta `done_at` în trecut ca să nu aștepți)

## 4. Încredere: recenzii, chat, notificări
- [ ] La prima intrare, telefonul cere voie pentru notificări; în `push_tokens` apare un rând
- [ ] Clientul postează un task → prestatorul primește „Task nou în Sector 3”; apăsat, deschide task-ul
- [ ] Prestatorul acceptă → clientul primește „Task acceptat”; pe task apare numele prestatorului și butonul Mesaje
- [ ] Chat: text în ambele sensuri, apare live fără refresh; o poză se vede la celălalt; celălalt primește „Mesaj nou de la …” fără textul mesajului
- [ ] Cât e Acceptat: „Distribuie task-ul” deschide meniul de share; „SOS 112” deschide apelul
- [ ] Gata → clientul primește „Task gata”; după plată prestatorul primește „Bani primiți”
- [ ] După Gata, amândoi văd formularul de notă; după trimitere dispare; a doua oară nu se poate
- [ ] Profilul public (apasă pe nume): nota, task-urile, insignele, recenziile; nu apare telefonul
- [ ] După Plătit, chatul se citește dar nu se mai scrie („Conversația s-a încheiat.”)

## 5. Admin, reclamații, raportări, DAC7
- [ ] Reclamație cu 2 poze pe un task de Cumpărături (manoperă 30, bon 187,50) înainte să plece bonul → adminul vede pozele, bonul și conversația
- [ ] **Rambursare parțială** 10 lei → Stripe: refund **10,80 lei**, transferuri **187,50** și **20,00 lei**; amândoi primesc „Reclamația a fost rezolvată” cu motivarea; interogarea de evidență de mai sus dă `ok = true`
- [ ] Altă reclamație, **rambursare totală** înainte să plece bonul → refund **219,90 lei**, niciun transfer, task „Rambursat”
- [ ] Altă reclamație, **plată integrală** → transferurile pleacă, task „Plătit”
- [ ] Apasă „Aplică decizia” de două ori repede → un singur refund în Stripe
- [ ] Raportează: o recenzie (din profilul public), un mesaj (apăsare lungă în chat), un profil, un task → apar în Panou admin → Raportări
- [ ] „Ascunde recenzia” → dispare din profil și din notă; autorul și cel care a raportat primesc notificare
- [ ] „Suspendă autorul” → la următoarea deschidere vede „Cont suspendat” cu motivul; nu mai vede task-uri, nu mai scrie în chat
- [ ] Ridică suspendarea din SQL (vezi README) → intră din nou
- [ ] Check-in: prestatorul apasă „Am ajuns” cu cel mult 2h înainte → poză → clientul primește „Prestatorul a ajuns” și vede poza; pe profilul public apare „% la timp”
- [ ] Cere ajutor: clientul deschide profilul prestatorului → „Cere ajutor de la …” → postează; doar acel prestator primește notificarea și vede task-ul; alt prestator îl vede abia după 2h (poți muta `created_at` în trecut)
- [ ] SOS: se deschide apelul la 112 și pe ecran apar adresa și coordonatele GPS; „Trimite locația unui apropiat” deschide share cu link Google Maps
- [ ] DAC7: Panou admin → DAC7 → anul și trimestrul curent → CSV-ul are prestatorul cu venitul = manopera plătită (fără bon)
- [ ] Profil → Descarcă datele mele → JSON cu profilul, task-urile, mesajele, recenziile

## 6. Adăugate pe 21.12
- [ ] `supabase db push` pe proiectul real → în Acasă apar cele 8 categorii (înainte erau doar în seed)
- [ ] Postează un task și apasă „Folosește locația mea” → strada și numărul se completează
- [ ] Caută: „etajera” (fără diacritice) găsește „etajeră”; filtrul pe categorie merge
- [ ] Task deschis → clientul apasă „Anulează task-ul” → Anulat; „Postează din nou” deschide postarea cu aceeași categorie
- [ ] Task acceptat, cu mai mult de 12h înainte → clientul anulează → în Stripe PaymentIntent-ul e „Canceled”; prestatorul primește „Task anulat”
- [ ] Task acceptat → prestatorul apasă „Renunț la task” → task-ul redevine Deschis, PI anulat, clientul primește „Task-ul e din nou public”
- [ ] Sub 12h, clientul nu poate anula (mesaj: „Vorbește cu prestatorul în chat”); după check-in nimeni nu poate anula
- [ ] Task deschis cu ora trecută de peste 1h → în max. 5 min devine Expirat; clientul primește „Task expirat”
- [ ] Al 11-lea task deschis al aceluiași client e refuzat
- [ ] Profil → cardul 🍯 Miere arată punctele după un task Plătit
- [ ] Pe un task, apasă adresa → se deschide Google Maps
