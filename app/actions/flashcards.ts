"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { localDateInTimeZone } from "../../lib/local-date";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authenticatedClient() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  return { supabase, userId: data.claims.sub };
}

function showError(message: string): never {
  redirect(`/library?error=${encodeURIComponent(message)}`);
}

async function activeTopic(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data: topic } = await supabase
    .from("mini_subjects")
    .select("id, mega_subject_id")
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  if (!topic) return false;

  const { data: parent } = await supabase
    .from("mega_subjects")
    .select("id")
    .eq("id", topic.mega_subject_id)
    .is("archived_at", null)
    .maybeSingle();
  return Boolean(parent);
}

export async function saveFlashcard(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const miniSubjectId = String(formData.get("mini_subject_id") ?? "");
  const question = String(formData.get("question") ?? "").trim();
  const answer = String(formData.get("answer") ?? "").trim();

  if (
    !uuidPattern.test(miniSubjectId) || (id && !uuidPattern.test(id)) ||
    question.length === 0 || question.length > 20000 || answer.length === 0 || answer.length > 20000
  ) {
    showError("Add a question and answer, each no longer than 20,000 characters.");
  }

  const { supabase, userId } = await authenticatedClient();
  if (!await activeTopic(supabase, miniSubjectId)) showError("Choose an active topic for this card.");

  let hasError: boolean;
  if (id) {
    const result = await supabase.from("flashcards").update({ mini_subject_id: miniSubjectId, question, answer }).eq("id", id);
    hasError = Boolean(result.error);
  } else {
    const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
    const result = await supabase.from("flashcards").insert({
      mini_subject_id: miniSubjectId,
      question,
      answer,
      due_on: localDateInTimeZone(profile?.timezone ?? "UTC"),
    });
    hasError = Boolean(result.error);
  }

  if (hasError) showError("Could not save that flashcard.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function archiveFlashcard(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That flashcard could not be archived.");

  const { supabase } = await authenticatedClient();
  const { error } = await supabase.from("flashcards").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) showError("Could not archive that flashcard.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function restoreFlashcard(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That flashcard could not be restored.");

  const { supabase } = await authenticatedClient();
  const { data: card } = await supabase.from("flashcards").select("mini_subject_id").eq("id", id).maybeSingle();
  if (!card || !await activeTopic(supabase, card.mini_subject_id)) showError("Restore its topic before restoring this card.");

  const { error } = await supabase.from("flashcards").update({ archived_at: null }).eq("id", id);
  if (error) showError("Could not restore that flashcard.");
  revalidatePath("/"); revalidatePath("/library");
}
