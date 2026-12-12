# Documente legale în aplicația Beezly – design scurt

Data: 12.12.2026 · Sursa textelor: cele 5 PDF-uri ale fondatorului (proiectul „T&C”), copii în fișierele proiectului `legal/`.

## De ce
Utilizatorii din beta trebuie să poată citi regulile și să le accepte dovedibil înainte să circule bani. App Store (5.1.1(v)) cere ștergerea contului din aplicație. ANPC cere dovada bifei de retragere (OUG 34/2014).

## Decis de fondator
- **Documentele urmează aplicația**, nu invers. Codul de bani rămâne.
- **Scop: text + acordurile obligatorii.** Fără buton Raportează, contestații, ecran cookie sau pagină web de ștergere (vin în planul 3).

## Abordări (ales: B)
- A. Doar textele de citit. Mic, dar nu trece de App Store și nu are dovada acordului.
- **B. Textele + 2 bife la înscriere + bifa de retragere la postare + ștergere cont din Profil.** Minimul legal pentru beta cu bani.
- C. Tot ce descriu documentele (DSA complet, consimțământ, web). Mare, se suprapune cu planul 3.

## Ce se schimbă în texte (aliniere la aplicație)
1. Comision: doar **8% plătit de client, calculat pe manoperă**. Fără taxa de 4%, fără comision la prestator. Exemplul de calcul refăcut (100 lei manoperă → client 108 lei, prestator 100 lei).
2. Preț: **clientul pune prețul manoperei, prestatorul acceptă task-ul**. Scoatem „Oferte”, „clasarea ofertelor”, „ajustare preț”.
3. Bani: blocare pe card la acceptare, încasare la „gata”, manopera eliberată după 48h dacă nu e reclamație, programare max. 5 zile înainte.
4. Cumpărături: buget max. 300 lei blocat, clientul plătește doar suma de pe bon, bonul rambursat imediat la confirmarea livrării, fără comision pe bon.
5. Anulare (din designul v1): gratuit înainte de acceptare și până cu 12h înainte de oră; mai târziu prestatorul primește 30% din manoperă. Prestatorul anulează gratuit, dar i se notează.
6. Login: telefon + cod SMS (scoatem parolă, Sign in with Apple/Google, apeluri mascate unde nu există).
7. Cookies: aplicația nu folosește urmărire; politica rămâne doar cu ce e strict necesar (sesiune Supabase, Stripe).
8. Bifa de retragere: doar varianta **B.2 (prestator persoană fizică)**, pentru că în beta toți prestatorii sunt persoane fizice. Fără opțiunea „programează după 14 zile” (aplicația permite max. 5 zile), deci bifa e obligatorie ca să postezi. [propunere]
9. Câmpurile [Nume Firmă SRL], CUI, adresă rămân între paranteze până există firma.

## Ce se vede în aplicație
- **Ecran „Documente legale”** (accesibil și fără cont): Termeni și condiții (cu Anexa formular retragere), Confidențialitate, Cookies, Moderare conținut, Ștergere cont și date. Text simplu cu titluri, fără bibliotecă nouă.
- **Login**: fraza „Continuând, accepți...” devine link spre documente.
- **După primul login (și la fiecare versiune nouă a Termenilor)**: ecran cu 2 bife separate, nebifate: „Am citit și accept Termenii și Condițiile și Politica de confidențialitate” și „Accept expres clauzele neuzuale (art. 1203 Cod civil): ...”. Fără ele nu intri în aplicație. Se salvează: utilizator, versiune, ora.
- **Postează task, pasul 3**: bifa B.2 nebifată, butonul „Postează” inactiv până o bifezi. Se salvează pe task: versiunea textului și ora.
- **Profil**: link „Documente legale” și „Șterge contul”. Ștergerea explică ce se păstrează, cere confirmare „Da, șterge contul”, dezactivează contul imediat și te scoate. După 14 zile, un job zilnic șterge sau anonimizează datele, păstrând ce cere legea (facturi/tranzacții, DAC7). Dacă ai task-uri active, ștergerea așteaptă închiderea lor.

## Lăsat pentru mai târziu (riscuri cunoscute)
- **E-mailul de confirmare a acordului (B.5)** cere „suport durabil”; aplicația nu are e-mail acum. Până atunci acordul e doar salvat în baza de date.
- Pagina web publică de ștergere (cerută de Google Play), buton Raportează, contestații DSA: planul 3.
- Textele trebuie revizuite de avocat înainte de lansarea reală.
