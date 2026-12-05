"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function gradeFlashcard(flashcardId: string, version: number, result: "remembered" | "forgot", requestId: string) {
  if (!uuidPattern.test(flashcardId) || !uuidPattern.test(requestId) || !Number.isInteger(version) || version < 1 || !["remembered", "forgot"].includes(result)) {
    return { error: "That review could not be saved." };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { error: "Sign in to review cards." };

  const { data, error } = await supabase.rpc("review_flashcard", {
    p_flashcard_id: flashcardId,
    p_expected_version: version,
    p_result: result,
    p_request_id: requestId,
  });
  if (error || !data) return { error: "Could not save your review. Refresh and try again." };
  revalidatePath("/");
  revalidatePath("/review");
  revalidatePath("/history");
  return { ok: true as const };
}
