-- Usunięcie zgłoszenia użytego do końcowego testu pełnej pętli
-- (formularz → kod e-mailem → potwierdzenie → panel księdza).
delete from public.submissions where full_name = 'Test Koncowy';
