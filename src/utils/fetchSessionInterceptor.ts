const AUTH_STORAGE_KEY = "security_auth_user_v1";
export const OWNER_TOKEN_STORAGE_KEY = "raseen_owner_token_v1";

let installed = false;

interface CacheEntry {
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  bodyText: string;
  cachedAt: number;
}

const GET_CACHE_TTL_MS = 1500;
const MAX_CACHE_ENTRIES = 60;
const getResponseCache = new Map<string, CacheEntry>();
const inFlightGetRequests = new Map<string, Promise<Response>>();

let rateLimitedUntilMs = 0;

export function isApiRateLimited(): boolean {
  return Date.now() < rateLimitedUntilMs;
}

export function getRateLimitRemainingMs(): number {
  return Math.max(0, rateLimitedUntilMs - Date.now());
}

export function invalidateApiGetCache(pathPrefix?: string): void {
  if (!pathPrefix) {
    getResponseCache.clear();
    return;
  }
  for (const key of getResponseCache.keys()) {
    if (key.includes(pathPrefix)) {
      getResponseCache.delete(key);
    }
  }
}

export function getActiveSessionHeaders(): Record<string, string> {
  try {
    const rawSession = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawSession) return {};
    const parsed = JSON.parse(rawSession);
    if (parsed && parsed.id && parsed.role) {
      const headers: Record<string, string> = {
        "x-user-id": String(parsed.id),
        "x-user-role": String(parsed.role),
      };
      if (parsed.role === "owner") {
        const ownerToken = localStorage.getItem(OWNER_TOKEN_STORAGE_KEY);
        if (ownerToken) {
          headers["x-owner-token"] = ownerToken;
        }
      }
      return headers;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const trimmed = headerVal.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(15000, Math.max(400, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(15000, diff);
  }
  return null;
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isStreamEndpoint(urlStr: string): boolean {
  return (
    urlStr.includes("/api/sync/stream") ||
    urlStr.includes("/api/radar/stream") ||
    urlStr.includes("/api/chat")
  );
}

function isAiMutationEndpoint(urlStr: string): boolean {
  return (
    urlStr.includes("/api/chat") ||
    urlStr.includes("/api/enhance-prompt") ||
    urlStr.includes("/api/ai-center/")
  );
}

function shouldCacheGetEndpoint(urlStr: string): boolean {
  if (isStreamEndpoint(urlStr)) return false;
  if (urlStr.includes("/api/sync/version")) return false;
  return true;
}

function buildRequestCacheKey(urlStr: string, headers: Headers): string {
  const uid = headers.get("x-user-id") || "guest";
  const role = headers.get("x-user-role") || "none";
  return `${uid}:${role}:${urlStr}`;
}

function storeCachedGet(key: string, res: Response, bodyText: string): void {
  if (getResponseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = getResponseCache.keys().next().value;
    if (oldestKey) getResponseCache.delete(oldestKey);
  }
  const headers: Array<[string, string]> = [];
  res.headers.forEach((value, name) => {
    headers.push([name, value]);
  });
  getResponseCache.set(key, {
    status: res.status,
    statusText: res.statusText,
    headers,
    bodyText,
    cachedAt: Date.now(),
  });
}

function buildResponseFromCacheEntry(entry: CacheEntry): Response {
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
  });
}

export async function safeReadJson<T = any>(
  res: Response,
  fallback: T = {} as T
): Promise<T> {
  try {
    const text = await res.text();
    if (!text || !text.trim()) return fallback;
    try {
      return JSON.parse(text) as T;
    } catch {
      const trimmed = text.trim();
      if (res.status === 429 || /rate\s*exceeded|too\s*many\s*requests/i.test(trimmed)) {
        return {
          ...((fallback as object) || {}),
          error: "تم تجاوز الحد المسموح من الطلبات مؤقتاً، يرجى الانتظار لحظات والمحاولة مجدداً.",
          rateLimited: true,
        } as unknown as T;
      }
      return {
        ...((fallback as object) || {}),
        error: trimmed.length < 220 ? trimmed : "استجابة غير صالحة من الخادم.",
      } as unknown as T;
    }
  } catch {
    return fallback;
  }
}

export function extractApiErrorMessage(
  res: Response,
  data: any,
  fallbackMsg = "تعذر إتمام الطلب، يرجى المحاولة لاحقاً."
): string {
  if (res.status === 429 || data?.rateLimited) {
    return "تم إرسال طلبات متكررة بسرعة (تجاوز الحد المؤقت للخادم). انتظر ثوانٍ قليلة ثم أعد المحاولة.";
  }
  const msg = String(data?.error || data?.message || "").trim();
  if (/rate\s*exceeded|too\s*many\s*requests/i.test(msg)) {
    return "تم إرسال طلبات متكررة بسرعة (تجاوز الحد المؤقت للخادم). انتظر ثوانٍ قليلة ثم أعد المحاولة.";
  }
  return msg || fallbackMsg;
}

export function installFetchSessionInterceptor(): void {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") {
    return;
  }
  installed = true;

  const originalFetch = window.fetch.bind(window);

  const executeWithRetry = async (
    input: RequestInfo | URL,
    nextInit: RequestInit,
    urlStr: string,
    method: string
  ): Promise<Response> => {
    const maxRetries =
      method === "GET"
        ? 3
        : isAiMutationEndpoint(urlStr)
        ? 0
        : 1;

    let attempt = 0;
    while (true) {
      const res = await originalFetch(input, nextInit);
      if (res.status !== 429) {
        return res;
      }

      const retryAfterHeader = parseRetryAfterMs(res.headers.get("retry-after"));
      const baseDelay = retryAfterHeader ?? Math.round(900 * Math.pow(2, attempt));
      const jitter = Math.round(Math.random() * 350);
      const waitMs = Math.min(10000, baseDelay + jitter);
      rateLimitedUntilMs = Math.max(rateLimitedUntilMs, Date.now() + waitMs);

      if (attempt >= maxRetries || nextInit.signal?.aborted) {
        return res;
      }

      attempt += 1;
      await sleep(waitMs, nextInit.signal);
    }
  };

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
        const mergedHeaders = new Headers(
          init?.headers || (input instanceof Request ? input.headers : undefined)
        );
        if (sessionHeaders["x-user-id"] && !mergedHeaders.has("x-user-id")) {
          mergedHeaders.set("x-user-id", sessionHeaders["x-user-id"]);
        }
        if (sessionHeaders["x-user-role"] && !mergedHeaders.has("x-user-role")) {
          mergedHeaders.set("x-user-role", sessionHeaders["x-user-role"]);
        }
        if (sessionHeaders["x-owner-token"] && !mergedHeaders.has("x-owner-token")) {
          mergedHeaders.set("x-owner-token", sessionHeaders["x-owner-token"]);
        } else if (
          !mergedHeaders.has("x-owner-token") &&
          (mergedHeaders.get("x-user-role") === "owner" ||
            urlStr.includes("/api/owner/") ||
            urlStr.includes("/api/auth/session-profile"))
        ) {
          try {
            const fallbackOwnerToken = localStorage.getItem(OWNER_TOKEN_STORAGE_KEY);
            if (fallbackOwnerToken) {
              mergedHeaders.set("x-owner-token", fallbackOwnerToken);
            }
          } catch {
            // ignore storage errors
          }
        }

        const method = String(
          init?.method || (input instanceof Request ? input.method : "GET")
        ).toUpperCase();

        const nextInit: RequestInit = {
          ...init,
          headers: mergedHeaders,
        };
        if (method === "GET" && !nextInit.cache) {
          nextInit.cache = "no-store";
        }

        // Any mutating request invalidates cached GET snapshots immediately
        if (method !== "GET" && method !== "HEAD") {
          invalidateApiGetCache();
          return executeWithRetry(input, nextInit, urlStr, method);
        }

        if (isStreamEndpoint(urlStr)) {
          return originalFetch(input, nextInit);
        }

        const cacheKey = buildRequestCacheKey(urlStr, mergedHeaders);
        const allowCache = shouldCacheGetEndpoint(urlStr) && !init?.signal;

        if (allowCache) {
          const cached = getResponseCache.get(cacheKey);
          if (cached && Date.now() - cached.cachedAt < GET_CACHE_TTL_MS) {
            return buildResponseFromCacheEntry(cached);
          }
        }

        // Coalesce concurrent identical GET requests (when caller doesn't pass custom abort signal)
        if (!init?.signal) {
          const existingInFlight = inFlightGetRequests.get(cacheKey);
          if (existingInFlight) {
            const sharedRes = await existingInFlight;
            return sharedRes.clone();
          }

          const fetchPromise = (async () => {
            try {
              const res = await executeWithRetry(input, nextInit, urlStr, method);
              if (res.ok && allowCache) {
                try {
                  const clonedForCache = res.clone();
                  const bodyText = await clonedForCache.text();
                  storeCachedGet(cacheKey, res, bodyText);
                } catch {
                  // ignore cache clone failure
                }
              }
              return res;
            } finally {
              inFlightGetRequests.delete(cacheKey);
            }
          })();

          inFlightGetRequests.set(cacheKey, fetchPromise);
          const resolved = await fetchPromise;
          return resolved.clone();
        }

        return executeWithRetry(input, nextInit, urlStr, method);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        throw err;
      }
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
