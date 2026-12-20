import { createClient } from "@/lib/supabase/server";
import { normalizeLearningBackup } from "@/lib/learning-backup";
import { checkOrigin, RequestError } from "@/lib/ai/server-security";
import { logMonitoringEvent } from "@/lib/monitoring/server";

async function authenticatedClient() {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new RequestError(401, "Entre na sua conta para acessar o backup.");
  return { client, user };
}
function failure(error: unknown) {
  if (!(error instanceof RequestError) || error.status >= 500) logMonitoringEvent("backup_failure", "/api/learning-backup", error);
  if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
  return Response.json({ error: "Não foi possível processar o backup. Verifique os dados e tente novamente." }, { status: 400 });
}

export async function GET() {
  try {
    const { client, user } = await authenticatedClient();
    async function loadVocabulary() {
      const rows: unknown[] = [];
      for (let offset = 0; offset < 2000; offset += 500) {
        const result = await client.from("user_vocabulary").select("*", { count: "exact" }).eq("user_id", user.id).order("id").range(offset, offset + 499);
        if (result.error) throw new RequestError(503, "Falha ao consultar o vocabulário.");
        rows.push(...(result.data || []));
        if (rows.length >= (result.count ?? 0)) return rows;
      }
      throw new RequestError(413, "O vocabulário excede o limite de 2000 itens.");
    }
    async function loadLessons() {
      const rows: unknown[] = [];
      for (let offset = 0; offset < 2000; offset += 500) {
        const result = await client.from("user_lesson_progress").select("lesson_id,level_category,is_completed,xp_earned,completed_at", { count: "exact" }).eq("user_id", user.id).order("lesson_id").range(offset, offset + 499);
        if (result.error) throw new RequestError(503, "Falha ao consultar as lições.");
        rows.push(...(result.data || []));
        if (rows.length >= (result.count ?? 0)) return rows;
      }
      throw new RequestError(413, "As lições excedem o limite de 2000 itens.");
    }
    const [profile, vocabulary, lessons] = await Promise.all([
      client.from("profiles").select("full_name,cefr_level,target_level,daily_goal_minutes,preferred_persona,xp_points,streak_days,last_activity_date").eq("id", user.id).single(),
      loadVocabulary(), loadLessons(),
    ]);
    if (profile.error) throw new RequestError(503, "Falha ao consultar o perfil do backup.");
    return Response.json({ version: "2.0.0", exportedAt: new Date().toISOString(), profile: profile.data,
      vocabulary, lessons }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { client } = await authenticatedClient();
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new RequestError(415, "JSON necessário.");
    if (Number(request.headers.get("content-length") || 0) > 4000000) throw new RequestError(413, "Backup muito grande.");
    const raw = await request.text();
    if (raw.length > 4000000) throw new RequestError(413, "Backup muito grande.");
    const backup = normalizeLearningBackup(JSON.parse(raw));
    const { error } = await client.rpc("restore_learning_backup", { p_backup: backup });
    if (error) throw new RequestError(503, "A restauração falhou. Nenhuma alteração foi aplicada. Verifique a migração do banco.");
    return Response.json({ success: true });
  } catch (error) { return failure(error); }
}
