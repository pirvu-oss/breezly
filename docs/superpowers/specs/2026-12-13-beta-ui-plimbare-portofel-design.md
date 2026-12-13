# Beezly beta: UI, plimbare live, portofel — design

*13 decembrie 2026. Aprobat de fondator în chat (13.12, „da”). [decis] = fondator, [propunere] = Claude.*

## De ce
Un stăpân de câine trebuie să aibă destulă încredere ca să dea lesa unui străin, iar prestatorul trebuie să-și vadă și să-și scoată banii simplu. Restul aplicației trebuie să arate gata de beta, în aceeași tentă (crem, negru-cafeniu, miere, albina, „beezly” în Pacifico). [decis]

## Ținte
1. **Logare și parolă nouă** [decis]: ecranul de logare mai aerisit; parola nouă în 3 ecrane separate (email → cod 3–3 → parolă nouă), fiecare cu „înapoi”.
2. **Profil de încredere** [decis: poză de profil, verificare poză, recenzii]: poză de profil (obligatorie pentru prestatori ca să accepte task-uri [propunere]); adminul o aprobă în beta [propunere]; insigna „Poză verificată”; poza apare pe profilul public, în chat și pe task.
3. **Plimbare live** [decis: „ca la Glovo”, albină pe hartă, locație obligatorie la plimbat câinele]: prestatorul apasă „Începe plimbarea”; clientul vede pe hartă o albină care se mișcă și traseul; merge și cu telefonul blocat (locație în fundal); la final, raport: durată, distanță, traseu. Funcționează pentru orice task acceptat; la Pet care e obligatoriu să pornească urmărirea înainte de „Gata” [propunere].
4. **Chat cu acțiuni rapide** [decis: „dă-mi poză cu câinele”, „merge totul bine?”, „câinele îl doare piciorul”]: clientul are „📸 Cere o poză” și „Totul ok?”; prestatorul răspunde dintr-o atingere („📸 Trimite poza”, „👍 Totul e ok”) și are „⚠️ Problemă” cu motive gata scrise. Mesajele speciale arată diferit în chat.
5. **Portofel** [decis: sold în aplicație, apoi retragere automată]: „Disponibil” / „În așteptare”, butonul „Retrage” trimite tot disponibilul pe IBAN, istoric de câștiguri și retrageri. Banii stau la Stripe în contul Connect al prestatorului, niciodată la Beezly (constrângere din design-ul v1).
6. **Documente** [decis]: lista de lansare și idei de categorii (fără livrare de mâncare).

## Non-goals
Plăți reale, alte orașe, livrare de mâncare [decis], verificare automată a pozei cu selfie (vine la lansare prin Stripe Identity) [propunere].

## Constrângeri
- Aplicația trebuie să meargă bine la zeci de utilizatori activi, să nu fie grea [decis]: punctele GPS se trimit rar (la ~10 s sau 15 m), se salvează compact, iar clientul primește doar punctele noi prin Realtime.
- Nimic nu se instalează din sesiunea de lucru: pachetele noi (`react-native-maps`, `expo-task-manager`) le instalează fondatorul cu `npx expo install`; cheia Google Maps pentru Android vine la final [decis: permisiunile la final].
- Nu există Node modules aici: codul aplicației nu poate fi compilat/testat în sesiune; testele le rulează fondatorul. Migrațiile SQL se verifică pe Postgres local.

## Variante (plimbarea live)
| Variantă | Pro | Contra |
|---|---|---|
| **Puncte în tabel + Realtime pe tabel** ✅ | Simplu, respectă RLS, traseul rămâne pentru raport și reclamații | O scriere în DB la ~10 s pe plimbare activă (neglijabil la beta) |
| Canal Realtime „broadcast” fără DB | Zero scrieri | Traseul se pierde; autorizarea canalelor private e mai complicată |
| Hartă web (Leaflet în WebView) | Fără cheie Google | Mai greu, mai puțin fluid, încă un pachet |

Aleasă: prima [propunere]. Harta: `react-native-maps` (Apple Maps pe iPhone, Google Maps pe Android).

## Variante (portofel)
| Variantă | Pro | Contra |
|---|---|---|
| **Soldul din contul Stripe Connect + payout manual** ✅ | Beezly nu ține bani; Stripe face transferul pe IBAN | Retragerea durează 1–2 zile lucrătoare |
| Sold ținut de Beezly | Instant în UI | Interzis fără licență BNR |

## Ce rămâne la builder
Forma exactă a ecranelor, numele tabelelor și funcțiilor, textele scurte.
