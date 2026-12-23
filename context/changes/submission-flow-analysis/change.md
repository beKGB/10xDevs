---
change_id: submission-flow-analysis
title: Analiza ścieżki zapisu zgłoszenia
status: researched
created: 2026-12-23
updated: 2026-12-23
archived_at: null
---

## Notes

Moduł 4, lekcja 3. Badanie opisowe — **żadnych zmian w kodzie**.

Zadanie z lekcji brzmi „przeanalizuj proces zapisu postów". Ten projekt nie ma postów;
odpowiednikiem jest ścieżka zapisu **zgłoszenia** parafianina. Nazwa zmiany idzie za
słownictwem produktu, zgodnie z `context/domain/glossary.md` — „post" nie występuje
w domenie tego repozytorium w żadnym znaczeniu.

Wejście: `context/map/repo-map.md` (czternaście możliwości, trzy strefy ryzyka).
Ścieżka dotyka bezpośrednio `zgloszenie-wyslanie`, `zgloszenie-potwierdzenie`,
`kanal-email`, `prywatnosc-i-rls` i `obserwowalnosc`.

Trzy równoległe podagenty: śledzenie end-to-end, luki w testach, zasięg oddziaływania.
Raport ma dwie obowiązkowe sekcje — Przegląd funkcjonalności i Dług techniczny —
i oddziela dowody od interpretacji oraz białych plam.

Druga część lekcji: wypisać z raportu wszystkie twierdzenia **strukturalne** (liczby
miejsc wywołania, „tylko tutaj", „zawsze przez X"), zbudować dla każdego wzorzec
`ast-grep`, uruchomić i rozstrzygnąć: potwierdzone / doprecyzowane / obalone. Każde
zero z `ast-grep` potwierdzić zwykłym `grep`, żeby odróżnić realny brak wystąpień
od złego wzorca.

`ast-grep` nie jest zależnością repozytorium — uruchamiany przez
`npx --yes --package @ast-grep/cli@0.51.4 ast-grep`, zgodnie z regułą z `lessons.md` L-01:
narzędzie uruchamiane ręcznie nie wchodzi do lockfile'a decydującego o zieloności CI.
