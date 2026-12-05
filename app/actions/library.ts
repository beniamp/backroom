"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const colorPattern = /^#[0-9a-f]{6}$/i;

async function authenticatedClient() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  return supabase;
}

function showError(message: string): never {
  redirect(`/library?error=${encodeURIComponent(message)}`);
}

async function activeMegaSubject(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data } = await supabase.from("mega_subjects").select("id").eq("id", id).is("archived_at", null).maybeSingle();
  return Boolean(data);
}

async function activeMiniSubject(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data } = await supabase.from("mini_subjects").select("mega_subject_id").eq("id", id).is("archived_at", null).maybeSingle();
  return Boolean(data && await activeMegaSubject(supabase, data.mega_subject_id));
}

export async function saveMegaSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const color = String(formData.get("color") ?? "");

  if (name.length === 0 || name.length > 100 || !colorPattern.test(color) || (id && !uuidPattern.test(id))) {
    showError("Enter a name and a valid color.");
  }

  const supabase = await authenticatedClient();
  const { error } = id
    ? await supabase.from("mega_subjects").update({ name, color }).eq("id", id)
    : await supabase.from("mega_subjects").insert({ name, color });

  if (error) showError("Could not save that mega-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function archiveMegaSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That mega-subject could not be archived.");

  const supabase = await authenticatedClient();
  const { error } = await supabase.from("mega_subjects").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) showError("Could not archive that mega-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function restoreMegaSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That mega-subject could not be restored.");

  const supabase = await authenticatedClient();
  const { error } = await supabase.from("mega_subjects").update({ archived_at: null }).eq("id", id);
  if (error) showError("Could not restore that mega-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function saveMiniSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const megaSubjectId = String(formData.get("mega_subject_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const useColorOverride = formData.get("use_color_override") === "true";
  const color = String(formData.get("color_override") ?? "");

  if (
    name.length === 0 || name.length > 100 || !uuidPattern.test(megaSubjectId) ||
    (useColorOverride && !colorPattern.test(color)) || (id && !uuidPattern.test(id))
  ) {
    showError("Enter a name, choose a mega-subject, and use a valid optional color.");
  }

  const values = { name, mega_subject_id: megaSubjectId, color_override: useColorOverride ? color : null };
  const supabase = await authenticatedClient();
  if (!await activeMegaSubject(supabase, megaSubjectId)) showError("Choose an active mega-subject for this topic.");
  const { error } = id
    ? await supabase.from("mini_subjects").update(values).eq("id", id)
    : await supabase.from("mini_subjects").insert(values);

  if (error) showError("Could not save that mini-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function archiveMiniSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That mini-subject could not be archived.");

  const supabase = await authenticatedClient();
  const { error } = await supabase.from("mini_subjects").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) showError("Could not archive that mini-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function restoreMiniSubject(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That mini-subject could not be restored.");

  const supabase = await authenticatedClient();
  const { data: topic } = await supabase.from("mini_subjects").select("mega_subject_id").eq("id", id).maybeSingle();
  if (!topic || !await activeMegaSubject(supabase, topic.mega_subject_id)) showError("Restore its mega-subject before restoring this topic.");
  const { error } = await supabase.from("mini_subjects").update({ archived_at: null }).eq("id", id);
  if (error) showError("Could not restore that mini-subject.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function addRelationship(formData: FormData) {
  const firstId = String(formData.get("first_mini_subject_id") ?? "");
  const secondId = String(formData.get("second_mini_subject_id") ?? "");
  const relationshipType = String(formData.get("relationship_type") ?? "");

  if (
    !uuidPattern.test(firstId) || !uuidPattern.test(secondId) || firstId === secondId ||
    !["related", "contrasts"].includes(relationshipType)
  ) {
    showError("Choose two different topics and a valid link type.");
  }

  const [sourceMiniSubjectId, targetMiniSubjectId] = [firstId, secondId].sort();
  const supabase = await authenticatedClient();
  if (!await activeMiniSubject(supabase, sourceMiniSubjectId) || !await activeMiniSubject(supabase, targetMiniSubjectId)) {
    showError("Choose two active topics to connect.");
  }
  const { error } = await supabase.from("topic_relationships").insert({
    source_mini_subject_id: sourceMiniSubjectId,
    target_mini_subject_id: targetMiniSubjectId,
    relationship_type: relationshipType,
  });

  if (error) showError("Could not add that link. It may already exist.");
  revalidatePath("/"); revalidatePath("/library");
}

export async function removeRelationship(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!uuidPattern.test(id)) showError("That link could not be removed.");

  const supabase = await authenticatedClient();
  const { error } = await supabase.from("topic_relationships").delete().eq("id", id);
  if (error) showError("Could not remove that link.");
  revalidatePath("/"); revalidatePath("/library");
}
