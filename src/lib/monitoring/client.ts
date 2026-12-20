import { makeMonitoringEvent, type EventKind } from "./events";

type ClientKind = Extract<EventKind, "client_error" | "unhandled_rejection" | "error_boundary">;
const recent = new Map<string, number>();

export function reportClientError(kind: ClientKind, error: unknown) {
  if (typeof window === "undefined") return;
  try {
    const event = makeMonitoringEvent(kind, window.location.pathname, error);
    const key = `${event.kind}:${event.route}:${event.fingerprint}`;
    const now = Date.now();
    if (now - (recent.get(key) ?? 0) < 60000) return;
    if (recent.size >= 100) recent.clear();
    recent.set(key, now);
    void fetch("/api/monitoring/events", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event), keepalive: true,
    }).catch(() => {});
  } catch {}
}
