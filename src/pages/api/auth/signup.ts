import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure } from "@/lib/logging";

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect("/auth/signup?error=config_missing");
  }
  const { error } = await supabase.auth.signUp({ email, password });

  if (error) {
    // Jak przy logowaniu — jeden kod w adresie zamiast komunikatu backendu,
    // pelna diagnostyka w logu.
    logFailure("auth", "signup_failed", errorFields(error));
    return context.redirect("/auth/signup?error=signup_failed");
  }

  return context.redirect("/auth/confirm-email");
};
