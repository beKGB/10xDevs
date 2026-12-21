-- S-02 (FR-012, FR-009): notatka księdza dopisywana przy zamykaniu sprawy.
--
-- FR-009 zostawia po sobie samo przestawienie statusu, więc z wiersza nie da
-- się odczytać, co ksiądz ze sprawą zrobił. Ta kolumna jest tym śladem.
--
-- Nullable i bez `default`, bo brak wartości znaczy „ksiądz nie zostawił
-- notatki" — i to jest poprawny stan każdego istniejącego wiersza. Pusty
-- string nigdy tu nie trafia: normalizacja w `src/lib/handling-note.ts`
-- zamienia wyczyszczone pole na null, żeby brak notatki miał jedną reprezentację.
--
-- Limit długości żyje w kodzie (zod + `maxlength`), nie w ograniczeniu `check`:
-- żadna migracja w tym repo nie zakłada `check` na kolumnie dodawanej po fakcie,
-- a zmiana limitu wymagałaby wtedy kolejnej migracji zamiast jednej stałej.
--
-- Bez indeksu (notatka nie jest filtrowana ani sortowana) i bez zmian polityk
-- ani grantów: `grant select, update on table public.submissions to authenticated`
-- jest tabelowy, a polityka admin_update_submissions ogranicza wiersze, nie
-- kolumny — nowa kolumna jest objęta automatycznie.
alter table public.submissions
  add column if not exists handling_note text;
