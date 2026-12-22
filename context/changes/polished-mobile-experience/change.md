---
change_id: polished-mobile-experience
title: Parafianin wygodnie wysyła zgłoszenie z telefonu
status: impl_reviewed
created: 2026-12-22
updated: 2026-12-22
archived_at: null
---

## Notes

Wycinek S-04 z `context/foundation/roadmap.md`. Outcome: „parafianin przechodzi całą
ścieżkę na telefonie bez zoomowania i poziomego przewijania, a strona wygląda spójnie
na każdym ekranie".

Zrealizowany bez etapu badania i planu — zakres ustaliły pomiary, nie analiza. Poniżej
zapis tego, co zmierzono, co zmieniono i co świadomie zostało.

## Punkt wyjścia — pomiar, nie wrażenie

Roadmapa zapisywała przy S-04 ryzyko: *„bariera «strona działa poprawnie na telefonie»
nie została nigdy zweryfikowana: cała dotychczasowa weryfikacja szła przez `curl`, który
nie mówi nic o tym, czy formularz da się wypełnić kciukiem"*.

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
