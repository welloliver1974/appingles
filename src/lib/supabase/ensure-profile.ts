import type { SupabaseClient, User } from "@supabase/supabase-js";

export async function ensureProfile(client: SupabaseClient, user: User) {
  const { data, error } = await client.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (error) throw new Error("Não foi possível consultar o perfil.");
  if (data) return;
  const level = user.user_metadata?.cefr_level;
  const levels = ["A1", "A2", "B1", "B1+", "B2", "C1", "C2"];
  const { error: insertError } = await client.from("profiles").upsert({
    id: user.id, email: user.email || "",
    full_name: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.slice(0, 200) : null,
    cefr_level: levels.includes(level) ? level : "B1+",
  }, { onConflict: "id", ignoreDuplicates: true });
  if (insertError) throw new Error("Não foi possível recuperar o perfil.");
}
