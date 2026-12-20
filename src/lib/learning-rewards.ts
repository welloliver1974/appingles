import { createClient } from "@/lib/supabase/client";

export async function claimLearningReward(kind: "lesson" | "daily" | "writing" | "placement", key: string, level?: string) {
  const { data, error } = await createClient().rpc("claim_learning_reward", {
    p_kind: kind, p_key: key, p_level: level ?? null,
  });
  if (error || !data || typeof data.xp_points !== "number") {
    throw new Error("Não foi possível salvar o progresso. Tente novamente após atualizar o banco ou a conexão.");
  }
  return data as { awarded: boolean; xp_points: number };
}
