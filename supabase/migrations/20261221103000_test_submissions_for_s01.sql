-- Dane testowe do recznej weryfikacji S-01 (filtrowanie i sortowanie panelu).
--
-- Wstawione migracja, bo polityka anon_insert_submissions dopuszcza wylacznie
-- status `pending_confirmation` — migracja dziala rola uprzywilejowana i moze
-- ustawic `submitted` oraz `handled`. Ten sam zabieg co przy wierszu demo
-- (20261217190000_demo_submission_for_s06.sql).
--
-- Kazdy wiersz ma wlasny adres e-mail: wyzwalacz submissions_daily_limit
-- odrzuca czwarte zgloszenie z tego samego adresu w dobie.
--
-- Tekst bez polskich znakow — tak samo jak wiersz demo, zeby nie ryzykowac
-- kodowania przy transporcie migracji.
--
-- Dobor danych nie jest przypadkowy. Zeby kryterium 1.10 cokolwiek sprawdzalo,
-- sprawy pilne NIE moga lezec juz na gorze wedlug daty — inaczej "najnowsze"
-- i "pilne najpierw" daja ten sam wynik i test niczego nie dowodzi.
-- Dlatego najnowsze zgloszenie jest niepilne, a pilne sa rozsiane w glab listy.
--
--   kolejnosc "najnowsze"      -> 1, 2, 3, 4, 5, 6, 7, 8, 9
--   kolejnosc "pilne najpierw" -> 2, 5, 7, potem 1, 3, 4, 6, 8, 9
--
-- USUNIECIE po zakonczeniu testow (jednym poleceniem, wiersz demo zostaje):
--   delete from public.submissions where email like '%@test.parafia.example';

insert into public.submissions (email, full_name, category_id, is_urgent, status, message, created_at)
values
  -- 1. najnowsze, ale NIEpilne — to ono ustepuje miejsca przy "pilne najpierw"
  ('anna.k@test.parafia.example', 'Anna Kowalska', 'pogrzeb', false, 'submitted',
   'Prosze o kontakt w sprawie pogrzebu mojego taty. Akt zgonu mam juz z USC.', now() - interval '1 hour'),

  -- 2. pilne, kilka godzin pozniej — przy "pilne najpierw" wychodzi na szczyt
  ('jan.n@test.parafia.example', 'Jan Nowak', 'sakrament-chorych', true, 'submitted',
   'Mama jest w szpitalu w stanie ciezkim, prosze o sakrament chorych jeszcze dzis.', now() - interval '5 hours'),

  ('maria.w@test.parafia.example', 'Maria Wisniewska', 'intencje-mszalne', false, 'submitted',
   'Chcialabym zamowic msze w intencji rocznicy slubu, termin dowolny w przyszlym miesiacu.', now() - interval '1 day'),

  -- 4. juz obsluzone — sprawdza filtr etapu sprawy
  ('piotr.z@test.parafia.example', 'Piotr Zielinski', 'zaswiadczenia', false, 'handled',
   'Potrzebuje swiadectwa chrztu do dokumentow przedslubnych.', now() - interval '2 days'),

  -- 5. pilne i stare — dowodzi, ze "pilne najpierw" ignoruje date przy wynoszeniu na gore
  ('ewa.l@test.parafia.example', 'Ewa Lewandowska', 'kryzys-malzenski', true, 'submitted',
   'Prosze o pilna rozmowe, sytuacja w domu jest bardzo trudna i nie wiem do kogo sie zwrocic.', now() - interval '3 days'),

  ('tomasz.d@test.parafia.example', 'Tomasz Dabrowski', 'formalnosci-przedmalzenskie', false, 'submitted',
   'Chcielibysmy umowic sie na protokol przedslubny, slub planujemy na wrzesien.', now() - interval '4 days'),

  -- 7. pilne ORAZ obsluzone — sprawdza, ze filtry skladaja sie kumulatywnie
  ('katarzyna.m@test.parafia.example', 'Katarzyna Mazur', 'wsparcie-w-zalobie', true, 'handled',
   'Po smierci meza nie radze sobie zupelnie. Prosilabym o rozmowe.', now() - interval '5 days'),

  -- 8. niepotwierdzone — w panelu widoczne jako "Oczekuje na potwierdzenie"
  ('grzegorz.s@test.parafia.example', 'Grzegorz Szymanski', 'chrzest-dziecka', false, 'pending_confirmation',
   'Chcielibysmy ochrzcic corke, prosze o informacje jakie dokumenty przygotowac.', now() - interval '6 days'),

  -- 9. najstarsze — wychodzi na gore dopiero przy kolejnosci "najstarsze"
  ('agnieszka.p@test.parafia.example', 'Agnieszka Pawlak', 'grupy-parafialne', false, 'submitted',
   'Chcialabym dolaczyc do choru parafialnego, czy sa jeszcze wolne miejsca?', now() - interval '8 days');
