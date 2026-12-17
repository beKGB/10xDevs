-- S-03 (FR-003, FR-004): kod weryfikacyjny potwierdzający zgłoszenie.
--
-- Kryterium akceptacji US-01: „zgłoszenie nie trafia do systemu bez poprawnie
-- wpisanego kodu weryfikacyjnego z e-maila". Dlatego status startowy to
-- pending_confirmation, a dopiero poprawny kod przestawia go na submitted.
--
-- Wymaganie niefunkcjonalne: kod traci ważność po ograniczonym czasie.
-- Przyjęto 30 minut — na tyle długo, żeby zdążyć wyjąć maila ze spamu,
-- na tyle krótko, żeby przechwycona skrzynka nie dawała bezterminowego dostępu.
alter table public.submissions
  add column if not exists confirmation_code text,
  add column if not exists code_expires_at timestamptz;

-- Potwierdzenie zgłoszenia przez anonimowego parafianina.
--
-- SECURITY DEFINER, bo rola anon nie ma ani SELECT, ani UPDATE na tabeli
-- i mieć nie powinna. Funkcja jest jedyną furtką i robi dokładnie jedną rzecz.
-- Zwraca kod tekstowy zamiast rzucać wyjątkiem, żeby aplikacja mogła pokazać
-- parafianinowi zrozumiały komunikat zamiast błędu bazy.
create or replace function public.confirm_submission(token uuid, code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  row_record public.submissions%rowtype;
begin
  select * into row_record from public.submissions where access_token = token;

  if not found then
    return 'not_found';
  end if;

  if row_record.status <> 'pending_confirmation' then
    return 'already_confirmed';
  end if;

  if row_record.code_expires_at is null or row_record.code_expires_at < now() then
    return 'expired';
  end if;

  if row_record.confirmation_code is distinct from code then
    return 'invalid_code';
  end if;

  -- Kod kasujemy od razu: jednorazowy z definicji, a jego przechowywanie po
  -- użyciu nie daje nic poza dodatkową rzeczą do wycieknięcia.
  update public.submissions
     set status = 'submitted',
         confirmation_code = null,
         code_expires_at = null
   where id = row_record.id;

  return 'ok';
end
$$;

revoke execute on function public.confirm_submission(uuid, text) from public;
grant execute on function public.confirm_submission(uuid, text) to anon, authenticated;
