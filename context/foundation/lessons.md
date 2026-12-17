# Lekcje projektowe

Powtarzalne reguły i pułapki wykryte w trakcie pracy. Dopisuj na końcu.

---

## L-01: Każde `npm install` z Windowsa psuje `npm ci` w CI

**Objaw.** Joby `ci` i `smoke` padają na `npm ci` z `code EUSAGE`:

```
npm error Missing: @emnapi/runtime@1.11.3 from lock file
npm error Missing: @emnapi/core@1.11.3 from lock file
```

Lokalnie wszystko działa — `npm install`, `npm run build`, nawet `npm ci` z czystego katalogu.

**Przyczyna.** [npm/cli#4828](https://github.com/npm/cli/issues/4828). npm zapisuje w lockfile zależności opcjonalne i ich tranzytywne zależności **zależnie od platformy, na której lockfile powstał**. Te dwa pakiety przychodzą przez `@img/sharp-wasm32` i `@tailwindcss/oxide-wasm32-wasi`; na Windowsie są zbędne, na Linuksie npm chce je mieć wyhoistowane na najwyższym poziomie. `npm ci` wymaga ścisłej zgodności, więc przerywa.

**Kiedy wraca.** Przy **każdej** operacji przegenerowującej lockfile na Windowsie — `npm install <pakiet>`, `npm audit fix`, `npm update`. Trafiło nas dwa razy: przy `npm audit fix` (2026-12-16) i przy `npm install zod` (2026-12-17).

**Czego NIE robić.** Regeneracja lockfile'a na Windowsie nie pomaga — ani `npm install --package-lock-only`, ani `--os=linux --cpu=x64`, ani usunięcie lockfile'a i przeliczenie od zera. Sprawdzone, trzy razy.

**Co zrobić.** Po każdej zmianie zależności przywróć dwa wpisy na najwyższym poziomie `package-lock.json`:

```
node_modules/@emnapi/core      1.11.3
node_modules/@emnapi/runtime   1.11.3
```

Źródła, w kolejności od najtańszego:

1. Skopiuj je z poprzedniego commita: `git show <sha>:package-lock.json`
2. Wygeneruj lockfile na Linuksie — tymczasowy workflow `workflow_dispatch` z `npm install` na `ubuntu-latest` i artefaktem (wzorzec z commita `fdc489d`)

**Jak sprawdzić przed pushem.** `npm ci` z czystego katalogu **nie** wykryje problemu na Windowsie. Wykryje go tylko ten test:

```bash
node -e "const l=require('./package-lock.json');
  for (const k of ['node_modules/@emnapi/core','node_modules/@emnapi/runtime'])
    console.log(k, l.packages[k] ? 'OK' : 'BRAK — CI padnie');"
```

**Konsekwencja dla planowania.** Każdy wycinek dokładający zależność ma ukryty krok „napraw lockfile". Nie jest to błąd zmiany ani regresja — to stały podatek platformy.
