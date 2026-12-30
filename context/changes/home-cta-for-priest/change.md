---
title: Strona główna przestaje zapraszać księdza do pisania do samego siebie
created: 2026-12-30
status: wdrożone
---

# Wezwanie do działania zależne od roli, nie od zalogowania

## Objaw

Ksiądz z aktywną sesją wchodzi na stronę główną i widzi: „Masz sprawę do księdza?
Nie musisz czekać w kolejce" oraz przycisk „Napisz zgłoszenie do księdza".
Strona jest napisana do parafianina, więc mówi nieprawdę o tym, kto tu jest kim.
Nic się przez to nie psuło — wiersz by powstał, ksiądz by go u siebie zobaczył —
ale produkt wyglądał na niedokończony.

## Czego NIE wolno było zrobić

Napraszał się warunek `if (Astro.locals.user)`. **Byłby błędny.** Rejestracja
jest publicznie dostępna (`/auth/signup`), a parafianin z kontem składa
zgłoszenia na dokładnie tych samych prawach co anonimowy — to świadoma naprawa
awarii z produkcji, opisana w `20261221170000_authenticated_insert_submissions.sql`.
Zabranie formularza każdemu zalogowanemu cofnęłoby tamtą naprawę i przywróciło
ten sam błąd w nowej postaci: tym razem nie komunikatem o niepowodzeniu zapisu,
tylko zniknięciem jedynej drogi do formularza (FR-001).

Rozstrzyga więc `is_parish_admin()` — to samo źródło uprawnień co w panelu.

## Co zostało zrobione

- `src/pages/index.astro` pyta o `is_parish_admin()` **wyłącznie przy aktywnej
  sesji**. Anonimowy odwiedzający, czyli praktycznie każdy, kto tu trafia, nie
  płaci za to ani jednym zapytaniem.
- Przy awarii RPC strona **fail open** — wraca do publicznej postaci. Odwrotnie
  niż w panelu, gdzie awaria sprawdzenia musi stronę zatrzymać: tam chodzi
  o dostęp do cudzych danych, tutaj o brzmienie przycisku. Lepiej pokazać
  księdzu zbędny formularz niż zabrać parafianinowi FR-001.
- `src/components/Welcome.astro` dostaje `jestKsiedzem` i zamienia dwa akapity
  oraz przycisk na „Przejdź do panelu księdza".
- Nowy obszar logu `home`.

## Weryfikacja

`astro check` 0 błędów · `lint` czysto · `npm test` 154 · `build` przechodzi ·
`playwright test` **26 zielonych** (było 23).

**Celowe zepsucie** — warunek uproszczony do `Boolean(Astro.locals.user)`:
zaczerwieniło się 4.3 („zalogowany parafianin NADAL dostaje drogę do
formularza"), czyli dokładnie ten przypadek, dla którego ten plik powstał.

## Czego nauczyło celowe zepsucie

Pierwszy przebieg zepsucia zaczerwienił **dwa** testy, nie jeden: razem z 4.3
padło 4.1 „odwiedzający bez sesji". To był błąd w teście, nie w kodzie. Projekt
`e2e` wstrzykuje zapisaną sesję domyślnie (`playwright.config.ts:49-53`), więc
„odwiedzający bez sesji" był zalogowany i sprawdzał to samo co 4.3. Konwencja
była udokumentowana w konfiguracji od dawna — przeoczyłem ją, a wyłapał ją
dopiero pomiar. Test ma teraz jawne `test.use({ storageState: … })`.

To jest argument za samą praktyką: bez celowego zepsucia zestaw byłby zielony
i wyglądałby na kompletny, mając jeden przypadek zdublowany i żadnego
sprawdzającego ścieżkę anonimową.

## Czego ta zmiana nie robi

Topbar nadal pokazuje odnośnik „Panel księdza" **każdemu** zalogowanemu, także
parafianinowi z kontem, który po kliknięciu dostaje ramkę „To konto nie ma
uprawnień do zgłoszeń". To jest uczciwe wyjaśnienie, nie awaria, więc zostaje —
ale gdyby kiedyś porządkować nawigację, to jest następne miejsce.
