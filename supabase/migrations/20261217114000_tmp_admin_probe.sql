-- TYMCZASOWA sonda weryfikacyjna — usuwana natychmiast w kolejnej migracji.
-- Zwraca wyłącznie liczby, nigdy adresów ani treści zgłoszeń.
create or replace function public.tmp_admin_probe()
returns table (admins integer, users integer, submissions integer)
language sql stable security definer set search_path = public, auth as $$
  select (select count(*)::int from public.parish_admins),
         (select count(*)::int from auth.users),
         (select count(*)::int from public.submissions);
$$;
grant execute on function public.tmp_admin_probe() to anon;
