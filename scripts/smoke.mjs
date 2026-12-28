// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs
//
// DWA TRYBY, I NIE WYBIERA SIĘ ICH FLAGĄ.
//
// Host lokalny  -> pełny przebieg: zakłada konto, loguje się, sprawdza panel i wylogowanie.
// Host zdalny   -> wyłącznie kroki NIE TWORZĄCE DANYCH.
//
// Rozróżnienie jest automatyczne i domyślnie bezpieczne, bo jedynym zdalnym celem,
// jaki ten projekt ma, jest PRODUKCJA. Gdyby tryb włączało się flagą, pominięcie jej
// zakładałoby prawdziwe konto w produkcyjnym `auth.users` — a skrypt po sobie nie sprząta,
// więc taki wiersz zostawałby tam na zawsze. Decyzja właściciela projektu z 2026-12-28:
// nie tworzymy danych testowych na bazie produkcyjnej.
//
// Drugi powód jest praktyczny: każda rejestracja wysyła e-mail potwierdzający, a darmowy
// Supabase limituje je godzinowo. Zmierzone 2026-12-23 w `wrangler tail`:
// `signup_failed error_code=over_email_send_rate_limit`. Smoke, który czerwieni się
// z powodu limitu, a nie regresji, przestaje być sygnałem.
//
// Czego tryb zdalny NIE pokrywa: rejestracji, logowania poprawnym hasłem i panelu dla
// zalogowanego. Te ścieżki pokrywa pełny przebieg przeciw podglądowi w jobie `smoke`
// oraz testy e2e. Tryb zdalny odpowiada na inne pytanie: czy WDROŻONA aplikacja odpowiada
// i czy ma działającą konfigurację — czego podgląd zbudowany lokalnie nie jest w stanie
// stwierdzić (inne sekrety, inne bindingi, inny runtime).

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const zdalny = !LOCAL_HOSTS.has(new URL(BASE_URL).hostname);

// Domena `.test` jest ZAREZERWOWANA przez RFC 2606 — nie może należeć do nikogo,
// więc list potwierdzający nigdy nie trafi do prawdziwej skrzynki.
//
// Wcześniej było `@example.com` i Supabase odrzucał to wprost: HTTP 400
// `email_address_invalid` (zmierzone 2026-12-28 na parish-test). W CI nie wychodziło,
// bo tamtejszy lokalny stos niczego nie waliduje — wada była widoczna wyłącznie przy
// uruchomieniu pełnego smoke'a przeciw zdalnemu projektowi testowemu.
//
// UWAGA, czego ta poprawka NIE załatwia: rejestracja nadal wysyła e-mail, a darmowy
// Supabase limituje je godzinowo. Przy wyczerpanym limicie krok `signup` dostanie
// HTTP 429 i smoke zaczerwieni się z powodu środowiska, nie regresji. Skrypt nie umie
// tych dwóch przypadków rozróżnić, bo widzi wyłącznie przekierowanie aplikacji —
// kod błędu dostawcy celowo nie trafia do adresu URL. Przed szukaniem regresji
// sprawdź `wrangler tail` albo log podglądu.
const email = `smoke-${Date.now()}@smoke.test`;
const password = "Smoke-Test-Passw0rd!";
const jar = new Map();

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

async function request(path, { method = "GET", form } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: BASE_URL,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  storeCookies(response);
  return { status: response.status, location: response.headers.get("location") ?? "" };
}

// `bezZapisu: true` znaczy: ten krok nie tworzy ani nie zmienia niczego w bazie.
// Odrzucone logowanie też nie tworzy — Supabase nie zakłada konta przy błędnych
// poświadczeniach — a jest jedynym krokiem bez zapisu, który DOWODZI, że wdrożony
// Worker naprawdę dociera do Supabase. Sam kod 302 ze strony głównej tego nie dowodzi.
const steps = [
  { name: "home renders", bezZapisu: true, run: () => request("/"), expected: { status: 200 } },
  {
    name: "dashboard redirects anonymous user",
    bezZapisu: true,
    run: () => request("/dashboard"),
    expected: { status: 302, location: "/auth/signin" },
  },
  {
    name: zdalny ? "signin rejects unknown credentials" : "signin rejects wrong password",
    bezZapisu: true,
    run: () => request("/api/auth/signin", { method: "POST", form: { email, password: "wrong" } }),
    expected: { status: 302, locationPrefix: "/auth/signin?error=" },
  },
  {
    name: "signup creates account",
    bezZapisu: false,
    run: () => request("/api/auth/signup", { method: "POST", form: { email, password } }),
    expected: { status: 302, location: "/auth/confirm-email" },
  },
  {
    name: "signin accepts correct password",
    bezZapisu: false,
    run: () => request("/api/auth/signin", { method: "POST", form: { email, password } }),
    expected: { status: 302, location: "/" },
  },
  {
    name: "dashboard renders for signed-in user",
    bezZapisu: false,
    run: () => request("/dashboard"),
    expected: { status: 200 },
  },
  {
    name: "signout clears session",
    bezZapisu: false,
    run: () => request("/api/auth/signout", { method: "POST" }),
    expected: { status: 302, location: "/" },
  },
  {
    name: "dashboard redirects after signout",
    bezZapisu: false,
    run: () => request("/dashboard"),
    expected: { status: 302, location: "/auth/signin" },
  },
];

const doUruchomienia = zdalny ? steps.filter((s) => s.bezZapisu) : steps;

console.log(`cel: ${BASE_URL}`);
console.log(
  zdalny
    ? `tryb: TYLKO ODCZYT (host zdalny) — ${doUruchomienia.length} z ${steps.length} krokow; kroki tworzace konto pominiete`
    : `tryb: pelny (host lokalny) — ${steps.length} krokow`,
);
console.log("");

// `location` porownuje DOKLADNIE, `locationPrefix` prefiksem.
//
// Rozroznienie jest konieczne, bo wczesniej wszystko szlo przez `startsWith`,
// a przy oczekiwaniu `"/"` kazdy adres je spelnial — `"/auth/signin?error=..."`
// tez zaczyna sie od ukosnika. Dwa kroki byly przez to asercjami, ktore NIE MOGLY
// zaczerwieniec: „signin accepts correct password" i „signout clears session".
// Wykryte 2026-12-28, gdy odrzucona rejestracja zostawila oba na PASS.
//
// Wartosci dokladne wziete z realnego przebiegu CI, nie zgadniete.
let failed = 0;
for (const { name, run, expected } of doUruchomienia) {
  const actual = await run();
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || actual.location === expected.location) &&
    (expected.locationPrefix === undefined || actual.location.startsWith(expected.locationPrefix));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.location ?? expected.locationPrefix ?? ""}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
