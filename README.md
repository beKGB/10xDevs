# Strona Parafii

Parafianin opisuje prywatną sprawę przez formularz, potwierdza ją sześciocyfrowym kodem
z e-maila i dostaje prywatny link do sprawdzania statusu. Ksiądz loguje się do panelu,
filtruje listę i zamyka sprawę notatką. Produkt ma jednego odbiorcę i jedną parafię —
nie jest platformą wieloparafialną i nie ma nią być.

**Działa na produkcji:** https://parish-website.kris-devs.workers.dev

|            |                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Stack      | Astro 7 SSR · React 19 · Tailwind 4 · Supabase (Postgres + Auth + RLS) · Cloudflare Workers              |
| Skala      | 23 migracje SQL, 154 testy jednostkowe, 26 testów e2e                                                 |
| Ślad pracy | 10 zamkniętych zmian w `context/archive/`, mapa repozytorium, destylacja domeny, raport architektoniczny |

Projekt powstał w ramach kursu **10xDevs 4.0**. Repozytorium jest pisane tak, żeby czytał je
zarówno człowiek, jak i agent — stąd katalog `context/` opisany niżej.

---

## Gdzie co jest

Mapa dla kogoś, kto wchodzi tu pierwszy raz i chce sprawdzić konkretną rzecz.

| szukasz                               | patrz                                                                                                                                                                                                                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **kontroli dostępu**                  | `src/middleware.ts` (biegnie przy każdym żądaniu, chroni `/dashboard`) + polityki RLS w `supabase/migrations/` — uprawnienia są wymuszane przez bazę, nie przez aplikację                                                                           |
| **zarządzania danymi**                | tabela `submissions`: zapis `src/pages/api/submissions.ts`, odczyt `src/pages/dashboard.astro`, aktualizacja `src/pages/api/submissions/handle.ts`, kasowanie przez retencję `supabase/migrations/20261223090000_purge_unconfirmed_submissions.sql` |
| **logiki biznesowej**                 | limit 3 zgłoszeń na dobę z jednego adresu (wyzwalacz `enforce_daily_submission_limit`), kody potwierdzające z 30-minutową ważnością (`confirm_submission`), filtr wulgaryzmów (`src/lib/profanity.ts`), retencja niepotwierdzonych po 12 godzinach  |
| **dokumentów kontekstowych**          | `context/foundation/` — `prd.md`, `infrastructure.md`, `roadmap.md`, `tech-stack.md`, `test-plan.md`, `lessons.md`                                                                                                                                  |
| **testów z perspektywy użytkownika**  | `tests/e2e/` — 26 testów Playwright przechodzące pełne przepływy: wysłanie zgłoszenia, potwierdzenie kodem, panel księdza, usunięcie zgłoszenia, retencja                                                                                                               |
| **tego, jak to powstawało z agentem** | `context/` — patrz sekcja niżej                                                                                                                                                                                                                     |

---

## Katalog `context/` — ślad pracy z agentem

To nie jest zwykła dokumentacja. Każda zmiana w tym projekcie przechodziła przez cykl
**badanie → plan → implementacja → przegląd → archiwum**, a ślad każdego kroku zostaje w repo.

| katalog                       | co zawiera                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `context/foundation/`         | PRD, roadmapa, wybór stosu, plan testów, infrastruktura oraz `lessons.md` — rejestr powtarzalnych reguł wyciągniętych z własnych błędów |
| `context/archive/`            | **10 zamkniętych zmian**, każda z planem, raportem z przeglądu implementacji i decyzjami                                                |
| `context/changes/`            | zmiany w toku                                                                                                                           |
| `context/map/repo-map.md`     | mapa repozytorium — możliwości biznesowe, strefy ryzyka, co jest gorące i dlaczego                                                      |
| `context/domain/`             | destylacja domeny wg DDD: wszechobecny język, niezmienniki, rozjazdy model ↔ kod, plus `glossary.md` dla agenta                         |
| `context/audits/`             | audyt obserwowalności — gdzie kod ukrywał awarie produkcyjne                                                                            |
| `context/architect-report.md` | raport zbierający mapę, badanie, plan refaktoryzacji i notatki domenowe w jeden dokument                                                |

Dwa przykłady tego, co z tego wynikło:

- **`lessons.md`** niesie reguły, które kosztowały realny czas — na przykład to, że `npm`
  zapisuje opcjonalne zależności platformowe wedle systemu, na którym wygenerowano lockfile,
  przez co CI na Linuksie wywracał się po każdym `npm ci` z pliku zrobionego na Windowsie.
- **Raporty z przeglądów** w `context/archive/*/reviews/` zawierają ustalenia, które
  przeżyły wdrożenie i zostały znalezione dopiero później — razem z dowodem, jak je zmierzono.

---

## Uruchomienie lokalnie

Wymagane: Node.js w wersji z `.nvmrc`, Docker (dla lokalnego Supabase).

```bash
npm ci
cp .env.example .env            # uzupełnij SUPABASE_URL i SUPABASE_KEY
npx supabase start              # lokalny stos; migracje z supabase/migrations/ zastosują się same
npm run dev
```

Poświadczenia wypisane przez `supabase start` wpisz do `.env` **oraz** `.dev.vars` —
pierwszy czyta Node, drugi runtime Cloudflare.

Kanał e-mail jest opcjonalny: bez `BREVO_API_KEY` aplikacja działa, nie wysyła maili
i mówi o tym banerem konfiguracyjnym.

### Polecenia

| polecenie                           | co robi                                                         |
| ----------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                       | serwer deweloperski (runtime Cloudflare workerd)                |
| `npm run build` / `npm run preview` | build produkcyjny i jego podgląd                                |
| `npm run test`                      | testy jednostkowe (Vitest)                                      |
| `npm run test:e2e`                  | testy e2e (Playwright) — wymaga `.env.test`                     |
| `npm run lint` / `npm run format`   | ESLint z regułami typowanymi / Prettier                         |
| `npm run smoke`                     | przejście ścieżki logowania po HTTP; `BASE_URL` wskazuje serwer |

---

## CI/CD

Cztery workflow w `.github/workflows/`:

| workflow                 | kiedy               | co robi                                                                                                                                                                                                         |
| ------------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                 | push i PR na `main` | cztery joby: **ci** (audit, lint, `astro check`, build), **reviewer** (bramka pakietu recenzenta), **smoke** (lokalne Supabase + podgląd produkcyjny + e2e), **deploy** (`wrangler deploy`, wyłącznie z `main`) |
| `review.yml`             | PR na `main`        | **recenzent AI** — czyta diff, wystawia wiążący werdykt, komentuje PR i nadaje etykietę                                                                                                                         |
| `eval-reviewer.yml`      | ręcznie             | ewaluacje promptfoo mierzące jakość recenzji                                                                                                                                                                    |
| `publish-ai-toolkit.yml` | push na `main`      | publikacja pakietu `@bekgb/ai-toolkit` do GitHub Packages                                                                                                                                                       |

**Scalenie do `main` wdraża na produkcję.** Zasady pracy z pull requestami — razem
z dyscypliną weryfikacji (celowe zepsucie testu, „cisza w logu nie jest dowodem") — opisuje
[`CONTRIBUTING.md`](./CONTRIBUTING.md).

### Dwa osobne pakiety w tym repozytorium

- **`.github/actions/ai-reviewer/`** — agent recenzujący pull requesty. Własny `package.json`,
  lockfile i testy; jeździ wyłącznie na darmowych modelach, a gdy dostawca je dławi, schodzi
  łańcuchem zapasowym zamiast przechodzić na płatny.
- **`packages/ai-toolkit/`** — artefakty AI zespołu (skille i reguły) dystrybuowane jako
  pakiet npm przez GitHub Packages.

Oba mają własne bramki w CI i są opisane w [`CLAUDE.md`](./CLAUDE.md).

---

## Struktura

```
.
├── src/                      # aplikacja: strony, trasy API, middleware, komponenty
├── supabase/migrations/      # 23 migracje — schemat, polityki RLS, wyzwalacze, funkcje
├── tests/e2e/                # testy Playwright
├── context/                  # ślad pracy z agentem (patrz wyżej)
├── .github/
│   ├── workflows/            # CI/CD, recenzent AI, ewaluacje, publikacja pakietu
│   └── actions/ai-reviewer/  # pakiet agenta recenzującego
├── packages/ai-toolkit/      # pakiet npm z artefaktami AI
├── CLAUDE.md                 # instrukcje dla agentów pracujących w tym repo
└── CONTRIBUTING.md           # zasady pracy z pull requestami
```
