---
change_id: polished-mobile-experience
title: Parafianin wygodnie wysyła zgłoszenie z telefonu
status: archived
created: 2026-12-22
updated: 2026-12-22
archived_at: 2026-12-22T15:32:48Z
---

## Notes

Wycinek S-04 z `context/foundation/roadmap.md`. Outcome w brzmieniu z PRD: „strona
działa poprawnie na telefonie" (§Guardrails) oraz „estetyczny, dopracowany wizualnie
wygląd strony" (§Success Criteria/Secondary).

**Uwaga do czytającego w przyszłości.** Pracę prowadzono wobec innego, ostrzejszego
Outcome: „bez zoomowania i poziomego przewijania". To zdanie usunięto z roadmapy
2026-12-22, już po wdrożeniu — nie było go w PRD ani w materiałach kursu, dopisał je
agent, zamieniając miękką barierę na dwa warunki łatwe do zmierzenia skryptem. Pomiary
opisane niżej są prawdziwe, ale odpowiadają na węższe pytanie niż to, które stawia PRD.

Zrealizowany bez etapu badania i planu — zakres ustaliły pomiary, nie analiza. Poniżej
zapis tego, co zmierzono, co zmieniono i co świadomie zostało.

## Punkt wyjścia — pomiar, nie wrażenie

Roadmapa zapisywała przy S-04 ryzyko: *„bariera «strona działa poprawnie na telefonie»
nie została nigdy zweryfikowana: cała dotychczasowa weryfikacja szła przez `curl`, który
nie mówi nic o tym, czy formularz da się wypełnić kciukiem"*. Pomiar poniżej zamyka
część tego ryzyka — tę, którą da się policzyć.

Pomiar Playwrightem na profilu iPhone 13 (390 px), na produkcji, 8 stron:

- **poziome przewijanie: nigdzie.** Ta połowa obietnicy była spełniona, tylko nikt tego
  nie sprawdził.
- **spójność wyglądu: naruszona tego samego dnia.** Po zmianie nagłówka strony głównej
  na sakralne złoto (2026-12-22) złoto istniało w **jednym** pliku, a w siedmiu stronach
  parafianina zostało **28 odwołań do fioletu** ze startera. Parafianin klikał złoty
  przycisk i lądował na fioletowym formularzu.
- **cele dotykowe:** 3–7 kontrolek na stronę poniżej 44 px; jedna (przycisk „pokaż hasło",
  16 px) poniżej progu 24 px z WCAG 2.5.8 AA.

## Co zrobiono

1. **Paleta w motywie, nie w plikach.** `--color-parafia-100…600` w `src/styles/global.css`.
   Powód zapisany w komentarzu: następna zmiana odcienia ma być jedną linijką, a nie
   kolejnym przelotem po dwudziestu plikach. Dotąd złoto było wklejone jako `bg-[#e2c069]`.
2. **Przelot fiolet → złoto** w 20 plikach: linki, obramowania focus, przyciski główne
   i wtórne, plakietki, nagłówki stron logowania, dekoracyjna poświata w tle.
   Przyciski o jasnym złotym tle dostały ciemny brąz zamiast bieli — biel na złocie
   wyglądałaby na kontrolkę wyłączoną.
3. **Cele dotykowe:** przycisk banera ciasteczek 38→44 px, przycisk formularzy logowania
   36→44 px, samotne linki powrotne 20→44 px, checkbox pilności 16→24 px, przycisk
   „pokaż hasło" 16→40 px (ikona zostaje 16, rośnie obszar klikalny).

## Co świadomie zostało

- **Link „Szczegóły" w banerze ciasteczek, 19 px.** Jest linkiem wewnątrz 115-znakowego
  zdania, a WCAG 2.5.8 wprost zwalnia linki w bloku tekstu. Powiększanie rozrywałoby akapit.
- **Checkbox pilności** miałby realny cel dotykowy nawet przy 16 px, bo `<label for>`
  obejmuje oba wiersze tekstu obok i przełącza pole. Pomiar mierzył sam kwadrat, nie
  obszar klikalny. Podniesienie do 24 px to wygoda celowania, nie naprawa defektu.
- **Pole gwiazd i niebieska poświata w tle.** Unknown z roadmapy („czy kosmiczna szata
  graficzna ze startera zostaje?") rozstrzygnięty połowicznie: akcent kolorystyczny
  przechodzi na złoto, ale tło pozostaje ciemnogranatowe z gwiazdami. Nikt nie prosił
  o usunięcie tła, a jest ono neutralne wobec nowego akcentu.

## Weryfikacja

Pomiar powtórzony po zmianach, te same 8 stron plus panel księdza:
**9/9 bez poziomego przewijania, 9/9 bez fioletu, 8/9 bez celów poniżej 24 px**
(dziewiąta to wspomniany link w zdaniu).

Pełny zestaw 18 testów e2e zielony. Testy nie asertują kolorów — i nie powinny; kolor
jest rzeczą, którą człowiek ocenia wzrokiem, a test pikselowy byłby tu kosztem bez pokrycia
ryzyka. Chronią za to ścieżkę, która musiała przeżyć przelot po 20 plikach.


## Co zostaje otwarte

**Odstępy w nagłówku na telefonie.** Użytkownik pokazał zrzut z ekranu 400×721: po
przewinięciu kawałka strony krzyż i tytuł znikają nad krawędzią, a pod przyciskiem
zostaje duża pustka. Przyczyna jest w kodzie — sekcja powitalna ma `py-24` (96 px góry
i dołu) plus `mb-8` pod krzyżem i `mb-10` pod akapitem. Wartości dobrano, patrząc na
ekran 1280 px; na telefonie zjadają połowę widoku.

Przygotowano poprawkę (odstępy ścięte na telefonie, pełne od `sm` w górę) i **wycofano
ją na polecenie użytkownika** — nie została wdrożona. Kod produkcyjny ma odstępy
sprzed poprawki.

To jest dokładnie ten rodzaj wady, którego usunięte kryterium nie wykrywało: strona
przechodziła pomiar „nic nie wystaje w bok", będąc jednocześnie niewygodną. Zapisane
tutaj, żeby nie zginęło przy archiwizacji.
