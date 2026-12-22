---
change_id: unconfirmed-stays-out
title: Niepotwierdzone zgłoszenie w ogóle nie wchodzi do tabeli zgłoszeń
status: preparing
created: 2026-12-22
updated: 2026-12-22
archived_at: null
---

## Notes

Wycinek F-03 z context/foundation/roadmap.md, ujawniony przy planowaniu S-03. Treść zgłoszenia parafianina ma NIE trafiać do tabeli `public.submissions`, dopóki nie zostanie potwierdzona kodem z e-maila. Po potwierdzeniu wiersz wchodzi do tabeli głównej i dalsze procesy biegną bez zmian.

Decyzja użytkownika: „miała być wysyłka zgłoszenia do bazy po potwierdzeniu kodu z emaila, a potem dopiero dalsze procesy bez zmian".

Dziś jest odwrotnie: wiersz powstaje od razu przy POST /api/submissions ze statusem pending_confirmation, bo musi gdzieś mieszkać kod weryfikacyjny, token powrotny, treść, adres i kategoria. F-02 (wdrożone 2026-12-22) ukryło takie wiersze przed księdzem polityką RLS. F-03 ma sprawić, żeby nie było czego ukrywać.

Zbadaj, czego ta przebudowa dotknie — interesuje mnie pełna lista miejsc i konkretne kotwice, nie ogólniki:

1. Pełna ścieżka zapisu zgłoszenia dziś: walidacja, filtr wulgaryzmów, generowanie tokenu i kodu, insert, wysyłka, przekierowanie. Co dokładnie jest zapisywane i w jakiej kolejności.
2. Pełna ścieżka potwierdzania: strona z formularzem, endpoint, funkcja confirm_submission, przejścia statusu, zerowanie kodu.
3. Strona statusu parafianina: jak czyta dane, przez jaką funkcję, co zwraca i dla jakich statusów. Co się stanie, gdy wiersz będzie w innej tabeli.
4. Trigger limitu dobowego: co dokładnie liczy i jak to się zmieni po rozdzieleniu tabel. To jest pytanie blokujące — potrzebuję faktów, nie rekomendacji.
5. Wszystkie miejsca w kodzie i w SQL, które zakładają, że status `pending_confirmation` istnieje w tabeli submissions: polityki RLS, typy TypeScript, mapy etykiet, filtry, ograniczenie check na kolumnie status, panel księdza, testy e2e.
6. Ile wierszy `pending_confirmation` jest dziś na produkcji i w bazie testowej parish-test — i czy da się to ustalić bez naruszania bariery prywatności (nie czytaj treści, policz).
7. Precedensy w migracjach na: tworzenie tabeli z RLS i grantami, przenoszenie danych między tabelami, usuwanie kolumny albo zawężanie ograniczenia check.
8. Co z 17 testami e2e — które z nich dotykają ścieżki zapisu i potwierdzania, i które przestaną przechodzić po tej zmianie.

Ograniczenia: rola anon może dziś na submissions wyłącznie INSERT; każda reguła wymagająca odczytu cudzych wierszy musi być funkcją security definer. lessons.md L-01, L-02, L-03. Konwencje migracji opisane w context/changes/urgent-notification-throttled/research.md.
