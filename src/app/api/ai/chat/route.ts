import { AIRouter } from "@/lib/ai/router";
import { logMonitoringEvent } from "@/lib/monitoring/server";
import { aiError, loadAIConfig, prepareAIRequest, validateMessages } from "@/lib/ai/server-security";

export async function POST(req: Request) {
  try {
    const { user, body } = await prepareAIRequest(req);
    const messages = validateMessages(body.messages);
    const config = await loadAIConfig(user.id);
    const shortText = (value: unknown, fallback: string) => typeof value === "string" ? value.slice(0, 160) : fallback;
    const system = AIRouter.buildSystemPrompt({
      scenarioId: shortText(body.topic || body.scenarioId, "Free Conversation"),
      persona: shortText(body.persona, "sarah"),
      userLevel: shortText(body.level, "B1+"),
    });
    const abort = new AbortController();
    const request = { messages: [{ role: "system" as const, content: system }, ...messages], signal: AbortSignal.any([req.signal, abort.signal]) };
    if (body.stream === false) return Response.json(await AIRouter.generate(request, config));
    const encoder = new TextEncoder();
    const iterator = AIRouter.stream(request, config)[Symbol.asyncIterator]();
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          const next = await iterator.next();
          if (next.done) {
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
          } else {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: next.value })}\n\n`));
          }
        } catch (error) {
          logMonitoringEvent("ai_failure", "/api/ai/chat", error);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: "Falha no provedor de IA." })}\n\n`));
          controller.close();
        }
      },
      async cancel() { abort.abort(); await iterator.return?.(); },
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) { return aiError(error, "/api/ai/chat"); }
}
