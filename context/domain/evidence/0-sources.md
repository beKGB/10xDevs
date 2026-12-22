# Inwentaryzacja źródeł — zakres kodu, stos, warstwy

> **Uwaga dla czytających agentów kodowych.** Ten plik **celowo nie zawiera ani
> jednego terminu domenowego**. Opisuje wyłącznie, gdzie leży kod i z czego jest
> zbudowany. Nazwy, których szukacie, macie odkryć w kodzie — nie potwierdzić tutaj.

- repo_root: `C:\NODE\szkolenie_10xdevs\10xDevs`
- HEAD: `59a4b3f`
- drzewo robocze: czyste (0 niezacommitowanych zmian)
- zakres kodu: **całe repozytorium** (brak `--root`)
- język raportu: polski

## Stos technologiczny

Z `package.json`, `astro.config.mjs`, `wrangler.jsonc`:

| Warstwa | Technologia |
|---|---|
| framework aplikacji | Astro 7, tryb `output: "server"` — pełny SSR, brak stron statycznych |
| wyspy interaktywne | React 19, wyłącznie tam, gdzie potrzebna interakcja |
| style | Tailwind 4, komponenty shadcn/ui („new-york") |
| walidacja wejścia | zod |
| baza i uwierzytelnianie | Supabase (Postgres + GoTrue), klient `@supabase/ssr` z sesją w ciasteczkach |
| runtime produkcyjny | Cloudflare Workers, adapter `@astrojs/cloudflare` |
| testy jednostkowe | Vitest, środowisko `jsdom`, pliki kolokowane `*.test.ts` |
| testy przeglądarkowe | Playwright |
| CI/CD | GitHub Actions, wdrożenie przez `cloudflare/wrangler-action` |

## Gdzie leży każda warstwa

| Warstwa | Lokalizacja | Liczba plików |
|---|---|---|
| punkty wejścia HTTP — strony | `src/pages/**/*.astro` | 14 |
| punkty wejścia HTTP — endpointy | `src/pages/api/**/*.ts` | 8 |
| middleware żądania | `src/middleware.ts` | 1 |
| logika i pomocnicze | `src/lib/*.ts` (bez `*.test.ts`) | 13 |
| komponenty UI | `src/components/**` | 13 |
| układ i style globalne | `src/layouts/`, `src/styles/` | 2 |
| typy współdzielone | `src/types.ts`, `src/env.d.ts` | 2 |
| schemat i reguły bazy | `supabase/migrations/*.sql` | 20 |
| konfiguracja lokalna bazy | `supabase/config.toml` | 1 |
| testy jednostkowe | `src/lib/*.test.ts` | 8 |
| testy przeglądarkowe | `tests/e2e/*` | 13 |
| skrypty pomocnicze | `scripts/*.mjs` | 1 |

**Warstwa serwisów nie istnieje.** `CLAUDE.md` przewiduje katalog `src/lib/services/`
dla wydzielonej logiki biznesowej; katalog nie został utworzony. Logika mieszka
w punktach wejścia i w `src/lib/`.

**Druga warstwa reguł żyje w SQL.** Dwadzieścia migracji zawiera nie tylko schemat,
ale też polityki dostępu, funkcje `security definer` i wyzwalacz. Część zabezpieczeń,
których szukacie, może nie mieć żadnego odpowiednika w TypeScripcie — i odwrotnie.

## Wykluczenia

| Ścieżka | Powód |
|---|---|
| `.claude/**` | wendorowane narzędzie zewnętrzne (190 plików), nie pisane w tym repozytorium; `eslint.config.js:98` wyklucza je z komentarzem |
| `.agents/**` | jw. — skille narzędzia CLI |
| `node_modules/`, `dist/`, `.astro/` | zależności i wyniki budowania, poza indeksem git |
| `package-lock.json`, `skills-lock.json` | pliki blokady |
| `public/**` | zasoby binarne (3 pliki) |

## Jak listować pliki

```
git ls-files --cached --others --exclude-standard
```

Ścieżki w dowodach podawajcie **względem katalogu repozytorium**, zawsze
z numerem linii (`src/lib/foo.ts:42`).
