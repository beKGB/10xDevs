-- F-01: magazyn zgłoszeń z regułą prywatności wymuszaną przez bazę.
--
-- Bariera ochronna z PRD (§Non-Functional Requirements): "treść prywatnego
-- zgłoszenia nie jest widoczna dla nikogo poza księdzem, na żadnym etapie
-- procesu". Egzekwuje to RLS, nie kod aplikacji — nawet błąd w zapytaniu po
-- stronie serwera nie ujawni treści anonimowemu użytkownikowi.
--
-- Model ról z §Access Control jest płaski i dwuosobowy:
--   anon                -> parafianin bez konta; MOŻE wstawić zgłoszenie, NIE MOŻE go odczytać
--   ksiądz (administrator) -> MOŻE czytać i aktualizować wszystkie zgłoszenia
--
-- UWAGA: rola `authenticated` NIE wystarcza jako tożsamość księdza. Publiczna
-- rejestracja jest osiągalna (`/auth/signup`, `enable_signup = true`), więc
-- polityka oparta na samym `authenticated` pozwoliłaby dowolnej osobie założyć
-- konto i odczytać wszystkie prywatne zgłoszenia. Uprawnienia administratora
-- wynikają z jawnej listy `parish_admins`, nie z faktu bycia zalogowanym.
--
-- Odczyt statusu przez unikalny link (FR-006) celowo NIE jest tu rozwiązany:
-- to zakres S-04 i wymaga osobnego mechanizmu tokenowego, nie poluzowania RLS.

-- Jawna lista kont z uprawnieniami księdza. Pusta tabela oznacza, że nikt nie
-- czyta zgłoszeń — bezpieczny stan domyślny.
create table if not exists public.parish_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.parish_admins enable row level security;

-- Administrator widzi wyłącznie własny wpis; nikt inny nie widzi nic.
create policy "admin_select_own_row"
  on public.parish_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- SECURITY DEFINER omija RLS na parish_admins, dzięki czemu polityki tabeli
-- submissions nie wpadają w rekurencję przy sprawdzaniu uprawnień.
create or replace function public.is_parish_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.parish_admins where user_id = auth.uid());
$$;

revoke execute on function public.is_parish_admin() from public;
grant execute on function public.is_parish_admin() to authenticated;

create table if not exists public.submissions (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  -- FR-002: e-mail wymagany, imię i nazwisko opcjonalne
  email           text not null,
  full_name       text,
  -- FR-002: rodzaj sprawy wybierany z listy; wartości w src/lib/categories.ts
  category_id     text not null,
  message         text not null,
  is_urgent       boolean not null default false,
  -- pending_confirmation -> S-01 (tu); submitted -> S-03; handled -> S-06
  status          text not null default 'pending_confirmation',
  constraint submissions_status_check
    check (status in ('pending_confirmation', 'submitted', 'handled')),
  constraint submissions_email_not_blank check (length(btrim(email)) > 0),
  constraint submissions_message_not_blank check (length(btrim(message)) > 0)
);

-- Panel księdza listuje od najnowszych (FR-008).
create index if not exists submissions_created_at_idx
  on public.submissions (created_at desc);

-- FR-005: limit liczony po znormalizowanym adresie e-mail w oknie dobowym.
create index if not exists submissions_email_created_at_idx
  on public.submissions (email, created_at desc);

alter table public.submissions enable row level security;

-- Polityki granularne: osobno per operacja, per rola.

-- Parafianin bez konta może złożyć zgłoszenie.
create policy "anon_insert_submissions"
  on public.submissions for insert to anon
  with check (status = 'pending_confirmation');

-- ...ale nie może odczytać żadnego, również własnego. To jest bariera prywatności.
-- Brak polityki SELECT dla roli anon jest tu celowy i nie wolno go "naprawiać".

-- Ksiądz czyta wszystkie zgłoszenia — ale tylko konto z listy parish_admins.
-- Zwykłe zalogowanie NIE daje tego prawa.
create policy "admin_select_submissions"
  on public.submissions for select to authenticated
  using (public.is_parish_admin());

-- Ksiądz zmienia status (S-06: oznaczenie jako obsłużone).
create policy "admin_update_submissions"
  on public.submissions for update to authenticated
  using (public.is_parish_admin()) with check (public.is_parish_admin());

-- Usuwanie nie jest przewidziane dla żadnej roli — brak polityki DELETE.
