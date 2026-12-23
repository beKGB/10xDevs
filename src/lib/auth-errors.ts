import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { AuthError } from "@supabase/supabase-js";

/**
 * Czy błąd logowania to awaria dostawcy, a nie odmowa poświadczeń.
 *
 * Do 2026-12-23 ekran logowania nie rozróżniał tych dwóch przypadków: pomylone
 * hasło i leżące Supabase Auth dawały ten sam komunikat „Sprawdź adres e-mail
 * i hasło". Czyli na jednym z czterech ekranów awaria **nadal udawała winę
 * użytkownika** — wbrew tytułowi zmiany, która te ekrany poprawiała.
 * Przegląd implementacji 2026-12-23 (F5).
 *
 * KRYTERIUM. Trzy niezależne sygnały, każdy wystarczający:
 * - `isAuthRetryableFetchError` — predykat samego SDK dla błędów sieciowych,
 *   które warto ponowić (brak odpowiedzi, zerwane połączenie). Taki błąd nie ma
 *   statusu HTTP, więc nie złapałby go żaden próg liczbowy;
 * - status 5xx — dostawca odpowiedział, ale własną awarią;
 * - status 429 — limit zapytań po stronie dostawcy. Z punktu widzenia księdza
 *   jest to niedostępność, a nie zły login.
 *
 * Wszystko pozostałe (w szczególności 400 i 401) traktujemy jako odmowę
 * poświadczeń — fail closed: w razie wątpliwości komunikat zostaje przy
 * dotychczasowym, bezpieczniejszym wariancie.
 *
 * **To nie jest wyrocznia o istnieniu konta.** „Dostawca niedostępny" nie mówi
 * nic o tym, czy podany adres ma konto — nie da się tego użyć do sprawdzania
 * adresów. Decyzja bezpieczeństwa z planu („kody w adresie bez zmian") dotyczyła
 * rozróżniania złego adresu od złego hasła i zostaje nietknięta.
 */
export function czyAwariaDostawcy(error: AuthError): boolean {
  if (isAuthRetryableFetchError(error)) {
    return true;
  }

  const status = error.status ?? 0;
  return status >= 500 || status === 429;
}
