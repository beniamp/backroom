"use server";

import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { getSiteUrl } from "../../lib/site-url.mjs";

export async function authenticate(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const mode = formData.get("mode");

  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || password.length > 128 || (mode !== "sign-in" && mode !== "sign-up")) {
    redirect("/login?error=Enter+a+valid+email+and+a+password+of+at+least+8+characters.");
  }

  const supabase = await createClient();
  const result = mode === "sign-up"
    ? await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: new URL("/auth/confirm", getSiteUrl()).toString() },
      })
    : await supabase.auth.signInWithPassword({ email, password });

  if (result.error) {
    redirect(`/login?error=${encodeURIComponent(mode === "sign-in" ? "Sign-in failed. Check your email and password, then try again." : "Could not create your account. Check the details and try again.")}`);
  }

  if (mode === "sign-up" && !result.data.session) {
    redirect("/login?message=Check+your+email+to+finish+creating+your+account.");
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) redirect("/?error=Could+not+sign+out.+Please+try+again.");
  redirect("/login");
}
