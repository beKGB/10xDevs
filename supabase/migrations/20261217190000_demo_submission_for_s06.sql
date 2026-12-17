-- Jedno zgłoszenie demonstracyjne w stanie `submitted`, żeby panel księdza miał
-- co pokazać i żeby dało się sprawdzić S-06 (oznaczanie jako obsłużone).
--
-- Wstawione migracją, bo polityka anon_insert_submissions dopuszcza wyłącznie
-- status `pending_confirmation` — i słusznie. Migracja działa rolą uprzywilejowaną.
--
-- Do usunięcia po sprawdzeniu panelu.
insert into public.submissions (email, full_name, category_id, message, is_urgent, status, access_token)
values (
  'demo@parafia.example',
  'Maria Demonstracyjna',
  'intencje-mszalne',
  'Prosze o msze swieta w intencji mojej mamy, w najblizsza niedziele. To zgloszenie sluzy do sprawdzenia panelu — mozna je oznaczyc jako obsluzone i usunac.',
  false,
  'submitted',
  gen_random_uuid()
);
