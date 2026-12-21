# Beezly: ce urmează (brainstorming, 21.12.2026)

Ordinea e după cât ajută lansarea în Sector 3 raportat la cât costă. Fiecare rând e o idee, nu o decizie.

## Înainte de bani reali (blochează lansarea)
- **Anulare târzie de către client** (sub 12h): prestatorul primește 30% din manoperă (designul §5). Azi e refuzată în `cancel-accepted` (marcată `shortcut:`). Cere capturare parțială în Stripe + intrări noi în ledger.
- **Comisionul pe task-uri mici**: taxa Stripe poate mânca tot 8%. De ales: manoperă minimă 30 lei sau taxă fixă 2 lei.
- **Folosirea Mierii** ca reducere din comision (maxim cât comisionul). Azi doar se afișează (`my_honey()`).
- **Farmacie**: avocatul spune ce se poate ridica în numele altcuiva; abia apoi „cu rețetă”.

## Ușor de făcut, mare efect
- **Prestatorul alege ce categorii vrea** → notificări „Task nou” doar pentru ele (o coloană `categories text[]` pe profil + filtru în `notify_task_insert`).
- **Task recurent** („udat florile marți și vineri”): buton „Repetă săptămâna viitoare” care copiază task-ul.
- **Poze la postare** (ce e de montat, lista de cumpărături scrisă de mână), în bucket privat ca bonurile.
- **Estimare de preț** la postare: mediana manoperei pe categorie din task-urile plătite („de obicei 40–60 lei”).
- **Favorite**: clientul salvează un prestator și îi poate cere din nou ajutorul cu un tap (există deja „Cere ajutor”).

## Încredere și siguranță
- **Stripe Identity** în loc de apelul video (vezi lista de lansare).
- **Cod de predare** la Colete și Farmacie: clientul vede un cod de 4 cifre, prestatorul îl scrie la „Gata”.
- **Ascunderea adresei exacte** până la acceptare (doar strada în listă, numărul și apartamentul după).

## Creștere în Sector 3
- **Link de invitație** cu Miere pentru amândoi.
- **Pagina publică a task-ului** (fără date personale) ca să poată fi distribuită în grupurile de bloc.
- **Afiș pentru avizierul blocului** cu cod QR (se poate face cu skill-ul de design).

## Tehnic
- Sentry pentru crash-uri; alertă când un Edge Function dă 500.
- Rulat `deno task test`, `npm test`, `npx tsc --noEmit` în CI (GitHub Actions) la fiecare PR.
- Paginare în Acasă/Caută când trec de 100–200 de task-uri.
