# Jak pracujemy z pull requestami

Ten dokument opisuje obieg zmian w tym repozytorium. Reguły nie są ogólną teorią gita —
każda wynika z konkretnej konfiguracji CI albo z pomyłki, która już się tu zdarzyła.

Konwencje kodu, komendy i architektura: `CLAUDE.md`. Powtarzające się reguły projektowe:
`context/foundation/lessons.md`.

## Dlaczego w ogóle gałąź

Trzy powody, wszystkie mierzalne w tym repozytorium:

1. **Push na `main` to natychmiastowe wdrożenie na produkcję.** `.github/workflows/ci.yml`
   ma job `deploy`, który odpala `wrangler deploy` przy każdym pushu na `main`. Między
   `git push` a żywą stroną nie ma żadnej bramki.
2. **Recenzent AI działa wyłącznie na pull requestach.** `.github/workflows/review.yml` ma
   trigger `on: pull_request`. Commit wepchnięty prosto na `main` **nie jest recenzowany
   wcale**.
3. **Cofnięcie kosztuje inaczej.** Zła gałąź to skasowana gałąź. Zły commit na `main` jest
   już wdrożony: potrzebny jest commit odwracający i kolejne wdrożenie, a pomiędzy nimi
   strona działa ze zepsutym kodem.

## Zanim zaczniesz

- Gałąź od `main`, nazwa z tym samym prefiksem co commity: `fix/…`, `feat/…`, `docs/…`,
  `chore/…`.
- **Jeden PR = jeden temat.** Dokumentacja osobno, kod aplikacji osobno, narzędzia
  (`.github/actions/ai-reviewer/`, `packages/ai-toolkit/`) osobno.

  > Zdarzyło się naprawdę: PR #1 niósł raport z analizy, a doszła do niego naprawa
  > recenzenta AI. Recenzent wystawił `fail` — nie za jakość kodu, tylko za to, że cztery
  > niezwiązane grupy zmian jechały pod jednym, nieprawdziwym opisem. Rozdzielenie na
  > PR #1 i PR #2 zajęło kilka minut; gdyby to poszło razem, przegląd każdej z tych rzeczy
  > byłby bezwartościowy.

- Commity w konwencji Conventional Commits. Treść commita mówi **dlaczego**, nie co —
  „co" widać w diffie.

## Opis PR-a

- **Opis musi być prawdziwy co do zawartości.** Zdanie „zero zmian w kodzie" przy zmienionej
  bramce CI jest powodem do odrzucenia niezależnie od jakości samego kodu.
- **Liczby w opisie muszą zgadzać się z plikami w diffie.** Recenzent to sprawdza: raz
  wytknął rozjazd „11 twierdzeń" w opisie wobec „12" we frontmatterze raportu.
- Napisz, czego PR **nie** robi i co świadomie zostaje na później. To jest tańsze niż
  tłumaczenie tego w komentarzach.
- Jeśli PR realizuje plan z `context/changes/<id>/plan.md`, podaj do niego ścieżkę —
  recenzja CI szuka planu i bez niego ocenia tylko kod, nie zgodność z zamiarem.

## Przed wysłaniem

Uruchom lokalnie:

```bash
npm run lint
npx astro check
npm run test
npm run build
```

Przy zmianach w kodzie aplikacji dodatkowo `npm run test:e2e` (wymaga `.env.test`).

Dwie pułapki specyficzne dla tego repozytorium:

- **Zmieniasz `.github/actions/ai-reviewer/src/`** → uruchom tam `npm run build`
  i **zacommituj `dist/review.js`**. GitHub uruchamia lokalną akcję prosto z drzewa, bez
  instalacji i bez budowania. Job `reviewer` wywróci się, jeśli bundle rozjedzie się ze
  źródłem.
- **Zmieniasz `packages/ai-toolkit/`** → podbij `version` w jego `package.json`, inaczej
  publikacja zostanie pominięta (to nie jest błąd, po prostu nic się nie wydarzy).

### Nowy test weryfikuj celowym zepsuciem

Zepsuj kod, który test ma chronić. Zobacz czerwony. Przywróć. **Zielony test, który nigdy
nie był czerwony, nie pilnuje niczego** — a wygląda identycznie jak taki, który pilnuje.

To nie jest formalność. Moduł logujący miał test kształtu wpisu i reguły prywatności, oba
zielone — ale testowały klucze **wymyślone na potrzeby testu**. Pole `provider_code` używane
w prawdziwym kodzie wpadało przez cały czas w redakcję i trafiało do produkcji jako
`<pominieto>`. Test zielenił się mimo to.

### Cisza nie jest dowodem

Jeśli dowodem poprawki ma być brak wpisu w logu albo brak błędu — wykaż osobno, że było co
zaobserwować. Weryfikacja poprawki w middleware pokazała „zero wpisów" i wyglądała na sukces,
a była bezwartościowa: stary serwer podglądu nadal działał i serwował kod sprzed poprawki,
podczas gdy sprawdzany był świeży, pusty plik logu. Wykryła to dopiero kontrola „czy serwer
w ogóle odpowiadał na żądania".

## Po wysłaniu

Czekaj na dwa checki:

| check | co robi | kiedy czerwony |
|---|---|---|
| `CI` | audit, lint, typecheck, build, smoke, testy pakietu recenzenta | którakolwiek bramka padnie |
| `AI Code Review` | recenzja diffu przez model | werdykt `fail` albo awaria przebiegu |

- **Werdykt `fail` blokuje merge.**
- **Awaria recenzenta nie jest Twoim błędem.** Darmowe modele bywają dławione przez dostawcę
  („temporarily rate-limited upstream") albo nie oddają poprawnego JSON-a. Ponów, dodając
  etykietę `ai-cr:review`.
- **Uwagi recenzenta weryfikuj, nie przyjmuj na wiarę.** Potrafi mieć rację w rzeczy, której
  nikt nie zauważył, i potrafi się mylić. Zdarzyło się jedno i drugie w tym samym dniu:
  dwóch recenzentów przeczyło sobie nawzajem co do tego samego warunku, a jeden opisał drogę
  ataku, którą blokował inny mechanizm. Rozstrzyga odczyt kodu, nie autorytet recenzenta.

## Merge

- Scalaj dopiero po zielonych checkach.
- **Merge na `main` = wdrożenie na produkcję.** Po scaleniu sprawdź, czy job `deploy` przeszedł
  i czy strona odpowiada:

  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" https://parish-website.kris-devs.workers.dev/
  ```

- Jeśli PR zamyka zmianę z `context/changes/`, po scaleniu uruchom `/10x-impl-review`,
  a potem `/10x-archive`.

## Czego nie robimy

- Nie commitujemy prosto na `main`.
- Nie obchodzimy bramek: `--no-verify`, wyłączanie reguły lintera dla wygody, osłabianie
  asercji, żeby test przeszedł. Jeśli bramka przeszkadza, popraw kod albo zmień bramkę
  świadomie i z uzasadnieniem w commicie.
- Nie piszemy identyfikatora modelu OpenRoutera z pamięci — pobierz
  `https://openrouter.ai/api/v1/models` i sprawdź `pricing` oraz `supported_parameters`.
- Nie wysyłamy do logów treści zgłoszenia, notatki księdza ani adresu parafianina. Bariera
  prywatności z PRD obejmuje także logi; pilnuje jej `src/lib/logging.ts`.
