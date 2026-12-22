import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure } from "@/lib/logging";

/**
 * Ciasteczko sesji Supabase ma nazwe zaczynajaca sie od `sb-` i zawierajaca
 * identyfikator projektu, ktorego ten modul nie zna. Czyscimy po prefiksie,
 * bo alternatywa byloby wstrzykiwanie tu adresu projektu tylko po to, zeby
 * zlozyc nazwe.
 */
const PREFIKS_CIASTECZKA_SESJI = "sb-";

function wyczyscCiasteczkaSesji(context: Parameters<APIRoute>[0]): void {
  const naglowek = context.request.headers.get("Cookie");
  if (!naglowek) return;

  for (const fragment of naglowek.split(";")) {
    const nazwa = fragment.split("=")[0].trim();
    if (nazwa.startsWith(PREFIKS_CIASTECZKA_SESJI)) {
      context.cookies.delete(nazwa, { path: "/" });
    }
  }
}

export const POST: APIRoute = async (context) => {
  const supabase = createClient(context.request.headers, context.cookies);

  if (supabase) {
    // Wynik byl dotad odrzucany. Nieudane wylogowanie po stronie Supabase
    // dawalo 302 na `/`, naglowek przestawal pokazywac sesje, a token
    // pozostawal wazny — rozjazd miedzy stanem widocznym a faktycznym,
    // z konsekwencja bezpieczenstwa.
    const { error } = await supabase.auth.signOut();
    if (error) {
      logFailure("auth", "signout_failed", errorFields(error));
    }
  } else {
    // Galaz, ktorej wczesniej w ogole nie bylo: przy braku klienta endpoint
    // przekierowywal na `/` i UDAWAL udane wylogowanie przy nietknietych
    // ciasteczkach. `createClient` loguje juz sam brak konfiguracji, wiec tu
    // zostaje sama konsekwencja.
    logFailure("auth", "signout_without_client");
  }

  // Ciasteczka czyscimy NIEZALEZNIE od wyniku. Jesli Supabase nie odpowiada,
  // uzytkownik i tak musi zostac wylogowany lokalnie — inaczej oglada ekran
  // goscia, trzymajac w przegladarce wazna sesje.
  wyczyscCiasteczkaSesji(context);

  return context.redirect("/");
};
