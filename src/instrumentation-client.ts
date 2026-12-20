import { reportClientError } from "@/lib/monitoring/client";

if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    if (event.error) reportClientError("client_error", event.error);
  });
  window.addEventListener("unhandledrejection", (event) => reportClientError("unhandled_rejection", event.reason));
}
