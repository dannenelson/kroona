# Rapport brief 134: ändra visningsnamn

Klar 2026-12-15. Migrationen `20261215210000_display_name.sql` är körd i produktion (Daniel, 2026-12-15), och `db:verify` är grön efteråt. Kvar är att prova på telefonen.

## Vad som gjordes
- **Inställningar → Konto:** raden Visningsnamn ligger direkt ovanför Användarnamn och visar namnet. Bara riktiga konton ser den.
- **Redigeringen:** samma ark som Användarnamn. Fältet och arket är nu en delad komponent (`components/auth/ProfileFieldStep.tsx`).
- **Regler** (`lib/displayName.ts`): 1–40 tecken efter trim, flera mellanslag blir ett, allt utom tomt är tillåtet.
- **Profil:** tryck på namnet öppnar samma ark.
- **Följer med:** hälsningen på Hem, namnet på Profil och i Inställningar, och avatarens initial ändras direkt. Färgen är oförändrad. Personlistan hämtas om, och därifrån kommer namnet på Profildetalj och i "Samling av <namn>".
- **Dokument:** wireframes.md, fas05-datamodell.md och plan.md (moderering "och visningsnamn").

## Databasen
- **Bara det egna namnet:** de befintliga reglerna räcker, och det är nu kontrollerat i `db:verify`.
- **Längden** kontrolleras av en trigger på ändringar från appen. En vanlig check på kolumnen går inte: gäster har tomt namn, och ett långt Apple-namn hade stoppat inloggningen.
- **Eget val ligger kvar:** före migrationen fyllde databasen om namn och användarnamn när kontot ändras, t.ex. kopplas till Apple, så länge profilen är privat. Efter ett namnbyte hade användarnamnet då kunnat räknas om ur det nya namnet. Kolumnen `name_set_by_user` hindrar det.

## Kontroller
- tsc, Metro, `db:verify` och `feed:verify` är gröna. Efter migrationen är även de tre kontrollerna som krävde den gröna: tomt, bara mellanslag och 41 tecken nekas, 40 tecken efter trim sparas, och eget namn och användarnamn ligger kvar när Apple skickar ett namn.
- **Före migrationen** provade jag den i en lokal Postgres med en förenklad kopia av tabellerna: tomt, bara mellanslag och 41 tecken nekas, 40 emoji går igenom, en annans namn går inte att ändra, och ett eget namn och användarnamn ligger kvar när Apple skickar ett namn.
- **Simulator (iOS, mörkt tema)** med ett tillfälligt testkonto, som är borttaget: felen för tomt och för långt, spara, snackbaren, Profil, Inställningar och hälsningen på Hem. Testet styrdes av kod, inte av fingrar.

## Beslut jag tog själv
- **Tomt fält:** "Visningsnamnet kan inte vara tomt" visas så fort man har tömt fältet, inte bara vid tangentbordets Klar, eftersom en inaktiv knapp inte går att trycka på.
- **För långt:** "Använd högst 40 tecken." Texten klipps inte.
- **Oförändrat namn:** Spara är inaktiv, som för Användarnamn.
- **Långa namn:** raden i Inställningar kortar namnet med ellipsis. På Profil radbryts det centrerat.

## Avvikelser
- **Användarnamnets regler** ("Ledigt", "upptaget" och så vidare) står nu i `textPrimary` i stället för `textSecondary`, så att de skiljer sig från hjälptexten i det delade arket.

## Oklart
- **Inte provat:** tryck med finger, Profildetalj och publika samlingar, Android och ljust tema.
- **Profildetalj och "Samling av <namn>"** finns i dag bara för de påhittade personerna. Riktiga konton visas inte där än, så namnbytet syns inte där för ditt eget konto.
- **Emoji** ritades som en ruta i simulatorn, även med systemets typsnitt. Det verkar vara simulatorn, men titta på det på telefonen.

## Testlista för Daniel
Inloggad:
1. **Inställningar → Konto → Visningsnamn:** byt namn. Snackbaren säger "Visningsnamnet är ändrat", och raden visar det nya.
2. **Profil och Hem:** nytt namn, ny initial och samma färg. Hälsningen har det nya namnet.
3. **Tryck på namnet på Profil:** samma ark öppnas.
4. **Töm fältet:** Spara är inaktiv och texten om tomt namn visas. Samma sak med bara mellanslag.
5. **Mer än 40 tecken:** "Använd högst 40 tecken."
6. **Emoji och flera mellanslag:** emojin syns, och mellanslagen blir ett.
7. **Användarnamn:** ska fungera som förut och inte ändras av namnbytet.
8. **Flygplansläge:** spara ger ett fel i arket, och namnet är oförändrat.
9. **Utloggad:** raden syns inte, och "Gäst" går inte att trycka på.
