export async function* readChatStream(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      if (done && buffer.trim()) lines.push(buffer);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") { finished = true; return; }
        const event: unknown = JSON.parse(data);
        if (!event || typeof event !== "object") throw new Error("Resposta de áudio ou texto inválida.");
        if ("error" in event) throw new Error("Falha no provedor de IA.");
        if ("content" in event && typeof event.content === "string") yield event.content;
      }
      if (done) break;
    }
    throw new Error("A resposta foi interrompida. Tente novamente.");
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
