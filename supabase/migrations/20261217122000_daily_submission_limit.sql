-- S-05 (FR-005): najwyżej 3 zgłoszenia na dobę z jednego adresu e-mail.
--
-- Reguła żyje w wyzwalaczu, nie w kodzie aplikacji, z dwóch powodów:
--   1. rola anon nie ma prawa SELECT na submissions i mieć go nie powinna,
--      więc policzenie zgłoszeń po stronie klienta wymagałoby wystawienia
--      funkcji ujawniającej, ile razy pisał dany adres;
--   2. limit obowiązuje każdą ścieżkę zapisu, także przyszłe.
--
-- „Źródłem zgłoszeń" jest znormalizowany e-mail — decyzja z 2026-12-17,
-- udokumentowana w context/foundation/roadmap.md (S-05). Adres IP świadomie
-- odrzucono, bo oznaczałby przechowywanie danych osób pytających o spowiedź.
create or replace function public.enforce_daily_submission_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count integer;
begin
  select count(*) into recent_count
  from public.submissions
  where email = new.email
    and created_at >= now() - interval '1 day';

  if recent_count >= 3 then
    raise exception 'daily_submission_limit_reached'
      using errcode = 'P0001';
  end if;

  return new;
end
$$;

drop trigger if exists submissions_daily_limit on public.submissions;

create trigger submissions_daily_limit
  before insert on public.submissions
  for each row execute function public.enforce_daily_submission_limit();
