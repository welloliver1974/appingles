import { calculateSM2, type SRSRating } from "@/lib/srs";
import { createClient } from "@/lib/supabase/client";
import type { VocabularyItem } from "@/types/vocabulary";

export async function saveVocabularyReview(item: VocabularyItem, rating: number): Promise<VocabularyItem> {
  const updated = calculateSM2({
    repetitionCount: item.repetitionCount ?? 0,
    intervalDays: item.intervalDays ?? 0,
    easeFactor: item.easeFactor ?? 2.5,
    nextReviewDate: item.nextReviewDate || new Date().toISOString(),
  }, rating as SRSRating);
  const status = rating === 1 ? "difficult" : updated.repetitionCount >= 3 ? "mastered" : "reviewing";
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Entre novamente para salvar a revisão.");
  const { data, error } = await supabase.from("user_vocabulary").update({
    repetition_count: updated.repetitionCount, interval_days: updated.intervalDays,
    ease_factor: updated.easeFactor, next_review_at: updated.nextReviewDate,
    last_reviewed_at: updated.lastReviewedDate, status,
  }).eq("id", item.id).eq("user_id", user.id).select("id").single();
  if (error || !data) throw new Error("Não foi possível salvar a revisão. Tente novamente.");
  return { ...item, ...updated, status };
}
