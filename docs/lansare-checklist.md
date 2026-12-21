# Beezly: ce mai trebuie până la lansare

*13 decembrie 2026. Ordinea e cea în care le-aș face. ✅ = gata în cod, ☐ = de făcut.*
Prețurile sunt cele publicate la data de azi; verifică-le din nou la plată.

## 1. Firma și banii (blochează tot restul)
- ☐ **SRL-ul Beezly** înființat la ONRC (contul Stripe live, contul Apple de organizație și DAC7 sunt pe firmă).
- ☐ **Avocat** pentru: modelul de intermediere (Beezly nu ține bani, Stripe da), Termenii, Politica de confidențialitate, regulile pentru prestatori (venit din activități independente, cine plătește impozitul), DAC7.
- ☐ **DAC7**: înregistrarea Beezly ca operator de platformă la ANAF; exportul trimestrial există deja în Panou admin → DAC7 ✅.
- ☐ **Stripe live**: activare cont pe SRL, apoi în cod se scoate blocajul „doar chei de test” (`supabase/functions/_shared/stripe.ts`) și se pun cheile live în Supabase.
- ☐ **Recalculat comisionul**: taxele Stripe pe task-uri mici + costul retragerilor pe IBAN pot depăși 8% din manoperă. Decizie: manoperă minimă mai mare sau taxă fixă mică.
- ☐ **Chargeback-uri**: cine plătește când un client contestă plata la bancă (azi: Beezly).
- ☐ **Protecția per task** (asigurare, ~2 lei): partener asigurător; bifa există ca „în curând”.

## 2. Identitate și încredere (KYC)
- ✅ Prestatorii trec prin onboarding-ul Stripe Connect (buletin + IBAN). În live, Stripe face verificarea automat.
- ✅ Poza de profil, verificată de admin (PR „Poză de profil verificată”).
- ☐ **Verificare automată poză + buletin** cu **Stripe Identity** (selfie comparat cu buletinul): ~1,50 $ pe verificare, primele 50 gratuite. Înlocuiește apelul video din beta.
- ☐ Decizie: cazierul rămâne opțional (insignă) sau devine obligatoriu la Pet care / Curățenie în casă.

## 3. Conturi de dezvoltator și magazine
- ☐ **Apple Developer Program**: 99 $/an. Pe SRL cere număr **D-U-N-S** și **site public funcțional pe domeniul firmei**.
- ☐ **Google Play Console**: 25 $ o singură dată, cu verificare de identitate. Cont personal = test închis cu 12 testeri timp de 14 zile înainte de publicare; cont de organizație cere D-U-N-S.
- ☐ **Facebook Login**: aplicație în Meta for Developers (gratuit), verificarea aplicației/firmei dacă Meta o cere.
- ☐ **Sign in with Apple**: obligatoriu pe iPhone dacă există Google/Facebook (Services ID + cheie .p8 în Supabase).
- ☐ **Google Login publicat**: azi e în „Testing” (max. 100 de conturi adăugate de mână); pentru „Publish app” cere pagină principală + politică de confidențialitate pe un site.
- ☐ Fișele din magazine: capturi de ecran, descriere, categorie, vârstă, „Data safety” (Google) și „Privacy nutrition labels” (Apple), motivarea locației în fundal (plimbarea live).

## 4. Site și email
- ☐ **Domeniu beezly.ro** + site simplu: ce e Beezly, Termeni, Confidențialitate, Ștergerea contului (Google cere link), contact.
- ☐ Email pe domeniu (support@beezly.ro) și **Brevo** cu SPF/DKIM pe domeniu, ca mailurile cu cod să nu ajungă în Spam.

## 5. Tehnic înainte de oameni reali
- ✅ Plimbare live, portofel, chat cu acțiuni rapide, coduri de 6 cifre, poze de profil (PR-urile din 13.12).
- ☐ `npx expo install react-native-maps expo-task-manager` + **development build** (EAS) — locația în fundal nu merge în Expo Go pe iPhone.
- ☐ **Cheie Google Maps pentru Android** (Maps SDK for Android: folosirea pe mobil e fără limită, dar cere cont de facturare în Google Cloud), pusă în `app.json`.
- ☐ **Notificări push în build-uri reale**: cheie APNs (Apple) și FCM (Google) în EAS.
- ☐ **Supabase pe plan plătit**: backup-uri zilnice, fără pauză la inactivitate. Proiect separat pentru test vs live.
- ☐ **Raportare de crash-uri** (ex. Sentry) și un panou cu erorile Edge Functions.
- ☐ Parcurs `docs/beta-checklist.md` cap-coadă în Stripe Test mode, pe ambele telefoane.
- ☐ Test de încărcare: 50 de utilizatori simultan, 10 plimbări live (punctele GPS sunt deja limitate la 1 / 10 s).

## 5b. Gata în cod pe 21.12 (branch `noapte-2026-12-21`)
- ✅ Categoriile stau într-o migrație (înainte erau doar în `seed.sql`, pe care `supabase db push` nu-l rulează: în producție n-ar fi existat nicio categorie).
- ✅ Categorii noi: Farmacie (fără rețetă, cu bon), Colete & Retururi, Stat la coadă & Acte, Plante & Casa în concediu.
- ✅ Clientul își anulează un task neacceptat; task-urile deschise expiră la 1h după oră.
- ✅ Tab-ul Caută funcționează (cuvinte fără diacritice + categorie). Adresa se poate completa din locația telefonului.
- ☐ *De verificat cu avocatul* ce se poate ridica de la farmacie în numele altcuiva (azi categoria spune „fără rețetă”).

## 6. Operare
- ☐ Cine răspunde la reclamații și raportări și în cât timp (ținta: aceeași zi).
- ☐ Ghid scurt pentru prestatori: ce e voie, ce nu, cum faci check-in și plimbarea live, cum retragi banii.
- ☐ Plan de lansare în Sector 3: primii 20 de prestatori (recrutați și verificați personal), primii 50 de clienți.
