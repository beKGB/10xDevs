---
artifact: domain-glossary
created: 2026-12-22
source: context/domain/domain-distillation.md
---

# Glosariusz: Strona Parafii

Tych słów używaj w kodzie, testach, commitach i rozmowie. Gdy nazwa w kodzie różni się od
terminu, w **nowym** kodzie wygrywa termin; przemianowanie starego kodu to osobna decyzja.

## Zgłoszenie (sprawa parafianina)

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **zgłoszenie** | prywatna sprawa, którą parafianin przekazuje księdzu: adres, opcjonalne imię i nazwisko, rodzaj sprawy, treść, opcjonalne „pilne" | `submissions`, `Submission` | „wiadomość", „zapytanie", „ticket", „sprawa" jako nazwa encji (sprawa to potoczny synonim, nie termin) |
| **treść zgłoszenia** | to, co parafianin napisał — najściślej chroniona dana w produkcie | kolumna `message` | „wiadomość", „opis", „komentarz" |
| **parafianin** | osoba wysyłająca zgłoszenie; nie ma konta i nigdy nie będzie go mieć | *brak w kodzie* — dostęp rolą `anon`, w UI druga osoba („Twoje zgłoszenie") | „użytkownik", „klient", „petent", „nadawca" |
| **ksiądz** | jedyny odbiorca zgłoszeń; loguje się do panelu | `parish_admins`, `is_parish_admin()`, `isAdmin` | „admin" bez doprecyzowania, „moderator", „operator" |
| **parafia** | jedna, konkretna parafia — produkt nie jest wieloparafialny | *brak w kodzie* — nie ma `parish_id` i nie powinno być, dopóki Non-Goal obowiązuje | „organizacja", „tenant", „klient" |
| **rodzaj sprawy** | kategoria wybierana z zamkniętej listy czterech grup | `category_id`, `CATEGORY_GROUPS`, `CATEGORY_IDS` | „typ", „temat", „tag", „etykieta" |
| **kod weryfikacyjny** | sześć cyfr wysłanych e-mailem; wpisanie go potwierdza zgłoszenie | `confirmation_code` (ważność: `code_expires_at`) | „kod" bez przymiotnika (w kodzie znaczy też kod błędu formularza i kod OAuth), „OTP", „PIN" |
| **link do statusu** | prywatny adres z tokenem, pod którym parafianin sprawdza, co się dzieje z jego sprawą | `access_token`, funkcja `submission_status()` | „link do zgłoszenia" (nie prowadzi do treści), „token" bez doprecyzowania |
| **status zgłoszenia** | jeden z trzech stanów cyklu życia sprawy | kolumna `status`, typ `SubmissionStatus` | „etap sprawy" (tak jest dziś w panelu, ale to druga nazwa tego samego), „stan" mylony z kodem HTTP |
| **oczekuje na potwierdzenie** | zgłoszenie zapisane, ale parafianin nie wpisał jeszcze kodu; ksiądz go nie widzi | `pending_confirmation` | „Czeka na potwierdzenie" / „Oczekuje na potwierdzenie" używane wymiennie — wybierz jedno brzmienie dla obu widoków |
| **potwierdzone** | parafianin wpisał poprawny kod; sprawa jest u księdza | `submitted` | **trzy nazwy tego samego stanu dziś:** `submitted`, „Nowe" (panel), „U księdza" (parafianin) |
| **obsłużone** | ksiądz zamknął sprawę, opcjonalnie z notatką | `handled` | „zamknięte", „rozwiązane", „done" |
| **odrzucone jako obraźliwe** | treść nie przeszła filtru; **wiersz nie powstaje** — to koniec drogi bez stanu w bazie | brak wartości w `status`; strona `/zgloszenie/odrzucone`, `rejectionEmail()` | nie nazywaj tego statusem ani nie dodawaj dla tego wartości do `status` bez decyzji produktowej |
| **„pilne"** | znacznik ustawiany przez parafianina; po wycofaniu FR-010 **wyłącznie wizualny** | `is_urgent` | „priorytet", „eskalacja" — i nie obiecuj, że wyzwala powiadomienie, bo nie wyzwala |

## Skrzynka księdza

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **panel** | widok, w którym ksiądz przegląda, filtruje i zamyka sprawy | `/dashboard`, `src/pages/dashboard.astro` | „admin panel", „backoffice", „CMS" |
| **notatka** | krótki ślad, co ksiądz zrobił ze sprawą; widoczna wyłącznie dla niego, maks. 500 znaków, pusta zapisuje się jako `null` | `handling_note`, `normalizeHandlingNote()` | „komentarz", „odpowiedź" (notatka nigdy nie trafia do parafianina) |
| **obsłużenie sprawy** | przestawienie zgłoszenia w stan `handled`; zapis samej notatki tego **nie** robi | `action=handle`, zmienna `closing` | „handle" jako nazwa stanu — `handled` to stan, `handle` to czynność |

## Ochrona przed nadużyciem

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **limit dobowy** | najwyżej 3 zgłoszenia z jednego źródła; dziś okno przesuwne 24 h, nie kalendarzowe | wyzwalacz `submissions_daily_limit`, `enforce_daily_submission_limit()` | „rate limit" bez doprecyzowania, „throttling" |
| **źródło** | to, po czym liczy się limit; dziś **adres e-mail**, choć PRD nigdy tego nie zapisał | *brak nazwy w kodzie* — porównanie `new.email` w wyzwalaczu | „IP", „użytkownik", „sesja" — żadne z nich nie jest tu źródłem |
| **filtr wulgaryzmów** | sprawdzenie treści **przed** zapisem; świadomie liberalne — fałszywe odrzucenie prawdziwej sprawy jest gorsze niż przepuszczony wulgaryzm | `containsProfanity()`, `src/lib/profanity.ts` | „moderacja", „cenzura", „AI content filter" (to lista rdzeni, nie model) |

## Bariera prywatności

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **bariera prywatności** | treść zgłoszenia, adres i nazwisko parafianina nie są widoczne dla nikogo poza księdzem — na żadnym etapie, **wliczając logi** | brak polityki SELECT dla `anon`; `submission_status()` nie zwraca treści; `ZAKAZANE_KLUCZE` w `src/lib/logging.ts` | „RODO", „compliance" — to jest reguła produktu, nie zgodność formalna |
| **klucze zakazane w logu** | nazwy pól, których wartość nigdy nie trafia do wpisu logu; filtr mieszka w module logującym, nie w dyscyplinie wywołujących | `ZAKAZANE_KLUCZE`, `sanitizeContext()` | „redakcja", „maskowanie" — maskowanie wobec użytkownika to co innego niż niezapisywanie w logu (L-04) |

## Świat parafii (słownik rodzajów spraw)

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **sprawy sakramentalne i duchowe** | spowiedź, kierownictwo duchowe, sakrament chorych, modlitwa i błogosławieństwo | grupa `sakramentalne` | „religijne", „duchowe" jako jedyne określenie |
| **sprawy kancelaryjne** | intencje mszalne, formalności przedmałżeńskie, chrzest dziecka, pogrzeb, zaświadczenia | grupa `kancelaryjne` | „administracyjne" (to osobna grupa), „formalności" |
| **poradnictwo i rozmowy wspierające** | kryzys małżeński, wsparcie w żałobie, poradnictwo moralne | grupa `poradnictwo` | „terapia", „wsparcie psychologiczne" — ksiądz nie jest terapeutą |
| **sprawy administracyjne i społeczne** | grupy parafialne, sprawy charytatywne | grupa `administracyjne` | „inne", „pozostałe" |
| **zgłoszenie chrztu / zgłoszenie zgonu** | akt w świecie parafii, nazwa podkategorii — **nie** encja systemu | `chrzest-dziecka`, `pogrzeb` | nie myl z „zgłoszeniem" w znaczeniu encji |

## Dostęp księdza (generyczne — nazwy tylko tam, gdzie kod jest niespójny)

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **uprawnienie księdza** | płynie z wpisu w `parish_admins`, **nie** z samego zalogowania | `is_parish_admin()` | „rola authenticated", „rola admin" — publiczna rejestracja jest otwarta, więc konto nic nie znaczy |
| **kod logowania** | jednorazowy kod OAuth z linku Supabase przy resecie hasła | `searchParams.get("code")` w `src/middleware.ts` | „kod" bez doprecyzowania — w tym repo to słowo znaczy trzy różne rzeczy |

## Platforma i obserwowalność (generyczne)

| termin | znaczy | nazwa w kodzie | nie nazywaj tego |
|---|---|---|---|
| **kod odpowiedzi** | status HTTP; 5xx wyłącznie dla awarii infrastruktury, błąd użytkownika i odmowa RLS zostają na 302 | `status_code` w logu, `serviceUnavailable()` | „status" bez doprecyzowania — `status` to stan zgłoszenia |
| **obszar logu** | pierwszy człon wpisu, mówiący skąd pochodzi zdarzenie | `LogArea` w `src/lib/logging.ts` | „moduł", „kategoria", „tag" |
