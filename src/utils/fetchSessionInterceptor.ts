const AUTH_STORAGE_KEY = "security_auth_user_v1";

let installed = false;

export function getActiveSessionHeaders(): Record<string, string> {
  try {
    const rawSession = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawSession) return {};
    const parsed = JSON.parse(rawSession);
    if (parsed && parsed.id && parsed.role) {
      return {
        "x-user-id": String(parsed.id),
        "x-user-role": String(parsed.role),
      };
    }
  } catch {
    //
  }
  return {};
}

export function installFetchSessionInterceptor(): void {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") {
    return;
  }
  installed = true;

  const originalFetch = window.fetch.bind(window);

  const wrappedFetch: typeof window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    try {
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;

      const isSameOriginApi =
        urlStr.startsWith("/api/") ||
        urlStr.startsWith(`${window.location.origin}/api/`);

      if (isSameOriginApi) {
        const sessionHeaders = getActiveSessionHeaders();
        if (sessionHeaders["x-user-id"]) {
          const mergedHeaders = new Headers(
            init?.headers || (input instanceof Request ? input.headers : undefined)
          );
          if (!mergedHeaders.has("x-user-id")) {
            mergedHeaders.set("x-user-id", sessionHeaders["x-user-id"]);
          }
          if (!mergedHeaders.has("x-user-role")) {
            mergedHeaders.set("x-user-role", sessionHeaders["x-user-role"]);
          }
          return originalFetch(input, {
            ...init,
            headers: mergedHeaders,
          });
        }
      }
    } catch {
      // Fallback safely if localStorage/URL cannot be parsed
    }

    return originalFetch(input, init);
  };

  try {
    const ownDesc = Object.getOwnPropertyDescriptor(window, "fetch");
    if (!ownDesc || ownDesc.writable) {
      try {
        window.fetch = wrappedFetch;
        return;
      } catch {
        // Fall through to Object.defineProperty
      }
    }
    if (!ownDesc || ownDesc.configurable) {
      Object.defineProperty(window, "fetch", {
        value: wrappedFetch,
        writable: true,
        configurable: true,
        enumerable: ownDesc ? ownDesc.enumerable : true,
      });
    }
  } catch {
    // Do not crash application bootstrap if host environment freezes window.fetch
  }
}
