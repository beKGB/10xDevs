import { SUPABASE_URL, SUPABASE_KEY, BREVO_API_KEY, BREVO_SENDER_EMAIL } from "astro:env/server";

export interface ConfigStatus {
  name: string;
  configured: boolean;
  message: string;
  docsUrl?: string;
  docsLabel?: string;
}

// Baner jest widoczny dla każdego odwiedzającego, więc nie nazywa dostawcy bazy
// ani nie linkuje do jego dokumentacji — z komunikatu o awarii nie powinno dać
// się odczytać, na czym stoi aplikacja. Nazwa usługi i instrukcja konfiguracji
// żyją w `CLAUDE.md` i w `.env.example`, czyli tam, gdzie szuka ich programista.
export const configStatuses: ConfigStatus[] = [
  {
    name: "database",
    configured: Boolean(SUPABASE_URL && SUPABASE_KEY),
    message: "Baza danych nie jest skonfigurowana — wysyłanie zgłoszeń i logowanie są chwilowo wyłączone.",
  },
  {
    // Ta sama para zmiennych, którą sprawdza guard w `src/lib/email.ts`.
    name: "email",
    configured: Boolean(BREVO_API_KEY && BREVO_SENDER_EMAIL),
    message: "Wysyłanie wiadomości e-mail jest wyłączone — zgłoszenie się zapisze, ale kod potwierdzający nie dotrze.",
  },
];

export const missingConfigs = configStatuses.filter((s) => !s.configured);
