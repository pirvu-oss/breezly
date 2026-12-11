# Beezly v1 — document de design

*11 decembrie 2026. Status: **aprobat de fondator, 11.12.2026**.*
*Marcaje: **[decis]** = hotărât de fondator. **[propunere]** = alegerea lui Claude, se poate schimba.*

## 1. De ce
Beezly e o aplicație de telefon unde oricine postează un task mic și plătit (cumpărături, montaj, curățenie, plimbat câinele), iar un vecin îl face ca să câștige un ban în plus, fără contract de muncă. În România oamenii nu au încredere în străini și în plăți online, așa că totul se sprijină pe trei lucruri: **plată protejată** (banii nu ajung la prestator până nu e gata treaba), **identitate verificată** și **recenzii**. Comisionul e mic (8%), ca prețul să nu se simtă. Numele și designul trebuie să dea „wow”: e ceva nou pentru România.

## 2. Ținte
- **Scopul v1:** un closed beta în **București, Sector 3**, cu **20 de prestatori și 50 de clienți**, care parcurg fluxul complet cu bani de test (Stripe Test mode). [decis]
- **Succes:** un client postează, plătește, primește serviciul și confirmă; prestatorul primește banii minus nimic (comisionul îl plătește clientul); fiecare leu e urmărit corect în baza de date, separat pe manoperă / bon / comision. [decis + propunere]
- **Non-goals v1:** mai multe orașe sau sectoare, plăți reale, alte categorii, abonamente, reclame, landing page de marketing (vine după).
- **Anti-goals (ar fi eșec chiar dacă „merge”):** Beezly ține bani în contul propriu fără licență; un prestator nu își primește banii sau îi primește greșit; date personale stocate în afara UE sau fără consimțământ; aplicația arată generic, nu ca în ecranele de referință.

## 3. Constrângeri
- **Bani:** Beezly nu are licență BNR, deci nu ține bani. Toate fondurile trec prin **Stripe Connect**. [decis]
- **Blocarea pe card (pre-autorizare) ține max. 7 zile** la Stripe. De aici: task-urile se programează cu cel mult 7 zile înainte, iar blocarea se face când un prestator acceptă. [decis]
- **DAC7:** platforma raportează la ANAF veniturile prestatorilor. Se colectează date fiscale la onboarding și se ține evidența pe trimestru. Suma de pe bon **nu** e venit al prestatorului. [decis]
- **GDPR:** date găzduite în UE, consimțământ la înscriere, politică de confidențialitate și termeni, export și ștergere cont la cerere. Textele legale le schițează builder-ul, dar **trebuie revizuite de un avocat** înainte de lansarea reală.
- **Design:** urmează cele 4 PNG-uri din `/mnt/project-files/` (Acasă, Postează un job, Profil de încredere, Logo): fundal crem, negru-cafeniu, galben-miere, colțuri foarte rotunjite, mascota albină, tonul „roiul de vecini”. Aplicația e în **română**. **Direcția vizuală aleasă: A · Fagure** [decis 11.12] (canvas: https://claude.ai/artifact/Fmj4YwpgrMXmg8u92JaeF8): task-urile din jur ca faguri cu preț în hero-ul întunecat, bandă de încredere sub hero, categorii 2×2 cu o celulă galbenă și una neagră, listă „Lângă tine acum”, bară de navigare neagră plutitoare, Miere în colțul de sus.

## 4. Variante considerate
| Variantă | Pro | Contra |
|---|---|---|
| **A. React Native (Expo) + Supabase + Stripe Connect** ✅ aleasă | Un cod pentru iOS și Android; Postgres în UE pentru bani și evidențe; beta prin TestFlight / Google Play testing | Conturi de developer Apple (99 $/an) și Google (25 $) |
| B. PWA (web instalabil) | Cel mai rapid, doar un link | Notificări slabe pe iPhone, nu dă senzația de aplicație |
| C. Flutter + Firebase | Nativ | Bază de date nepotrivită pentru bani și raportare |

Fondatorul a ales **A**.

## 5. Ce face aplicația

### Conturi și roluri [propunere]
- Un singur cont pentru toată lumea, cu telefon confirmat prin SMS (OTP prin Supabase Auth).
- Oricine e **client**. Devine **prestator** după ce: completează datele fiscale DAC7 (nume legal, CNP, adresă, data nașterii) și termină **onboarding-ul Stripe Connect Express** (Stripe face verificarea cu buletinul și ia IBAN-ul). Insigna „Identitate verificată”: **în beta** o bifează adminul după un apel video (Stripe Test mode nu verifică acte reale) [decis]; **la lansare** vine automat din verificarea KYC Stripe, fără intervenție umană [decis].
- Rol **admin** (fondatorul): vede task-urile, plățile și reclamațiile și le rezolvă.

### Categorii (fixe în beta) [decis]
1. **Cumpărături & Comisioane**: supermarket, farmacie, colete, acte. Singura cu bon. Plafon 300 lei pe bon.
2. **Montaj & Mici reparații**: mobilă, galerii, suport TV, prize, baterii, yale.
3. **Curățenie & Ajutor în casă**: curățenie de întreținere, călcat, mutat cutii.
4. **Plimbări animale & Pet care**: plimbat câini, hrănire la domiciliu pe termen scurt.

### Postarea unui task
Clientul alege categoria, scrie descrierea, alege când (max. **5 zile** înainte, ca blocarea de 7 zile să acopere task-ul) [propunere, nerespinsă] și unde (adresă în Sector 3), și **prețul manoperei, pe care îl stabilește el**. La Cumpărături adaugă bugetul maxim pentru produse (≤ 300 lei). Ecranul arată clar: manoperă + 8% comision (+ buget cumpărături blocat). [decis: prețul îl pune clientul, ca în ecran]

### Potrivirea [propunere]
- Task-ul apare în fluxul prestatorilor verificați din Sector 3. **Primul care acceptă îl primește.**
- Clientul poate și să ceară direct ajutor unui prestator anume, din profilul lui (butonul „Cere ajutor”). Prestatorul are 2 ore să accepte, altfel task-ul devine public.

### Banii, pas cu pas [decis]
Model Stripe [decis 11.12, după cererea „ca Vinted”]: **separate charges and transfers**, Beezly e merchant of record (singurul model în care Stripe oferă **PayPal** pentru marketplace-uri). Stripe (instituție licențiată) ține fondurile, nu Beezly. `capture_method=manual`. Clientul plătește cu **card (număr, expirare, CVC), Apple Pay, Google Pay, PayPal** prin Stripe Payment Element. Prestatorul nu plătește nimic și nu își face cont Stripe separat: introduce IBAN-ul și buletinul în aplicație (onboarding Connect încorporat), iar Stripe îi verifică automat identitatea (KYC). *De verificat cu un avocat înainte de bani reali; contul Stripe live va fi pe SRL-ul Beezly.*
0. **La postare**, clientul își salvează cardul cu un SetupIntent (3D Secure făcut atunci, cât e în aplicație). [propunere]
1. **Prestatorul acceptă** → se creează PaymentIntent off-session pe cardul salvat: `manoperă + 8% × manoperă (+ buget cumpărături)`. Banii doar se blochează. Dacă banca cere 3D Secure, clientul primește notificare și are 2 ore să confirme în aplicație; altfel acceptarea se anulează și task-ul redevine public. [propunere]
2. **Prestatorul marchează „gata”.** La Cumpărături încarcă poza bonului și suma exactă (≤ buget).
3. **Încasare (capture)** imediat la „gata”: `manoperă + 8% × manoperă (+ suma de pe bon)`. Restul blocării se eliberează automat.
4. **Fereastra de 48h** de la „gata”. Dacă clientul confirmă mai devreme, transferul pleacă imediat. [propunere] Dacă deschide reclamație în 48h, transferul se oprește.
   **Rambursarea bonului e instant** [decis]: la predare, clientul apasă „Am primit” (sau trec 30 de minute fără reclamație de la încărcarea bonului [propunere]) și suma de pe bon e transferată imediat prestatorului, cu payout instant pe card de debit unde se poate. Doar manopera așteaptă fereastra de 48h.
5. **Transfer** către contul Connect al prestatorului: `manoperă (+ bon)`, apoi payout automat pe IBAN. Beezly păstrează cei 8%. Cost Connect pentru Beezly: ~2 $ pe prestator activ pe lună + 0,25% + 0,25 $ pe payout.
- **Taxele Stripe** (~1,5% + 0,25 €) ies din cei 8% ai Beezly. La Cumpărături taxa se aplică și pe bon, deci Beezly poate ieși în pierdere pe task-uri mici. În beta (bani de test) se acceptă; **manopera minimă e 20 lei**. Se revede înainte de bani reali. [propunere]
- **Chargeback-uri** (contestații la bancă după plată): în beta le suportă Beezly. Se revede înainte de bani reali. [propunere]
- **Anulare** [propunere]: înainte de acceptare, gratuit. După acceptare și înainte de ora task-ului, clientul anulează gratuit până cu 12h înainte; mai târziu, prestatorul primește 30% din manoperă. Prestatorul care anulează nu plătește nimic, dar i se notează.
- **Task neterminat** până la expirarea blocării (7 zile): blocarea se anulează, task-ul se marchează expirat.

### Reclamații [propunere]
Clientul deschide o reclamație cu text și poze în cele 48h. Adminul decide din panoul de admin: plată integrală, rambursare parțială (transfer parțial + refund) sau rambursare totală.

### Încredere
- Profil ca în ecran: notă (1–5 stele), număr de task-uri, „% la timp”, insigne (Identitate verificată, Telefon confirmat, Albină harnică = 10+ task-uri cu notă ≥ 4,5 [propunere]), recenzii „Ce spun vecinii”.
- După fiecare task, ambele părți se notează reciproc.
- **Chat în aplicație** pentru fiecare task (doar text și poze), ca oamenii să nu schimbe numere de telefon. Apare după acceptare.
- **Notificări push** (Expo) pentru: task nou în zonă, acceptat, gata, bani primiți, mesaj nou, reclamație.

### Siguranță
- **Fără garanție plătită de Beezly** [decis]. În locul ei: **Protecție per task, opțională, plătită de client** (~2 lei, bifă la postare), acoperită de un asigurător partener, nu de Beezly [decis]. Vine la lansare (cere SRL + partener). În beta, bifa apare ca „în curând” și nu se încasează [propunere]. Ledger-ul păstrează `protection_amount` separat.
- Cazierul NU e obligatoriu [decis: prea multă fricțiune]. [propunere] E opțional și dă insigna „Cazier curat” + boost în listă și bonus de Miere. [propunere] Buton SOS (112 + locație) în timpul task-ului; „Distribuie task-ul” cu un apropiat; check-in/check-out cu poză; ban permanent; date predate poliției la cerere legală.
- La Cumpărături, furtul banilor clientului e imposibil prin design: prestatorul plătește din buzunar și e rambursat doar după livrare.

### Recompense: „Miere” 🍯 [decis]
- Monedă virtuală, fără valoare în bani, fără retrageri, fără bonusuri în lei în beta.
- **Clienții** câștigă Miere la task-uri finalizate și serii (streaks); o folosesc doar ca reducere din comisionul de 8% la comenzile următoare. Reducerea nu poate depăși niciodată comisionul încasat pe acel task.
- **Prestatorii** câștigă Miere și urcă în nivel (Albină → Albină harnică → Regina roiului) după task-uri finalizate și recenzii. Mierea le dă vizibilitate prioritară (boost) la task-urile noi din zonă sau reduceri când comandă și ei ca clienți.
- Ratele exacte (câtă Miere pe task, praguri de nivel) le propune builder-ul ca valori configurabile în baza de date.

### Evidența banilor (DAC7)
Fiecare task păstrează separat: `labor_amount`, `fee_amount`, `receipt_amount`, `stripe_fee`, `transferred_amount`, plus ID-urile Stripe. Un ecran admin exportă CSV pe trimestru, per prestator: număr de task-uri, venit (fără bon), comisioane. Sumele se țin în **bani (integer)**, nu cu zecimale.

### GDPR
Bifă de consimțământ la înscriere cu link la Termeni și Politica de confidențialitate; ecran „Datele mele” cu export și ștergere cont (datele DAC7 se păstrează cât cere legea, restul se șterg); pozele de bon și din chat în storage privat, accesibile doar părților și adminului. Aplicația nu folosește cookie-uri de tracking, deci nu are nevoie de banner în v1.

## 5b. Pregătit pentru mai târziu (nu în v1)
- Categoriile stau într-un tabel, nu în cod, ca să poată crește la sute; un AI va sugera categoria din descriere.
- Fondatorul primește tot codul (aplicație + backend) într-un repo al lui.

## 6. Ordinea construcției [propunere]
Nu e o dată fixă. Întâi fluxul de bani cap-coadă (cont, onboarding prestator, postare, acceptare, blocare, gata, bon, încasare, payout, evidență), apoi profil și recenzii, chat, notificări, reclamații și panoul admin, la final „Cere ajutor” direct, insigne și export CSV.

## 7. Ce rămâne la alegerea builder-ului
Structura de cod, schema exactă a tabelelor, librăria de UI, cum se implementează panoul de admin (ecrane în aplicație pentru rolul admin sau o pagină web separată), cum se programează eliberarea după 48h (cron Supabase), testele. Webhook-urile Stripe se verifică cu semnătură și sunt idempotente. Orice job care mută bani trebuie să fie sigur la rulare dublă.
