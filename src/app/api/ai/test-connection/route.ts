import { AIRouter } from "@/lib/ai/router";
import { aiError, prepareAIRequest, settingsRequestConfig } from "@/lib/ai/server-security";

export async function POST(req: Request) {
  try {
    const { user, body } = await prepareAIRequest(req);
    const config = await settingsRequestConfig(body, user.id);
    const result = await AIRouter.testConnection(config);
    return Response.json(result.success ? result : { success: false, message: "Falha na conexão. Verifique a chave, o modelo e o provedor." });
  } catch (error) { return aiError(error, "/api/ai/test-connection"); }
}
