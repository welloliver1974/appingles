import { aiError, checkOrigin, decryptConfig, encryptConfig, getAIAdmin, readBody, RequestError, requireAIUser, validateConfig } from "@/lib/ai/server-security";

export async function GET(req: Request) {
  try {
    checkOrigin(req);
    const { user } = await requireAIUser();
    const admin = getAIAdmin();
    const [{ data, error }, legacy] = await Promise.all([
      admin.from("ai_credentials").select("encrypted_config").eq("user_id", user.id).maybeSingle(),
      admin.from("ai_legacy_credentials").select("user_id").eq("user_id", user.id).maybeSingle(),
    ]);
    if (error || legacy.error) throw new RequestError(503, "Armazenamento seguro de IA indisponível.");
    const config = data ? decryptConfig(data.encrypted_config, user.id) : null;
    const safe = config ? { provider: config.provider, model: config.model, baseUrl: config.baseUrl, temperature: config.temperature, maxTokens: config.maxTokens, configured: true } : null;
    return Response.json({ config: safe, legacyAvailable: !!legacy.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return aiError(error, "/api/ai/credentials"); }
}

async function save(userId: string, input: unknown) {
  const config = validateConfig(input);
  const admin = getAIAdmin();
  const { error } = await admin.from("ai_credentials").upsert({ user_id: userId, encrypted_config: encryptConfig(config, userId), updated_at: new Date().toISOString() });
  if (error) throw new RequestError(503, "Não foi possível salvar a configuração segura.");
  const { error: cleanupError } = await admin.from("ai_legacy_credentials").delete().eq("user_id", userId);
  if (cleanupError) throw new RequestError(503, "Configuração salva, mas a limpeza da chave antiga falhou.");
}

export async function PUT(req: Request) {
  try {
    checkOrigin(req);
    const { user } = await requireAIUser();
    const body = await readBody(req);
    let input: unknown = body;
    if (!body.apiKey && body.provider !== "ollama") {
      const { data, error } = await getAIAdmin().from("ai_credentials").select("encrypted_config").eq("user_id", user.id).maybeSingle();
      if (error || !data) throw new RequestError(400, "Informe uma chave de API.");
      const old = decryptConfig(data.encrypted_config, user.id);
      if (old.provider !== body.provider || (old.baseUrl || "") !== (body.baseUrl || "")) throw new RequestError(400, "Informe a chave do novo provedor.");
      input = { ...body, apiKey: old.apiKey };
    }
    await save(user.id, input);
    return Response.json({ success: true });
  } catch (error) { return aiError(error, "/api/ai/credentials"); }
}

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const { user } = await requireAIUser();
    const { data, error } = await getAIAdmin().from("ai_legacy_credentials").select("config").eq("user_id", user.id).maybeSingle();
    if (error || !data) throw new RequestError(404, "Configuração antiga não encontrada.");
    const existing = await getAIAdmin().from("ai_credentials").select("user_id").eq("user_id", user.id).maybeSingle();
    if (existing.error || existing.data) throw new RequestError(409, "Já existe configuração segura. Salve uma nova chave para substituir a antiga.");
    await save(user.id, data.config);
    return Response.json({ success: true });
  } catch (error) { return aiError(error, "/api/ai/credentials"); }
}

export async function DELETE(req: Request) {
  try {
    checkOrigin(req);
    const { user } = await requireAIUser();
    const admin = getAIAdmin();
    const results = await Promise.all([
      admin.from("ai_credentials").delete().eq("user_id", user.id),
      admin.from("ai_legacy_credentials").delete().eq("user_id", user.id),
    ]);
    if (results.some((r) => r.error)) throw new RequestError(503, "Não foi possível excluir a configuração.");
    return Response.json({ success: true });
  } catch (error) { return aiError(error, "/api/ai/credentials"); }
}
