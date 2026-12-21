import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect("/auth/signin?error=config_missing");
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Surowy `error.message` z Supabase nie trafia do adresu: jest po angielsku,
    // opisuje backend, a wcześniej dało się go podmienić własnym tekstem w linku.
    return context.redirect("/auth/signin?error=signin_failed");
  }

  return context.redirect("/");
};
