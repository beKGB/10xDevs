-- F-02: niepotwierdzone zgłoszenie nie dociera do księdza.
--
-- Wiersz powstaje PRZED potwierdzeniem kodem, a polityki admina nie rozróżniały
-- statusu. Skutek: każdy mógł wpisać cudzy adres i cudze nazwisko, a sprawa
-- lądowała u księdza podpisana tą osobą, z pełną treścią — zanim właściciel
-- skrzynki cokolwiek potwierdził. To przewracało sens całego kroku potwierdzania
-- i naruszało barierę z PRD (§Guardrails, FR-004, §US-01 AC).
--
-- Poprawka mieszka TUTAJ, a nie w zapytaniu panelu. Filtr w `dashboard.astro`
-- byłby obejściowalny: wystarczyłaby nowa strona albo endpoint z sesją księdza,
-- żeby bariera przestała istnieć. PRD stawia gwarancję na widoczność danych,
-- więc egzekwuje ją warstwa, która o widoczności rozstrzyga.
--
-- Jedna zmiana załatwia dwa defekty. Wykluczenie `pending_confirmation` z `using`
-- polityki UPDATE sprawia, że wiersz nie jest nawet widoczny jako cel zmiany —
-- więc `src/pages/api/submissions/handle.ts` nie zamknie niepotwierdzonej sprawy
-- jako obsłużonej, niezależnie od tego, co wyśle. Nie trzeba do tego warunku na
-- stan wyjściowy w kodzie aplikacji.
--
-- `with check` polityki UPDATE zostaje bez zmian: kontroluje stan DOCELOWY wiersza,
-- a nie wyjściowy, więc dodanie tam tego samego warunku zablokowałoby legalne
-- przejście `submitted -> handled`.
--
-- `confirm_submission` (20261217160000) działa dalej — jest `security definer`,
-- więc omija RLS i potwierdzanie kodem jest nietknięte.
--
-- Wycofanie: odtworzyć definicje z 20261217090000_create_submissions.sql:90-97.

drop policy if exists "admin_select_submissions" on public.submissions;

-- Ksiądz czyta wszystkie POTWIERDZONE zgłoszenia — i tylko konto z listy
-- parish_admins. Zwykłe zalogowanie NIE daje tego prawa.
create policy "admin_select_submissions"
  on public.submissions for select to authenticated
  using (public.is_parish_admin() and status <> 'pending_confirmation');

drop policy if exists "admin_update_submissions" on public.submissions;

-- Ksiądz zmienia status sprawy, której parafianin faktycznie nadał bieg.
create policy "admin_update_submissions"
  on public.submissions for update to authenticated
  using (public.is_parish_admin() and status <> 'pending_confirmation')
  with check (public.is_parish_admin());
