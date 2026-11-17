export interface ClientRuntimeErrorEntry {
  id: string;
  source: "window_error" | "unhandled_rejection" | "api_error";
  message: string;
  details?: string;
  timestamp: string;
}

const MAX_ERRORS = 40;
const capturedErrors: ClientRuntimeErrorEntry[] = [];
let installed = false;

export function installClientErrorTracker(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (event) => {
    const msg = event?.message || "خطأ غير متوقع في الواجهة";
    // Ignore benign HMR / WebSocket noise
    if (/WebSocket|HMR|ResizeObserver loop/i.test(msg)) return;
    recordClientError("window_error", msg, event?.filename ? `${event.filename}:${event.lineno || 0}` : undefined);
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event?.reason;
    const msg =
      typeof reason === "string"
        ? reason
        : reason?.message || "وعد غير معالج (Unhandled Rejection)";
    if (/WebSocket|AbortError/i.test(msg)) return;
    recordClientError("unhandled_rejection", msg);
  });
}

export function recordClientError(
  source: ClientRuntimeErrorEntry["source"],
  message: string,
  details?: string
): void {
  capturedErrors.unshift({
    id: `cerr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    source,
    message: String(message || "خطأ غير معروف").slice(0, 300),
    details: details ? String(details).slice(0, 240) : undefined,
    timestamp: new Date().toISOString(),
  });
  if (capturedErrors.length > MAX_ERRORS) {
    capturedErrors.length = MAX_ERRORS;
  }
}

export function getCapturedClientErrors(): ClientRuntimeErrorEntry[] {
  return [...capturedErrors];
}

export function clearCapturedClientErrors(): void {
  capturedErrors.length = 0;
}
