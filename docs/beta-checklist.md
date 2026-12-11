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
- [ ] Adminul îl verifică după apelul video: `update profiles set id_verified = true where phone = '40700000002';`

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
  sum(amount_bani) filter (where kind = 'capture')
    = coalesce(sum(amount_bani) filter (where kind in ('fee', 'receipt_transfer', 'labor_transfer')), 0) as ok
from ledger_entries group by task_id;
```

## 3. Cazurile grele
- [ ] Doi prestatori apasă Accept în același timp → unul primește task-ul, celălalt vede „Task-ul a fost luat”
- [ ] Card cu 3D Secure `4000 0025 0000 3155` → task-ul intră în „Așteaptă confirmarea plății”; clientul apasă Confirmă plata → Acceptat
- [ ] Același card, clientul nu confirmă 2h → task-ul redevine Deschis (sau rulează `release-due` manual după ce schimbi `accepted_at`)
- [ ] Card refuzat `4000 0000 0000 0002` (salvat cu succes, refuzat la blocare: `4000 0000 0000 0341`) → „Plata clientului a eșuat”, task-ul rămâne deschis
- [ ] Bon peste buget → „Suma de pe bon depășește bugetul.”, nimic încasat
- [ ] Reclamație în 48h → nimic transferat la rularea `release-due`
- [ ] Fără „Am primit”: după 30 min pleacă bonul, după 48h manopera (poți muta `done_at` în trecut ca să nu aștepți)
