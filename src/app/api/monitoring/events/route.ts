import { createClient } from "@/lib/supabase/server";
import { parseClientEvent } from "@/lib/monitoring/events";

// Bound each instance's intake. Authentication is required before any event is logged.
const windows = new Map<string, { count: number; until: number }>();
function allow(userId: string) {
  const now = Date.now();
  const current = windows.get(userId);
  if (current && current.until > now) {
    if (current.count >= 20) return false;
    current.count++;
    return true;
  }
  if (windows.size >= 1000) {
    for (const [key, value] of windows) if (value.until <= now) windows.delete(key);
    if (windows.size >= 1000) return false;
  }
  windows.set(userId, { count: 1, until: now + 60000 });
  return true;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== (process.env.APP_ORIGIN || new URL(request.url).origin)) return new Response(null, { status: 403 });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) { await reader.cancel(); return new Response(null, { status: 413 }); }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const event = parseClientEvent(JSON.parse(body));
    if (!event) return new Response(null, { status: 400 });
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return new Response(null, { status: 401 });
    if (!allow(user.id)) return new Response(null, { status: 429 });
    console.error(JSON.stringify({ service: "english-lab", timestamp: new Date().toISOString(), ...event }));
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 400 });
  }
}
