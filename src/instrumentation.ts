import type { Instrumentation } from "next";
import { logMonitoringEvent } from "@/lib/monitoring/server";

export const onRequestError: Instrumentation.onRequestError = (error, request) => {
  logMonitoringEvent("server_request", request.path, error);
};
