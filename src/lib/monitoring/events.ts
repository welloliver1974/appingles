export const eventKinds = ["server_request", "ai_failure", "backup_failure", "client_error", "unhandled_rejection", "error_boundary"] as const;
export type EventKind = (typeof eventKinds)[number];
const routes = new Set(["/", "/login", "/signup", "/dashboard", "/learn", "/talk", "/test", "/vocabulary", "/progress", "/settings", "/auth/callback", "/api/ai/chat", "/api/ai/evaluate", "/api/ai/models", "/api/ai/credentials", "/api/ai/test-connection", "/api/learning-backup", "/api/health"]);
const names = new Set(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "URIError", "EvalError", "AbortError", "UnknownError"]);

export function monitoringRoute(path: unknown): string {
  if (typeof path !== "string") return "other";
  const clean = path.split(/[?#]/, 1)[0];
  return routes.has(clean) ? clean : "other";
}

export function errorFingerprint(error: unknown): string {
  if (!(error instanceof Error)) return "00000000";
  // Exclude the first line, which normally contains the error message.
  const frames = (error.stack || "").split("\n").slice(1, 9).join("\n");
  let hash = 2166136261;
  for (let i = 0; i < frames.length; i++) hash = Math.imul(hash ^ frames.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function makeMonitoringEvent(kind: EventKind, path: unknown, error?: unknown) {
  return {
    kind,
    route: monitoringRoute(path),
    name: error instanceof Error && names.has(error.name) ? error.name : "UnknownError",
    fingerprint: errorFingerprint(error),
  };
}

export function parseClientEvent(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  if (v.kind !== "client_error" && v.kind !== "unhandled_rejection" && v.kind !== "error_boundary") return null;
  if (typeof v.name !== "string" || !names.has(v.name) || typeof v.fingerprint !== "string" || !/^[a-f0-9]{8}$/.test(v.fingerprint)) return null;
  return { kind: v.kind, route: monitoringRoute(v.route), name: v.name, fingerprint: v.fingerprint };
}
