-- Oznacza dane testowe z 20261221103000 jawnym prefiksem w tresci.
--
-- Powod (ustalenie F1 przegladu implementacji). Wiersze testowe mialy
-- realistyczne nazwiska i tresc kryzysowa, a trzy z nich plakietke "Pilne".
-- W panelu ksiedza nic nie odrozniao ich od prawdziwych zgloszen: ten sam
-- uklad, ten sam licznik, jedyny znacznik to domena e-mail drobnym drukiem.
-- Ryzyko nie polegalo na tym, ze ksiadz na nie odpowie, tylko ze prawdziwa
-- pilna sprawa utonie wsrod trzech falszywych — czyli dokladnie to, przed
-- czym broni FR-011.
--
-- Osobna migracja, a nie poprawka w 20261221103000: tamta jest juz zastosowana
-- na produkcji, a historia migracji jest niezmienna. Przy odtworzeniu bazy od
-- zera obie wykonaja sie po kolei i wynik bedzie ten sam.
--
-- Idempotentna: warunek `not like` sprawia, ze ponowne uruchomienie nie doklei
-- prefiksu drugi raz.
--
-- USUNIECIE danych po zakonczeniu testow (wiersz demo zostaje):
--   delete from public.submissions where email like '%@test.parafia.example';

update public.submissions
set message = '[DANE TESTOWE] ' || message
where email like '%@test.parafia.example'
  and message not like '[DANE TESTOWE]%';
