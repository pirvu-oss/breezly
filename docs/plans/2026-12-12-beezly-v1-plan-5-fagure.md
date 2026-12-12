# Beezly v1 — Plan 5: designul „Fagure”

*12 decembrie 2026. Urmează direcția vizuală A · Fagure, aleasă de fondator pe 11.12
(canvas: https://claude.ai/artifact/Fmj4YwpgrMXmg8u92JaeF8) și cele 4 PNG-uri de referință
(Acasă, Postează un job, Profil de încredere, Logo).*

**Plan 4 (Miere) nu se face în beta** [decis 12.12]. De aceea designul nu arată sold de Miere,
niveluri sau recompense. Colțul din dreapta-sus de pe Acasă arată inițiala ta (ca în PNG-ul Acasă),
nu „120 Miere”.

## Ce schimbă
Doar aspectul. Nicio schimbare de bază de date, de bani sau de reguli. Toate textele rămân în română.

## Pași

1. **Marca Beezly în cod.** Componentă `BeeMark`: hexagon galben-miere cu albina (corp negru-cafeniu
   cu dungi, aripi albe), desenată vectorial cu `react-native-svg` (pachetul standard Expo pentru forme).
   Componentă `Hex`: celulă de fagure cu text în ea.
2. **Iconițe aplicație.** `icon.png`, `splash-icon.png`, `favicon.png` și iconița Android (fundal,
   prim-plan, monocrom) refăcute din același hexagon-albină, ca în PNG-ul Logo.
3. **Bara de jos.** Neagră, plutitoare, fără etichete vizibile (rămân pentru cititorul de ecran),
   butonul central „+” e un cerc galben.
4. **Acasă.**
   - Antet: marca + „beezly” + „Sector 3, București”; în dreapta cercul galben cu inițiala ta (duce la Profil).
   - Hero întunecat: „N task-uri deschise acum” (din date reale, nu inventat), titlul „Ai un task? Roiul te ajută.”,
     butonul „Postează un task”, iar în dreapta un mic fagure cu prețul și categoria primelor task-uri deschise
     din jur (celule goale dacă nu sunt).
   - Banda de încredere: Plată protejată · Recenzii reale · Buletin verificat.
   - „Cu ce te ajutăm?”: categoriile 2×2 (prima galbenă, ultima neagră), fiecare deschide postarea cu
     categoria deja aleasă (sare direct la pasul 2).
   - „Lângă tine acum” și „Task-urile mele” cu cardul de task nou: avatar cu inițiale, titlu, când · categorie,
     preț pe pastilă neagră cu text galben.
5. **Postează un task.** Antet întunecat cu „Pasul X din 3”, titlul pasului, bara de progres în 3 bucăți
   și marca. Categoriile ca pastile (aleasă = galbenă). Câmpurile pe carduri albe. La pasul 3, cardul
   galben „Ce plătești pentru ajutor” cu suma mare (manoperă + 8%), apoi detaliul. Butonul „Continuă →”.
6. **Profil public (Profil de încredere).** Antet întunecat cu cercul galben cu inițiale, numele,
   „Din roiul Sector 3”, cele trei cifre (Notă, Task-uri, La timp) pe carduri albe. Insignele ca pastile
   galbene, fără emoji. „Ce spun vecinii”, cardul negru „Plată protejată”, jos „Cere ajutor →”.
   *Butonul „Mesaj” din PNG nu se pune*: chat-ul e legat de un task, deci se deschide din task.
7. **Profilul meu și intrarea în cont.** Același antet întunecat cu marca, ca restul aplicației.
8. **Teste.** Teste pentru Acasă (categoria deschide postarea cu ea aleasă, hero-ul numără task-urile
   deschise) și pentru Hex/BeeMark; testele existente rămân verzi; `tsc` curat.

## Ce nu intră
- Miere, niveluri, recompense (Plan 4, scos din beta).
- Ecranele task, chat, admin și documentele legale își păstrează aspectul de acum (folosesc deja culorile
  și fontul Fagure). Se pot șlefui după beta.
- Animații (de ex. albina care zboară) — nu în v1.
