import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { logMonitoringEvent } from "@/lib/monitoring/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { AIProviderConfig, AIProviderType, ChatMessage } from "./types";

const providers: AIProviderType[] = ["openrouter", "nvidia", "groq", "openai", "gemini", "anthropic", "ollama", "custom"];

export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function requireAIUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new RequestError(401, "Sessão inválida. Entre novamente.");
  return { user, supabase };
}

export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const expected = process.env.APP_ORIGIN || new URL(req.url).origin;
  if (origin && origin !== expected) throw new RequestError(403, "Origem não autorizada.");
}

export async function prepareAIRequest(req: Request) {
  checkOrigin(req);
  const { user } = await requireAIUser();
  await enforceAIRateLimit(user.id);
  const body = await readBody(req);
  return { user, body };
}

export async function settingsRequestConfig(body: Record<string, unknown>, userId: string) {
  const provider = body.provider;
  let apiKey = body.apiKey;
  if (!apiKey && provider !== "ollama") {
    const saved = await loadAIConfig(userId);
    if (saved.provider !== provider || (saved.baseUrl || "") !== (body.baseUrl || "")) {
      throw new RequestError(400, "Informe uma chave para este provedor.");
    }
    apiKey = saved.apiKey;
  }
  return validateConfig({ ...body, apiKey, model: body.model || "default" });
}

export function getAIAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new RequestError(503, "Armazenamento seguro de IA não configurado.");
  return createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function enforceAIRateLimit(userId: string) {
  const { data, error } = await getAIAdmin().rpc("consume_ai_request", { p_user_id: userId });
  if (error) throw new RequestError(503, "Controle de uso da IA indisponível.");
  if (!data) throw new RequestError(429, "Limite de solicitações atingido. Tente novamente em um minuto.");
}

function encryptionKey() {
  const raw = process.env.AI_CREDENTIALS_ENCRYPTION_KEY;
  const key = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (key.length !== 32) throw new RequestError(503, "Chave de criptografia de IA não configurada.");
  return key;
}

export function encryptConfig(config: AIProviderConfig, userId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(config), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64")).join(".");
}

export function decryptConfig(value: string, userId: string): AIProviderConfig {
  const [iv, tag, ciphertext] = value.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
}

export function validateConfig(input: unknown, requireKey = true): AIProviderConfig {
  if (!input || typeof input !== "object") throw new RequestError(400, "Configuração de IA inválida.");
  const c = input as Record<string, unknown>;
  if (!providers.includes(c.provider as AIProviderType) || typeof c.model !== "string" || !/^[a-zA-Z0-9_./:@-]{1,160}$/.test(c.model) || c.model.includes("..")) {
    throw new RequestError(400, "Provedor ou modelo inválido.");
  }
  if (c.apiKey !== undefined && (typeof c.apiKey !== "string" || c.apiKey.length > 2048 || /[\r\n]/.test(c.apiKey))) {
    throw new RequestError(400, "Chave de API inválida.");
  }
  if (requireKey && c.provider !== "ollama" && !c.apiKey) throw new RequestError(400, "Configure uma chave de IA em Configurações.");
  let baseUrl: string | undefined;
  if (c.provider === "custom" || c.provider === "ollama") {
    const requested = typeof c.baseUrl === "string" ? c.baseUrl.replace(/\/+$/, "") : "";
    const allowed = (process.env.AI_ALLOWED_BASE_URLS || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
    if (!requested || !allowed.includes(requested)) throw new RequestError(400, "URL do provedor não autorizada pelo servidor.");
    const url = new URL(requested);
    if ((url.protocol !== "https:" && !(c.provider === "ollama" && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) || url.username || url.password || url.search || url.hash) {
      throw new RequestError(400, "URL do provedor inválida.");
    }
    baseUrl = requested;
  } else if (c.baseUrl) {
    throw new RequestError(400, "URL personalizada não permitida para este provedor.");
  }
  const temperature = c.temperature ?? 0.7;
  const maxTokens = c.maxTokens ?? 2048;
  if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0 || temperature > 2 ||
      typeof maxTokens !== "number" || !Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 8192) {
    throw new RequestError(400, "Parâmetros de geração inválidos.");
  }
  return { provider: c.provider as AIProviderType, model: c.model, apiKey: c.apiKey as string | undefined, baseUrl, temperature, maxTokens };
}

export async function loadAIConfig(userId: string) {
  const { data, error } = await getAIAdmin().from("ai_credentials").select("encrypted_config").eq("user_id", userId).maybeSingle();
  if (error) throw new RequestError(503, "Armazenamento seguro de IA indisponível.");
  if (!data) throw new RequestError(400, "Configure sua IA em Configurações.");
  return validateConfig(decryptConfig(data.encrypted_config, userId));
}

export function validateMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new RequestError(400, "Mensagens inválidas.");
  let total = 0;
  for (const m of value) {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim()) throw new RequestError(400, "Mensagens inválidas.");
    total += m.content.length;
  }
  if (total > 60000) throw new RequestError(400, "Conversa muito longa.");
  return value as ChatMessage[];
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new RequestError(415, "JSON necessário.");
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError(400, "Corpo inválido.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 256000) { await reader.cancel(); throw new RequestError(413, "Requisição muito grande."); }
    chunks.push(value);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch { throw new RequestError(400, "JSON inválido."); }
}

export function aiError(error: unknown, route = "other") {
  if (!(error instanceof RequestError) || error.status >= 500) logMonitoringEvent("ai_failure", route, error);
  if (error instanceof RequestError) return Response.json({ error: error.message, message: error.message, success: false }, { status: error.status });
  return Response.json({ error: "Falha ao processar a solicitação de IA.", success: false }, { status: 500 });
}
