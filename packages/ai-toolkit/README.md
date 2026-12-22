# @bekgb/ai-toolkit

Artefakty AI zespołu — skille i reguły — dystrybuowane jako pakiet npm przez
GitHub Packages. Repozytorium konsumenckie instaluje pakiet, a `postinstall`
rozpakowuje jego zawartość do `.claude/` i do `CLAUDE.md`.

## Co jest w środku

| Ścieżka w pakiecie | Gdzie ląduje u konsumenta | Co to jest |
|---|---|---|
| `skills/code-review/SKILL.md` | `.claude/skills/code-review/SKILL.md` | przegląd diffu wg konwencji zespołu, z werdyktem `APPROVE` / `REQUEST CHANGES` / `NEEDS DISCUSSION` |
| `rules/CLAUDE.md` | blok w `CLAUDE.md` konsumenta, między znacznikami | wspólne reguły pracy |
| — | `.claude/.ai-toolkit-manifest.json` | co i w jakiej wersji zostało zainstalowane |

## Instalacja u konsumenta

**1. Zmapuj zakres na rejestr.** W katalogu głównym repozytorium konsumenckiego,
w zacommitowanym `.npmrc`:

```
@bekgb:registry=https://npm.pkg.github.com
```

Ten plik zawiera **wyłącznie** mapowanie rejestru. Token nigdy nie trafia do repozytorium.

**2. Uwierzytelnij się do odczytu.** GitHub Packages nie wpuszcza anonimowo nawet
do pakietu z publicznego repozytorium.

- Lokalnie: `npm login --scope=@bekgb --registry=https://npm.pkg.github.com`
  albo wpis `//npm.pkg.github.com/:_authToken=...` w **użytkownikowym** `~/.npmrc`.
- W CI: sekret z tokenem mającym `read:packages`. W GitHub Actions w tej samej
  organizacji wystarczy `GITHUB_TOKEN` z uprawnieniem `packages: read`; na innej
  platformie buildowej użyj osobnego sekretu, np. `GH_PKG_TOKEN`.

Gdy repozytorium konsumenckie nie ma jeszcze żadnego mechanizmu uwierzytelniania,
pomocnik `preinstall` dla CI wygląda tak:

```bash
[ -n "$GH_PKG_TOKEN" ] && echo '//npm.pkg.github.com/:_authToken=${GH_PKG_TOKEN}' >> .npmrc || true
```

**3. Zainstaluj.**

```bash
npm install --save-dev @bekgb/ai-toolkit
```

`postinstall` uruchamia `install.js`. Instalacja jest **idempotentna**: kolejne
uruchomienie aktualizuje zarządzany blok w `CLAUDE.md` zamiast dokładać drugi.

## Deinstalacja

```bash
npx ai-toolkit-uninstall
npm uninstall @bekgb/ai-toolkit
```

Deinstalator czyta manifest, kasuje zainstalowane pliki, usuwa blok z `CLAUDE.md`
i zostawia resztę tego pliku nietkniętą.

## Zasady, które pakiet sam na siebie nakłada

- **Nie edytuj zarządzanego bloku w `CLAUDE.md` konsumenta.** Zmień `rules/CLAUDE.md`
  tutaj, podbij wersję, opublikuj. Ręczna zmiana w bloku zostanie nadpisana.
- **Niesparowany znacznik zatrzymuje instalację reguł.** Jeden `BEGIN` bez `END`
  znaczy, że ktoś grzebał w bloku ręcznie — instalator woli nic nie zrobić i ostrzec,
  niż dołożyć drugą kopię reguł.
- **`postinstall` nigdy nie wywraca `npm install`.** Awaria instalatora kończy się
  ostrzeżeniem i kodem zero. Instalacja skilli nie jest ważniejsza niż build konsumenta.
- **Wersja w manifeście pochodzi z `package.json`**, nigdy z wpisu na sztywno.

## Wydanie nowej wersji

1. Zmień zawartość `skills/` albo `rules/`.
2. Podbij `version` w `package.json` — publikacja przy niezmienionej wersji jest
   **pomijana**, nie kończy się błędem.
3. Push na `main`. Workflow `.github/workflows/publish-ai-toolkit.yml` waliduje
   i publikuje.

## Praca nad pakietem

```bash
cd packages/ai-toolkit
npm test            # 8 testów instalatora, bez zależności i bez sieci
npm pack --dry-run  # co dokładnie wejdzie do opublikowanego pakietu
```

Pakiet nie ma zależności ani lockfile'a — `npm ci` nie ma tu czego instalować.
`npm install` uruchomiony w tym katalogu wykryje, że to własny katalog pakietu,
i nic nie zainstaluje.

## Widoczność

Repozytorium `beKGB/10xDevs` jest publiczne, więc opublikowany pakiet też jest
publiczny — mimo `"license": "UNLICENSED"`. Odczyt nadal wymaga uwierzytelnienia
(taka jest zasada GitHub Packages dla npm), ale **nie traktuj tego pakietu jako
kanału na cokolwiek poufnego**.
