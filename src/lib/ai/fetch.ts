export function fetchAI(url: string, options: RequestInit, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(30000);
  return fetch(url, { ...options, redirect: "error", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
}
