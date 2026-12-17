-- Uprawnienia tabelowe dla ról PostgREST.
--
-- RLS rozstrzyga, KTÓRE wiersze rola widzi. GRANT rozstrzyga, czy rola w ogóle
-- może dotknąć tabeli. Bez tego drugiego PostgREST zwraca 42501
-- „permission denied for table", nawet przy poprawnych politykach.
--
-- Supabase nadaje te uprawnienia automatycznie tabelom tworzonym przez rolę
-- `postgres`; migracja z `supabase db push` działa inną rolą, więc domyślne
-- uprawnienia się nie zastosowały.
--
-- Zakres jest celowo wąski i lustrzany wobec polityk z pierwszej migracji:
--   anon          -> tylko INSERT. Brak SELECT jest barierą prywatności z PRD.
--   authenticated -> SELECT i UPDATE, dodatkowo zawężone przez is_parish_admin().

grant insert on table public.submissions to anon;
grant select, update on table public.submissions to authenticated;

-- Odczyt własnego wiersza z listy administratorów (polityka admin_select_own_row).
grant select on table public.parish_admins to authenticated;
