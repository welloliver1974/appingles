import { makeMonitoringEvent, type EventKind } from "./events";

export function logMonitoringEvent(kind: EventKind, route: unknown, error?: unknown) {
  console.error(JSON.stringify({ service: "english-lab", timestamp: new Date().toISOString(), ...makeMonitoringEvent(kind, route, error) }));
}
