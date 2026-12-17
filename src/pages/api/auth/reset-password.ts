import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";

export const prerender = false;

// S-07 (FR-013): zapis nowego hasła. Sesja pochodzi z kodu wymienionego
// w middleware po kliknięciu linku z e-maila.
const schema = z.object({
  password: z.string().min(8, { error: "Hasło musi mieć co najmniej 8 znaków" }),
});

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return context.redirect("/auth/reset-password");
  }

  const form = await context.request.formData();
  const parsed = schema.safeParse({ password: form.get("password") });

  if (!parsed.success) {
    return context.redirect(`/auth/reset-password?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/reset-password?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return context.redirect(`/auth/reset-password?error=${encodeURIComponent(error.message)}`);
  }

  return context.redirect("/dashboard");
};
