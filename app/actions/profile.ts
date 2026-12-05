"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";

export async function syncLocalTimezone(timeZone: string) {
  if (typeof timeZone !== "string" || timeZone.length > 64) return;

  try {
    new Intl.DateTimeFormat("en", { timeZone }).format();
  } catch {
    return;
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return;

  const { error } = await supabase.from("profiles").update({ timezone: timeZone }).eq("id", data.claims.sub);
  if (!error) revalidatePath("/");
}
