# 116 – Lager före frakt i butiksraden, slut i lager sist

Rättning av brief 115 (se `docs/briefs/115-rapport.md`). Idag har frakten företräde under priset, så ett erbjudande som är slut visar "Fri frakt" och "Slut i lager" syns bara utfällt. Det strider mot brief 114. **Beslut (Daniel, 2026-12-07):**

1. **Under priset:** "Slut i lager" eller "Få kvar" står **först**, frakten efter när den ryms på samma rad ("Få kvar · Fri frakt", "Slut i lager · Frakt 49 kr"). Ryms inte båda: lagret vinner, frakten finns i den utfällda delen. Utan lagervarning: frakten som idag. Regeln om "Få kvar" från brief 114 gäller (bara när källan anger det).
2. **Erbjudanden som är slut i lager sorteras sist** i sin lista (nya respektive begagnade), oavsett pris och oavsett "Inkl. frakt". Inom slut-gruppen samma ordning som övriga. Okänt lager räknas inte som slut.

Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/116-rapport.md`.

## Verifiering

- tsc och Metro gröna.
- En produkt med ett erbjudande som är slut (seedens H&M): "Slut i lager" syns i ihopfällt läge och raden ligger sist, även om den är billigast; med "Inkl. frakt" på och av.
- Daniel testar på enheten.

## Dokument

- `docs/wireframes.md` §1 och `docs/design.md` §8b: regeln om lager före frakt och sorteringen.

## Gör inte

- Inga andra ändringar i raden.
