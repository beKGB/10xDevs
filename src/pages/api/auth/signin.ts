import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { czyAwariaDostawcy } from "@/lib/auth-errors";
import { serviceUnavailable } from "@/lib/http-errors";
import { errorFields, logFailure } from "@/lib/logging";

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    // Brak klienta to awaria infrastruktury, nie blad uzytkownika — wiec 503,
    // tak samo jak na sciezce zgloszenia. Wczesniej te cztery endpointy auth
    // zwracaly 302 z `config_missing`, czyli przy skasowanym sekrecie logowanie
    // ksiedza bylo w metrykach Cloudflare nieodroznialne od poprawnej pracy
    // (przeglad implementacji 2026-12-23, F8). Formularz logowania, ktory nie ma
    // jak zadzialac, jest przy tym dokladnie tym interfejsem udajacym sprawnosc,
    // ktory ta zmiana miala wyeliminowac. Przyczyne loguje juz `createClient`.
    return serviceUnavailable();
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Surowy `error.message` z Supabase nie trafia do ADRESU: jest po angielsku,
    // opisuje backend, a wczesniej dalo sie go podmienic wlasnym tekstem w linku.
    // Trafia natomiast do LOGU. Adres e-mail nie trafia nigdzie — nieudane
    // logowanie wiaze sie ze sciezka i kodem bledu, nie z osoba.
    //
    // DWA ETAPY ROZDZIELANIA TYCH PRZYPADKOW.
    // 2026-12-22: "ksiadz pomylil haslo" i "Supabase Auth leży" dawaly bajt
    // w bajt ten sam wynik, bez sladu w potoku. Rozdzielono je wtedy W LOGU.
    // 2026-12-23: przeglad implementacji (F5) wykazal, ze dla CZLOWIEKA nic sie
    // nie zmienilo — oba przypadki nadal konczyly sie komunikatem "Sprawdz adres
    // e-mail i haslo", czyli na tym jednym ekranie awaria wciaz udawala wine
    // uzytkownika, wbrew tytulowi tamtej zmiany. Stad osobny kod `auth_unavailable`.
    //
    // Kryterium rozroznienia i jego uzasadnienie: `src/lib/auth-errors.ts` (z testami).
    const toAwaria = czyAwariaDostawcy(error);

    logFailure("auth", toAwaria ? "signin_provider_unavailable" : "signin_failed", errorFields(error));
    return context.redirect(toAwaria ? "/auth/signin?error=auth_unavailable" : "/auth/signin?error=signin_failed");
  }

  return context.redirect("/");
};
