"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function gradeFlashcard(flashcardId: string, version: number, result: "remembered" | "forgot", requestId: string, practice = false) {
  if (!uuidPattern.test(flashcardId) || !uuidPattern.test(requestId) || !Number.isInteger(version) || version < 1 || !["remembered", "forgot"].includes(result)) {
    return { error: "That review could not be saved." };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { error: "Sign in to review cards." };

  const { data, error } = await supabase.rpc(practice ? "practice_flashcard" : "review_flashcard", {
    p_flashcard_id: flashcardId,
    p_expected_version: version,
    p_result: result,
    p_request_id: requestId,
  });
  if (error || !data) return { error: "Could not save: the card may have changed or is no longer due.", stale: Boolean(error && ["40001", "55000", "P0002", "22023", "P0001"].includes(error.code)) };
  revalidatePath("/"); revalidatePath("/library"); revalidatePath("/analytics");
  revalidatePath("/review");
  revalidatePath("/history");
  return { ok: true as const };
}

export async function undoGrade(requestId: string, practice = false) {
 if (!uuidPattern.test(requestId)) return { error: "Invalid review." };
 const supabase = await createClient();
 const { data, error } = await supabase.rpc(practice ? "undo_practice" : "undo_review", { p_request_id: requestId });
 if (error) return { error: "Card changed or undo unavailable. Refresh to load the latest card." };
 revalidatePath("/"); revalidatePath("/library"); revalidatePath("/analytics"); revalidatePath("/history"); revalidatePath("/analytics");
 return { version: data as number };
}
