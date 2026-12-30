-- FR-014: ksiądz usuwa zgłoszenie z panelu.
--
-- Do tej pory tabela nie miała polityki DELETE dla żadnej roli aplikacji
-- (20261217090000_create_submissions.sql:99), a jedynym kasującym był
-- `purge_unconfirmed_submissions` wołany przez właściciela tabeli. Parafia
-- potrzebuje jednak ścieżki dla człowieka: parafianin prosi o wycofanie sprawy,
-- albo ta sama sprawa przychodzi dwa razy.
--
-- DLACZEGO TEN SAM WARUNEK CO W `admin_select_submissions`. Polityka powtarza
-- `is_parish_admin() and status <> 'pending_confirmation'`, czyli dokładnie to,
-- co decyduje o widoczności wiersza w panelu (20261222110000:33-35). Ksiądz
-- kasuje wyłącznie to, co widzi. Dopuszczenie `pending_confirmation` dałoby mu
-- władzę nad wierszem, którego treści nigdy nie zobaczył i którego właściciel
-- jeszcze niczego nie potwierdził — a te wiersze i tak znikają same po 12
-- godzinach (20261223090000).
--
-- DLACZEGO NIE TYLKO `handled`. Prośba o wycofanie sprawy przychodzi najczęściej
-- ZANIM ksiądz zdążył ją zamknąć. Polityka ograniczona do spraw obsłużonych
-- zmuszałaby go do zamknięcia sprawy, której właśnie ma nie prowadzić.
--
-- DLACZEGO BEZ `security definer`. Wywołującym jest zalogowany ksiądz przez
-- PostgREST, czyli rola `authenticated`, która ma to prawo wprost z polityki.
-- Funkcja omijająca RLS dodałaby ścieżkę kasującą niezależną od `is_parish_admin()`.
--
-- Skasowanego wiersza nie da się odzyskać — tabela nie ma kolumny `deleted_at`
-- ani kopii. To jest świadome: bariera prywatności z PRD mówi, że treść
-- prywatnej sprawy nie jest widoczna dla nikogo poza księdzem, a miękkie
-- kasowanie trzymałoby ją dalej w tabeli, tyle że bez widocznego śladu
-- dla parafianina, który prosił o jej usunięcie.
--
-- Wycofanie: `drop policy "admin_delete_submissions" on public.submissions;`.

-- `drop ... if exists` przed `create`, tak jak w 20261222110000: migracja ma
-- przejść także na bazie, na której stoi już wcześniejsza wersja tej polityki.
drop policy if exists "admin_delete_submissions" on public.submissions;

create policy "admin_delete_submissions"
  on public.submissions for delete to authenticated
  using (public.is_parish_admin() and status <> 'pending_confirmation');

-- GRANT jest tu DRUGĄ, niezależną warstwą i bez niego polityka nic nie daje:
-- RLS rozstrzyga, które wiersze rola widzi, a GRANT — czy w ogóle może dotknąć
-- tabeli (20261217101500:3-5). Ten projekt nadaje uprawnienia operacja po
-- operacji, więc `authenticated` ma dziś SELECT, UPDATE i INSERT, ale nie
-- DELETE; bez tej linii PostgREST odpowiada 42501 „permission denied for
-- table", mimo poprawnej polityki. Zmierzone na `parish-test`: endpoint zwracał
-- 503, a wiersz zostawał nietknięty.
grant delete on table public.submissions to authenticated;
