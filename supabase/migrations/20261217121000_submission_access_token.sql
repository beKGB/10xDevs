-- S-04 (FR-006): unikalny link do sprawdzania statusu zgłoszenia.
--
-- Token jest osobną kolumną, nie identyfikatorem wiersza — dzięki temu id
-- pozostaje wewnętrzne, a token można w przyszłości unieważnić bez ruszania
-- klucza głównego.
alter table public.submissions
  add column if not exists access_token uuid not null default gen_random_uuid();

create unique index if not exists submissions_access_token_idx
  on public.submissions (access_token);

-- Odczyt statusu przez anonimowego parafianina.
--
-- Bariera prywatności z PRD: „link może pokazywać tylko status, nie treść
-- zgłoszenia". Funkcja celowo NIE zwraca kolumn `message`, `email` ani
-- `full_name` — nawet gdyby ktoś przechwycił link, nie pozna treści sprawy.
-- SECURITY DEFINER jest konieczne, bo rola anon nie ma prawa SELECT na tabeli
-- i mieć go nie powinna.
create or replace function public.submission_status(token uuid)
returns table (status text, created_at timestamptz, category_id text, is_urgent boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.status, s.created_at, s.category_id, s.is_urgent
  from public.submissions s
  where s.access_token = token;
$$;

revoke execute on function public.submission_status(uuid) from public;
grant execute on function public.submission_status(uuid) to anon, authenticated;
