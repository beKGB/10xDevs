---
change_id: urgent-notification-throttled
title: Powiadomienie o sprawie pilnej, najwyżej raz dziennie
status: preparing
created: 2026-12-22
updated: 2026-12-22
archived_at: null
---

## Notes

Wycinek S-03 z context/foundation/roadmap.md. Ksiądz dostaje e-mail o sprawie pilnej, ale najwyżej jedną wiadomość dziennie z jednego źródła — kolejne pilne sprawy tego dnia nadal trafiają do panelu, tylko bez e-maila.

PRD: FR-010 (nice-to-have), §Business Logic l.101-103. Warunek wstępny F-01 (email-failure-visibility) jest done i zarchiwizowany.

Decyzja użytkownika, podjęta przy otwieraniu zmiany: powiadomienie niesie WYŁĄCZNIE sygnał — „jest pilna sprawa, zajrzyj do panelu" plus link. Bez treści zgłoszenia, bez nazwiska, bez adresu parafianina. Powód: PRD mówi, że treść nie jest widoczna dla nikogo poza księdzem na żadnym etapie procesu, a skrzynka Gmail jest etapem.

Zbadaj:
1. Gdzie dziś kończy się ścieżka zgłoszenia oznaczonego jako pilne i co się z tą flagą dzieje — czy cokolwiek na nią reaguje.
2. Jak wygląda moduł e-mail po zmianach z F-01: warianty EmailResult, logowanie, guard na konfigurację, wszystkie miejsca wywołania send().
3. Czy istnieje JAKIKOLWIEK mechanizm throttlingu/okna czasowego w repozytorium — trigger limitu dobowego liczy zgłoszenia po adresie e-mail, ale czy jest coś, co liczy POWIADOMIENIA.
4. Czym jest „źródło" w tym kontekście: trigger limitu dobowego używa adresu e-mail parafianina i świadomie odrzucił IP. Czy ta sama definicja ma sens dla throttlingu powiadomień, skoro odbiorcą jest ksiądz, a nie parafianin.
5. Gdzie trzymać stan „wysłano już dziś" — kolumna, osobna tabela, czy coś innego. Jakie są precedensy w migracjach.
6. Adres księdza: skąd go wziąć. parish_admins trzyma user_id, nie e-mail; auth.users jest poza zasięgiem anon.
7. Istniejące pokrycie testowe tej ścieżki — 17 testów e2e w tests/e2e/, cookbook w context/foundation/test-plan.md §6.

Ograniczenia: lessons.md L-01, L-02, L-03. Ryzyko zapisane w roadmapie: dostarczalność stoi na adresie Gmail bez SPF i DKIM.
