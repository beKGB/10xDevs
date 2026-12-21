-- Zalogowany uzytkownik tez moze zlozyc zgloszenie.
--
-- OBJAW. Wypelnienie publicznego formularza w przegladarce z aktywna sesja
-- konczylo sie komunikatem "Nie udalo sie zapisac zgloszenia. Sprobuj ponownie
-- za chwile." To samo zgloszenie wyslane z okna prywatnego przechodzilo.
-- Potwierdzone na produkcji 2026-12-21.
--
-- PRZYCZYNA. Polityka anon_insert_submissions i grant INSERT istnialy wylacznie
-- dla roli anon (20261217090000:81-83, 20261217101500:15). Rola authenticated
-- miala tylko SELECT i UPDATE. `createClient` doklada ciasteczka sesji, wiec
-- zalogowana przegladarka wysyla zadanie jako authenticated — i odbija sie od
-- RLS. Ponowienie nigdy nie pomagalo, mimo ze komunikat do tego zachecal.
--
-- Dotyka to nie tylko ksiedza testujacego formularz: rejestracja jest publicznie
-- dostepna (/auth/signup), wiec parafianin, ktory zalozy konto, trafia na to
-- samo. Asymetria byla przeoczeniem — nic w PRD nie mowi, ze osoba z kontem
-- nie moze wyslac zgloszenia.
--
-- ANALIZA BEZPIECZENSTWA. Ta migracja NIE poszerza niczyich uprawnien ponad
-- stan dzisiejszy: zalogowany dostaje dokladnie tyle, ile ma kazdy anonimowy
-- odwiedzajacy. Warunek `with check` jest IDENTYCZNY — nowy wiersz musi
-- zaczynac w stanie pending_confirmation, wiec nie da sie wstawic zgloszenia
-- od razu widocznego dla ksiedza.
--
-- Czego ta migracja NIE rusza, swiadomie:
--   * braku polityki SELECT dla anon — to bariera prywatnosci z PRD
--     (20261217090000:85-86 mowi wprost, ze nie wolno jej "naprawiac");
--   * admin_select_submissions i admin_update_submissions — uprawnienia
--     ksiedza nadal plyna z listy parish_admins, nie z faktu zalogowania;
--   * braku polityki DELETE dla jakiejkolwiek roli.
--
-- Osobna polityka zamiast rozszerzenia istniejacej o druga role: pierwsza
-- migracja deklaruje konwencje "polityki granularne: osobno per operacja, per
-- rola" (20261217090000:78), a zmiana polityki juz zastosowanej na produkcji
-- wymagalaby drop + create zamiast dopisania.

create policy "authenticated_insert_submissions"
  on public.submissions for insert to authenticated
  with check (status = 'pending_confirmation');

-- RLS rozstrzyga, KTORE wiersze rola widzi. GRANT rozstrzyga, czy rola w ogole
-- moze dotknac tabeli — bez tego PostgREST zwraca 42501 mimo poprawnej polityki
-- (lekcja z 20261217101500:3-9).
grant insert on table public.submissions to authenticated;
