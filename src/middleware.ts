import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure, logWarning } from "@/lib/logging";

const PROTECTED_ROUTES = ["/dashboard"];

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);

  // Obsługa callbacku Supabase (S-07, FR-013).
  //
  // Link z e-maila wraca na adres z listy dozwolonych przekierowań projektu,
  // a nie koniecznie na ten, który podaliśmy w `redirectTo` — Supabase potrafi
  // podstawić Site URL. Dlatego kod wymieniamy na sesję w middleware, na
  // dowolnej ścieżce, i dopiero stąd kierujemy na ekran nadania hasła.
  const authCode = context.url.searchParams.get("code");
  if (supabase && authCode) {
    const { error } = await supabase.auth.exchangeCodeForSession(authCode);
    if (!error) {
      return context.redirect("/auth/reset-password");
    }

    // Galezi `else` nie bylo wcale: przy bledzie zadanie leciało dalej, jakby
    // parametru `code` w ogole nie podano. Kod z e-maila jest jednorazowy,
    // wiec KAZDA awaria — zuzyty kod, wygasly, przestawiony zegar, niedostepne
    // Auth — wygladala identycznie jak prawidlowe ponowne uzycie linku.
    // Tedy idzie zakladanie i odzyskiwanie konta ksiedza (S-07/FR-013).
    logFailure("auth", "code_exchange_failed", { ...errorFields(error), path: context.url.pathname });
    return context.redirect("/auth/reset-password?error=reset_link_invalid");
  }

  // Supabase odsyla czasem wlasny blad w adresie, zamiast kodu do wymiany.
  // Dotad nie bylo to nigdzie obslugiwane, a `formErrorMessage` dla nieznanego
  // kodu zwraca null (fail closed) — ksiadz dostawal strone BEZ zadnego
  // komunikatu i nie wiedzial, co sie stalo.
  //
  // WARUNEK JEST WASKI CELOWO. Pierwsza wersja czytala `error_code ?? error`,
  // czyli lapala rowniez WLASNE przekierowania aplikacji: kazdy kod z
  // `form-errors.ts` wraca do przegladarki w `?error=`, a nastepny GET przechodzi
  // tedy. Zmierzone na podgladzie: `/zgloszenie?error=profanity_detected` dawalo
  // wpis `console.error`. Zwykly blad uzytkownika podbijal licznik bledow —
  // dokladnie to zanieczyszczenie alertu, przed ktorym broni `logWarning`.
  // Drugi skutek byl gorszy: warunek dzialal na dowolnej sciezce i bez
  // uwierzytelnienia, wiec `GET /?error=cokolwiek` w petli produkowal wpisy ERROR
  // na zadanie anonimowego goscia.
  //
  // Dlatego: wylacznie `error_code` (Supabase nie uzywa go nigdzie indziej w tej
  // aplikacji), wylacznie na sciezkach auth, i jako OSTRZEZENIE, nie blad —
  // zuzyty link z e-maila jest stanem nienormalnym, ale nie awaria serwera.
  const providerCode = context.url.searchParams.get("error_code");
  if (providerCode !== null && providerCode !== "" && context.url.pathname.startsWith("/auth/")) {
    logWarning("auth", "provider_error_in_url", {
      provider_code: providerCode.slice(0, 60),
      path: context.url.pathname,
    });
  }

  if (supabase) {
    // `error` byl tu dotad pomijany w destrukturyzacji, wiec awaria GoTrue —
    // niedostepne Auth, odrzucony refresh token, rotacja klucza — dawala
    // `user = null`, co kod traktuje jak "niezalogowany". Masowe wylogowanie
    // wyglada wtedy w logach dokladnie jak dzien bez ruchu.
    //
    // Middleware biegnie na KAZDYM zadaniu, wiec to najszersza pojedyncza
    // slepa plama w aplikacji.
    const { data, error } = await supabase.auth.getUser();

    // Supabase zglasza BRAK SESJI jako blad (`AuthSessionMissingError`), a to
    // stan calkowicie normalny: anonimowy parafianin na stronie glownej.
    // Logowanie go dawaloby wpis bledu przy wiekszosci ruchu w serwisie —
    // zalalo by potok i zatrulo alertowanie, ktore ta zmiana ma umozliwic.
    //
    // Wykryte przy weryfikacji fazy 4: pierwsze dwa wpisy z pustej sesji na
    // `/` byly wlasnie tym. Komentarz obok mowil, ze tego nie logujemy —
    // i do tej poprawki byl nieprawdziwy.
    const brakSesji =
      error !== null &&
      (error.name === "AuthSessionMissingError" || error.message.toLowerCase().includes("session missing"));

    if (error && !brakSesji) {
      // Zostaje wylacznie sytuacja, w ktorej weryfikacja sesji NIE POWIODLA
      // SIE — niedostepne Auth, odrzucony refresh token, rotacja klucza.
      // To roznica miedzy "nikt nie jest zalogowany" a "nie wiemy, czy ktos jest".
      logFailure("auth", "session_check_failed", {
        ...errorFields(error),
        path: context.url.pathname,
      });
    }
    context.locals.user = data.user ?? null;
  } else {
    context.locals.user = null;
  }

  if (PROTECTED_ROUTES.some((route) => context.url.pathname.startsWith(route))) {
    if (!context.locals.user) {
      return context.redirect("/auth/signin");
    }
  }

  return next();
});
