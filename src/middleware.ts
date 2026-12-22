import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure } from "@/lib/logging";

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
    if (error) {
      // Brak sesji nie jest awaria i nie loguje sie tutaj: niezalogowany gosc
      // na stronie publicznej to stan normalny. Logujemy wylacznie sytuacje,
      // w ktorej weryfikacja sesji NIE POWIODLA SIE — to roznica miedzy
      // "nikt nie jest zalogowany" a "nie wiemy, czy ktos jest".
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
