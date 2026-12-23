/**
 * Odpowiedź 503 dla awarii infrastruktury.
 *
 * **Dlaczego w ogóle istnieje.** Audyt obserwowalności (2026-12-22) wykazał, że
 * endpointy zwracały wyłącznie 302 — sukces, błąd walidacji, brak sekretu
 * i pełna awaria zapisu były w metrykach Cloudflare nieodróżnialne. Alert
 * oparty na kodzie odpowiedzi, czyli jedyny, jaki platforma daje bez linijki
 * kodu po naszej stronie, pozostawał płaski podczas całkowitej awarii.
 *
 * **Granica jest ostra i nieprzypadkowa.** 503 dostaje wyłącznie awaria
 * infrastruktury: brak klienta bazy, padnięte zapytanie, padnięty RPC. Błąd
 * użytkownika — zły kod, złe hasło, walidacja, limit dobowy — oraz odmowa
 * polityki RLS zostają na 302 z kodem w adresie. Na tym kształcie stoi sześć
 * testów e2e i ich zadaniem jest się NIE zmienić.
 *
 * **Dlaczego HTML składany tutaj, a nie komponentem Astro.** Endpointy nie
 * renderują komponentów `.astro`. Alternatywą byłby zwrot samego tekstu, który
 * parafianin zobaczyłby jako surową stronę przeglądarki. Styl jest więc
 * powielony świadomie i celowo minimalnie — tylko tło i kolor tekstu z palety
 * `parafia-*`, bez układu, który mógłby się rozjechać z resztą serwisu.
 */

const TLO = "#0a0e1a";
const ZLOTO = "#e2c069";
const TEKST = "rgba(255,248,235,0.85)";

/**
 * Składa minimalną stronę 503. Treść mówi, że problem jest po naszej stronie —
 * to jest cała różnica wobec dawnego zachowania, w którym awaria infrastruktury
 * wracała komunikatem sugerującym błąd użytkownika.
 *
 * FUNKCJA NIE PRZYJMUJE ŻADNEGO TEKSTU Z ZEWNĄTRZ i nie powinna zacząć.
 * Pierwotnie miała parametr `hint` wstawiany do HTML-a bez ucieczki; nie używało
 * go żadne z siedmiu wywołań, więc był martwy, ale zostawiał gotową dziurę dla
 * pierwszego wywołania, które wpuściłoby tam wartość z żądania albo z błędu
 * dostawcy. Projekt wymusza `astro/no-set-html-directive`, a ta funkcja składa
 * HTML poza zasięgiem tej reguły — więc osłoną jest tu wyłącznie to, że cała
 * treść jest stała. Przegląd implementacji 2026-12-23 (F9).
 */
export function serviceUnavailable(): Response {
  const dopisek = "Spróbuj ponownie za kilka minut.";

  const html = `<!doctype html>
<html lang="pl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Chwilowa przerwa — Strona Parafii</title>
    <style>
      :root { color-scheme: dark; }
      body {
        margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
        background: ${TLO}; color: ${TEKST}; padding: 24px;
        font-family: system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center;
      }
      main { max-width: 32rem; }
      h1 { color: ${ZLOTO}; font-family: Georgia, "Times New Roman", serif; font-size: 1.75rem; margin: 0 0 1rem; }
      p { line-height: 1.6; margin: 0 0 0.75rem; }
      a { color: ${ZLOTO}; }
    </style>
  </head>
  <body>
    <main>
      <h1>Chwilowa przerwa</h1>
      <p>Problem jest po naszej stronie — nie zrobiłeś nic źle.</p>
      <p>${dopisek}</p>
      <p><a href="/">Wróć na stronę główną</a></p>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Awaria bywa przejściowa — niech nic jej nie utrwali w cache brzegowym.
      "Cache-Control": "no-store",
      "Retry-After": "60",
    },
  });
}
