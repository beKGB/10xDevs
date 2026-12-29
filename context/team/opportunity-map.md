---
title: Mapa okazji — tarcia warte helpera
created: 2026-12-29
type: opportunity-map
---

# Mapa okazji

> Ćwiczenie z lekcji **AI Internal Builders** (M5L1). Nie jest to projekt na odznakę —
> 10xChampion zdobywa się pipeline'em (M5L2+M5L3) albo rejestrem paczek (M5L4), a oba
> w tym repozytorium już istnieją.
>
> **Sygnały są prawdziwe i pochodzą z tego projektu**, nie z listy typowych bolączek
> zespołowych. Każdy ma datę i ślad w repozytorium. Lekcja ostrzega przed sygnałami
> brzmiącymi jak życzenia („zróbmy dashboard", „przydałby się agent") — stąd ta dyscyplina.

## Cztery sygnały tarcia

### S-1. Dokumenty kontekstowe cicho rozjeżdżają się z kodem

| pole                             | treść                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sygnał tarcia**                | Dokumenty podają liczby i odnośniki, które przestały być prawdziwe, i **nic tego nie zauważa**. Zmierzone 2026-12-29 w jednym przejściu: raport architektoniczny mówił o 20 migracjach (jest 22), README o 19 testach e2e (jest 20), `change.md` recenzenta o progu 120 000 znaków (podniesiony po pomiarze), tabela modeli opisywała skład ewaluacji sprzed zmiany. Wcześniej, 2026-12-28: komentarz w `dashboard.astro` odsyłał do `supabase.ts:9`, gdy właściwa linia to `:19`. |
| **SaaS / domyślna odpowiedź**    | Brak. Linter sprawdza kod, nie zdania o kodzie. Recenzent AI widzi diff, więc nie wie, że liczba w pliku, którego nikt nie tknął, właśnie przestała być prawdziwa.                                                                                                                                                                                                                                                                                                                 |
| **Cienki helper**                | Skrypt wyciągający z `context/**/*.md` twierdzenia sprawdzalne maszynowo — odnośniki `plik:linia`, liczby przy znanych rzeczownikach („migracji", „testów") — i konfrontujący je z repozytorium.                                                                                                                                                                                                                                                                                   |
| **Pierwsza użyteczna wersja**    | Tylko odnośniki `plik:linia`: czy plik istnieje i czy ma tyle linii. Nic więcej. Raport na stdout, kod wyjścia 1 przy rozjeździe.                                                                                                                                                                                                                                                                                                                                                  |
| **Ryzyko danych**                | Żadne — czyta wyłącznie własne repozytorium, nie wychodzi do sieci.                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Kierunek, jeśli się sprawdzi** | Bramka w CI na `context/**`, potem liczby, potem to samo w repozytoriach firmowych.                                                                                                                                                                                                                                                                                                                                                                                                |

### S-2. Nie wiadomo, czy bramka jakości cokolwiek zatrzymuje

| pole                             | treść                                                                                                                                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sygnał tarcia**                | Recenzent AI wydał **18 werdyktów i wszystkie brzmiały `pass`**. Pierwszy `fail` pojawił się 2026-12-29 i okazał się fałszywie pozytywny. Z samych PR-ów nie da się odróżnić „kod był dobry" od „recenzent stempluje". |
| **SaaS / domyślna odpowiedź**    | Częściowo rozwiązane: ewaluacje promptfoo na spreparowanych diffach. Działają, ale uruchamia się je ręcznie i czerpią z tej samej darmowej puli co recenzje.                                                           |
| **Cienki helper**                | Zestawienie werdyktów w czasie: ile `pass`, ile `fail`, ile przebiegów w ogóle nie dało recenzji przez dławienie.                                                                                                      |
| **Pierwsza użyteczna wersja**    | `gh` plus kilkanaście linii: historia etykiet `ai-cr:*` na zamkniętych PR-ach jako tabela.                                                                                                                             |
| **Ryzyko danych**                | Żadne — metadane publicznego repozytorium.                                                                                                                                                                             |
| **Kierunek, jeśli się sprawdzi** | Sygnał „od N PR-ów zero `fail`" jako powód do uruchomienia ewaluacji, zamiast pamiętania o nich.                                                                                                                       |

### S-3. Stan przerobienia materiału nie wynika z niczego

| pole                             | treść                                                                                                                                                                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sygnał tarcia**                | Odpowiedź na pytanie „czy wszystko z kursu jest zrobione" wymagała 2026-12-29 pobrania 27 lekcji, wyciągnięcia z nich tekstu i ręcznego porównania z repozytorium. Zajęło to godziny i wykryło **cztery** niewykonane ćwiczenia. |
| **SaaS / domyślna odpowiedź**    | Platforma kursu ma oznaczenie „Ukończone", ale dotyczy **obejrzenia lekcji**, nie wykonania zadania w repozytorium. To dwie różne rzeczy i to właśnie jest luka.                                                                 |
| **Cienki helper**                | Lista „lekcja → oczekiwany artefakt → czy istnieje w repo" jako jeden plik i jeden skrypt.                                                                                                                                       |
| **Pierwsza użyteczna wersja**    | Zwykła tabela w markdownie plus `test -f` po ścieżkach. Nie potrzeba do tego modelu.                                                                                                                                             |
| **Ryzyko danych**                | Żadne.                                                                                                                                                                                                                           |
| **Kierunek, jeśli się sprawdzi** | Ten sam wzorzec dla firmowych list kontrolnych — onboarding, wymogi audytowe.                                                                                                                                                    |

### S-4. Artefakty AI kopiowane między repozytoriami ręcznie

| pole                             | treść                                                                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Sygnał tarcia**                | Skille i reguły żyją w jednym repozytorium; drugi projekt musiałby je skopiować. Po miesiącu nikt nie wie, która wersja obowiązuje. |
| **SaaS / domyślna odpowiedź**    | npm plus GitHub Packages — i to jest odpowiedź wystarczająca.                                                                       |
| **Cienki helper**                | Nie trzeba: **już zbudowany**. `@bekgb/ai-toolkit@0.1.0`, opublikowany 2026-12-23.                                                  |
| **Pierwsza użyteczna wersja**    | Istnieje. Brakuje jedynego dowodu, że mechanizm żyje: **drugiego repozytorium, które go instaluje**.                                |
| **Ryzyko danych**                | Pakiet jest publiczny, bo dziedziczy widoczność repozytorium — nie wolno tam wkładać niczego z pracy.                               |
| **Kierunek, jeśli się sprawdzi** | Prywatne repozytorium firmowe jako pierwszy prawdziwy konsument.                                                                    |

## Wybrany helper

Lekcja każe wybrać **jeden** sygnał: powtarzalny, łączący co najmniej dwa źródła informacji
i sprawdzalny w pierwszej wersji bez budowania produktu. Wybieram **S-1**.

**Dlaczego nie pozostałe.** S-4 jest już zbudowany i czeka wyłącznie na konsumenta. S-2 i S-3
są jednorazowe albo bardzo rzadkie — S-3 wykonuje się raz na kurs, a cena ręcznego przejścia,
choć wysoka, zdarza się jeden raz. S-1 jest jedyny, który **narasta z każdym tygodniem**:
im więcej dokumentów, tym więcej zdań, które mogą po cichu przestać być prawdziwe.

```
Helper:
  straznik-odnosnikow

Czyta:
  pliki markdown w context/ oraz repozytorium git, w którym stoją

Zwraca:
  listę odnośników plik:linia, które nie wskazują już tego, co opisują —
  bo plik zniknął albo jest krótszy niż podana linia; kod wyjścia 1 przy rozjeździe

Nie robi:
  nie sprawdza, czy TREŚĆ w tej linii nadal pasuje do zdania w dokumencie
  (to wymaga modelu, czyli kosztu i niepewności — pierwsza wersja ma być
  deterministyczna i darmowa); nie poprawia dokumentów; nie wychodzi do sieci

Ryzyko danych:
  żadne — czyta wyłącznie własne repozytorium
```

**Dlaczego pierwsza wersja celowo nie używa modelu.** Sprawdzenie „czy plik ma tyle linii"
jest deterministyczne, kosztuje zero i łapie najczęstszy przypadek: kod się przesunął,
odnośnik został. Wersja z modelem łapałaby więcej, ale jej wynik trzeba by weryfikować —
a helper, któremu się nie ufa, nie oszczędza czasu.

**Jak poznam, że się nie sprawdził.** Jeśli przy pierwszym uruchomieniu na obecnym `context/`
zwróci zero rozjazdów, to znaczy, że mierzy coś, co już nie boli, i nie warto go rozwijać.
To sprawdzenie jest warunkiem, nie formalnością.
