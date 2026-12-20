import { AIRouter } from "@/lib/ai/router";
import { aiError, prepareAIRequest, settingsRequestConfig } from "@/lib/ai/server-security";

export async function POST(req: Request) {
  try {
    const { user, body } = await prepareAIRequest(req);
    const config = await settingsRequestConfig(body, user.id);
    const endpoints: Record<string, string> = {
      openrouter: "https://openrouter.ai/api/v1/models",
      openai: "https://api.openai.com/v1/models",
      groq: "https://api.groq.com/openai/v1/models",
      nvidia: "https://integrate.api.nvidia.com/v1/models",
      gemini: "https://generativelanguage.googleapis.com/v1beta/models",
      anthropic: "https://api.anthropic.com/v1/models",
    };
    const url = endpoints[config.provider] || `${config.baseUrl}/models`;
    const headers: Record<string, string> = {};
    if (config.provider === "gemini") headers["x-goog-api-key"] = config.apiKey || "";
    else if (config.provider === "anthropic") {
      headers["x-api-key"] = config.apiKey || "";
      headers["anthropic-version"] = "2023-06-01";
    } else if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
    const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.any([req.signal, AbortSignal.timeout(10000)]) });
    if (!response.ok) return Response.json({ success: false, error: "Não foi possível consultar os modelos do provedor." }, { status: 502 });
    const data = await response.json();
    const raw: Array<{ id?: string; name?: string }> = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
    const models = raw.filter((m) => typeof m.id === "string" || typeof m.name === "string")
      .map((m) => ({ id: (m.id || m.name || "").replace(/^models\//, ""), name: m.name || m.id }))
      .filter((m) => !/embed|rerank|whisper|tts|guard|image|audio/i.test(m.id));
    if (body.action === "auto-detect") {
      const onlineModels = [];
      for (const model of models.slice(0, 5)) {
        const start = Date.now();
        const result = await AIRouter.testConnection({ ...config, model: model.id });
        if (result.success) onlineModels.push({ ...model, isTestedOnline: true, latencyMs: Date.now() - start });
      }
      return Response.json({ success: !!onlineModels.length, onlineModels, bestModel: onlineModels[0]?.id, message: onlineModels.length ? "Modelos validados." : "Nenhum modelo respondeu." });
    }
    return Response.json({ success: true, provider: config.provider, models });
  } catch (error) { return aiError(error, "/api/ai/models"); }
}
