import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";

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
    const {
      data: { user },
    } = await supabase.auth.getUser();
    context.locals.user = user ?? null;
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
