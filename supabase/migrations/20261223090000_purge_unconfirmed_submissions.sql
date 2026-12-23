-- Retencja niepotwierdzonych zgłoszeń: reguła kasująca jako jedno nazwane miejsce.
--
-- Zgłoszenie powstaje w bazie PRZED potwierdzeniem kodem, a od F-02
-- (20261222110000_hide_unconfirmed_from_admin.sql:33-35) ksiądz go nie widzi —
-- więc wiersz `pending_confirmation` nie zostanie nigdy przejrzany ani zamknięty,
-- a trzyma pełną treść prywatnej sprawy, nazwisko i adres. Bariera z PRD
-- („treść prywatnego zgłoszenia nie jest widoczna dla nikogo poza księdzem, na
-- żadnym etapie procesu") obejmuje też dane, których nikt już nie potrzebuje.
--
-- DLACZEGO 12 GODZIN. Kod weryfikacyjny traci ważność po 30 minutach
-- (20261217160000_confirmation_code.sql:7-9, src/pages/api/submissions.ts).
-- Po tym czasie wiersz jest martwy — nie stanie się już zgłoszeniem żadną
-- drogą. Dwanaście godzin to zapas rzędu wielkości ponad TTL kodu: parafianin,
-- który wraca do skrzynki następnego ranka, zastaje czytelną stronę statusu,
-- a nie wykasowaną sprawę, o której nic nie wiadomo.
--
-- DLACZEGO FUNKCJA, A NIE `delete` W HARMONOGRAMIE. Funkcję da się wywołać
-- z testu i z ręki, więc reguła kasująca dane parafian jest sprawdzalna bez
-- czekania dwunastu godzin. Harmonogram jest osobną migracją i osobną decyzją.
--
-- DLACZEGO BEZ `security definer`. Pozostałe funkcje w tym repo mają ten
-- atrybut, bo woła je `anon`, który nie ma praw do tabeli. Tę funkcję woła
-- wyłącznie `postgres` — właściciel tabeli z atrybutem BYPASSRLS, któremu brak
-- polityki DELETE (20261217090000_create_submissions.sql:99) niczego nie
-- zabrania. `security definer` nie dodałby tu nic poza fałszywą sugestią, że
-- istnieje wywołujący o niższych uprawnieniach.
--
-- DLACZEGO PRÓG OD `created_at`. Kolumna `code_expires_at` jest nullable, bez
-- `default` i bez `check` (20261217160000_confirmation_code.sql:10-12) —
-- wartość ustawia wyłącznie aplikacja. Wiersz wstawiony z pominięciem endpointu
-- miałby tam `null` albo datę w odległej przyszłości i nigdy by nie zniknął.
-- `created_at` ma `not null default now()` i nie da się go ominąć.
--
-- Zwracana liczba jest JEDYNĄ rzeczą, jaką ta funkcja o skasowanych wierszach
-- komunikuje. Żadnych identyfikatorów, adresów ani treści — bariera prywatności
-- obejmuje także logi (lessons.md L-04 rozdziela odpowiedź od diagnostyki;
-- tutaj diagnostyką jest sam licznik).
--
-- Wycofanie: `drop function public.purge_unconfirmed_submissions();`.
-- Skasowanych wierszy nie da się odzyskać.
create or replace function public.purge_unconfirmed_submissions()
returns integer
language plpgsql
set search_path = public
as $$
declare
  removed integer;
begin
  delete from public.submissions
   where status = 'pending_confirmation'
     and created_at < now() - interval '12 hours';

  get diagnostics removed = row_count;
  return removed;
end
$$;

-- Żadnego `grant`. Jedynym wywołującym jest właściciel — zadanie harmonogramu
-- biegnie jako `postgres`. Nadanie uprawnienia którejkolwiek roli aplikacji
-- (`anon`, `authenticated`, `service_role`) otworzyłoby publiczną ścieżkę
-- kasowania zgłoszeń; stoi na tym asercja w tests/e2e/unconfirmed-retention.spec.ts.
revoke execute on function public.purge_unconfirmed_submissions() from public;

-- Samo zdjęcie uprawnienia roli PUBLIC nie wystarcza i nie jest to ostrożność
-- na zapas. Sprawdzone na `parish-test` 2026-12-23: `public.is_parish_admin()`
-- ma w ACL `anon=X`, mimo że jej migracja (20261217090000:47-48) odbiera
-- uprawnienie roli PUBLIC i nadaje je wyłącznie roli `authenticated`. Grant dla
-- `anon` wziął się z domyślnych uprawnień Supabase dla funkcji w schemacie
-- `public`, a `revoke ... from public` jawnego grantu dla roli nie zdejmuje.
-- Ta funkcja kasuje dane, więc jej zasięg ma wynikać z instrukcji w migracji,
-- a nie z ustawienia projektu, którego ta migracja nie kontroluje.
revoke execute on function public.purge_unconfirmed_submissions() from anon, authenticated, service_role;
