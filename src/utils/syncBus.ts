import { useEffect, useRef } from "react";
import { invalidateApiGetCache, isApiRateLimited } from "./fetchSessionInterceptor";

export type SyncResource =
  | "*"
  | "auth"
  | "employees"
  | "managers"
  | "circulars"
  | "violations"
  | "warnings"
  | "achievements"
  | "evaluations"
  | "shifts"
  | "schedules"
  | "inspections"
  | "incidents"
  | "risks"
  | "equipment"
  | "fire_extinguishers"
  | "fire_training"
  | "first_aid"
  | "permissions"
  | "fingerprint_corrections"
  | "site_handovers"
  | "control_center"
  | "attendance"
  | "ministry_geofence"
  | "radar"
  | "branches"
  | "security_posts"
  | "settings"
  | "branding"
  | "app_design"
  | "dynamic_modules"
  | "employee_chat"
  | "key_management"
  | "maintenance"
  | "drills"
  | "addons"
  | "dev_center"
  | "notifications";

export type SyncTransportMode = "websocket" | "sse" | "polling";

export interface SyncBusStatus {
  transport: SyncTransportMode;
  wsConnected: boolean;
  sseConnected: boolean;
  lastKnownVersion: number;
}

export interface SyncEventPayload {
  type: "sync:init" | "sync:update" | "sync:manual";
  version: number;
  buildId?: string;
  resources?: SyncResource[];
  resourceVersions?: Record<string, number>;
  timestamp?: string;
}

type SyncListener = (event: SyncEventPayload) => void;
type StatusListener = (status: SyncBusStatus) => void;

class CentralSyncBus {
  private listeners = new Set<SyncListener>();
  private statusListeners = new Set<StatusListener>();
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private reconnectTimer: number | null = null;
  private sseFallbackTimer: number | null = null;
  private versionPollTimer: number | null = null;
  private wsPingTimer: number | null = null;
  private started = false;
  private unloading = false;
  private lastKnownVersion = 0;
  private initialBuildId: string | null = null;
  private wsConnected = false;
  private sseConnected = false;
  private reconnectAttempt = 0;
  private lastReconcileAt = 0;
  private reconcileInFlight: Promise<number> | null = null;

  public getStatus(): SyncBusStatus {
    const transport: SyncTransportMode = this.wsConnected
      ? "websocket"
      : this.sseConnected
      ? "sse"
      : "polling";
    return {
      transport,
      wsConnected: this.wsConnected,
      sseConnected: this.sseConnected,
      lastKnownVersion: this.lastKnownVersion,
    };
  }

  private notifyStatus() {
    const snapshot = this.getStatus();
    this.statusListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        // isolate listener error
      }
    });
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.start();
    this.statusListeners.add(listener);
    try {
      listener(this.getStatus());
    } catch {
      // isolate listener error
    }
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public start(): void {
    if (this.started || typeof window === "undefined") return;
    this.started = true;

    this.connectWebSocket();
    this.connectSseFallbackSoon();
    void this.reconcileWithServer(false);

    window.addEventListener("focus", this.handleWindowWake);
    window.addEventListener("online", this.handleWindowWake);
    window.addEventListener("beforeunload", this.handleBeforeUnload);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    // Lightweight fallback reconciliation check: only poll frequently when neither WS nor SSE is active
    this.versionPollTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      if (isApiRateLimited()) return;
      if (this.wsConnected || this.sseConnected) {
        // Light 90s sanity reconciliation when real-time socket/SSE is already healthy
        if (Date.now() - this.lastReconcileAt < 90000) return;
      }
      void this.reconcileWithServer(false);
    }, 20000);
  }

  private handleBeforeUnload = () => {
    this.unloading = true;
    this.stopWsPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.sseFallbackTimer !== null) {
      window.clearTimeout(this.sseFallbackTimer);
      this.sseFallbackTimer = null;
    }
    if (this.versionPollTimer !== null) {
      window.clearInterval(this.versionPollTimer);
      this.versionPollTimer = null;
    }
    try {
      this.ws?.close(1000, "page unload");
    } catch {
      // ignore
    }
    try {
      this.sse?.close();
    } catch {
      // ignore
    }
  };

  private stopWsPing() {
    if (this.wsPingTimer !== null) {
      window.clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
  }

  private handleWindowWake = () => {
    if (this.unloading || navigator.onLine === false) return;
    if (!this.wsConnected && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
      this.connectWebSocket();
    }
    if (!this.wsConnected && !this.sseConnected && !this.sse) {
      this.connectSse();
    }
    if (!isApiRateLimited() && Date.now() - this.lastReconcileAt >= 3000) {
      void this.reconcileWithServer(false);
    }
  };

  private handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      this.handleWindowWake();
    }
  };

  private connectSseFallbackSoon() {
    if (this.sseFallbackTimer !== null || this.unloading) return;
    this.sseFallbackTimer = window.setTimeout(() => {
      this.sseFallbackTimer = null;
      if (!this.wsConnected && !this.unloading) {
        this.connectSse();
      }
    }, 2500);
  }

  private connectWebSocket() {
    if (this.unloading || typeof window === "undefined" || typeof WebSocket === "undefined") return;
    if (navigator.onLine === false) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws/sync`;
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (this.unloading) {
          try {
            socket.close(1000, "page unload");
          } catch {
            // ignore
          }
          return;
        }
        this.wsConnected = true;
        this.reconnectAttempt = 0;
        if (this.sse) {
          this.sse.close();
          this.sse = null;
          this.sseConnected = false;
        }
        this.stopWsPing();
        this.wsPingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try {
              socket.send(JSON.stringify({ type: "sync:ping" }));
            } catch {
              // ignore transient send error
            }
          }
        }, 25000);
        this.notifyStatus();
      };

      socket.onmessage = (evt) => {
        try {
          const payload = JSON.parse(String(evt.data || "{}")) as Omit<SyncEventPayload, "type"> & {
            type?: SyncEventPayload["type"] | "sync:pong";
          };
          if (payload?.type === "sync:pong") {
            if (typeof payload.buildId === "string") {
              this.checkBuildUpdate(payload.buildId);
            }
            return;
          }
          this.handleIncomingPayload(payload as SyncEventPayload);
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        this.wsConnected = false;
        this.stopWsPing();
        if (this.ws === socket) this.ws = null;
        this.notifyStatus();
        if (!this.unloading) {
          this.connectSse();
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        this.wsConnected = false;
        this.notifyStatus();
        if (!this.unloading) {
          this.connectSse();
        }
      };
    } catch {
      if (!this.unloading) {
        this.connectSse();
        this.scheduleReconnect();
      }
    }
  }

  private connectSse() {
    if (this.unloading || typeof window === "undefined" || typeof EventSource === "undefined") return;
    if (navigator.onLine === false) return;
    if (this.sse || this.wsConnected) return;
    try {
      const es = new EventSource("/api/sync/stream");
      this.sse = es;
      es.onopen = () => {
        this.sseConnected = true;
        this.notifyStatus();
      };
      es.addEventListener("sync_init", (evt: MessageEvent) => {
        try {
          this.handleIncomingPayload(JSON.parse(evt.data) as SyncEventPayload);
        } catch {}
      });
      es.addEventListener("sync_update", (evt: MessageEvent) => {
        try {
          this.handleIncomingPayload(JSON.parse(evt.data) as SyncEventPayload);
        } catch {}
      });
      es.onerror = () => {
        this.sseConnected = false;
        this.notifyStatus();
        if (es.readyState === EventSource.CLOSED) {
          if (this.sse === es) this.sse = null;
        }
      };
    } catch {
      // ignore
    }
  }

  private scheduleReconnect() {
    if (this.unloading || this.reconnectTimer !== null) return;
    const delay = Math.min(20000, 2000 * Math.pow(1.6, Math.min(this.reconnectAttempt, 5)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.unloading || navigator.onLine === false) return;
      this.connectWebSocket();
      if (!isApiRateLimited() && Date.now() - this.lastReconcileAt >= 5000) {
        void this.reconcileWithServer(false);
      }
    }, delay);
  }

  private checkBuildUpdate(nextBuildId?: string) {
    if (!nextBuildId || typeof window === "undefined") return;
    if (!this.initialBuildId) {
      this.initialBuildId = nextBuildId;
      return;
    }
    if (this.initialBuildId !== nextBuildId) {
      try {
        const lastReloaded = sessionStorage.getItem("raseen_reloaded_build_id");
        if (lastReloaded === nextBuildId) {
          this.initialBuildId = nextBuildId;
          return;
        }
        sessionStorage.setItem("raseen_reloaded_build_id", nextBuildId);
      } catch {
        // ignore storage restrictions
      }
      this.initialBuildId = nextBuildId;
      invalidateApiGetCache();
      try {
        navigator.serviceWorker?.controller?.postMessage({ type: "PURGE_RUNTIME_CACHE" });
      } catch {
        // ignore SW errors
      }
      window.setTimeout(() => {
        window.location.reload();
      }, 350);
    }
  }

  private handleIncomingPayload(payload: SyncEventPayload) {
    if (!payload || typeof payload.version !== "number") return;
    this.checkBuildUpdate(payload.buildId);

    if (payload.type === "sync:init") {
      if (this.lastKnownVersion > 0 && payload.version > this.lastKnownVersion) {
        this.lastKnownVersion = payload.version;
        invalidateApiGetCache();
        this.notifyStatus();
        this.emit({
          type: "sync:update",
          version: payload.version,
          resources: ["*"],
          timestamp: payload.timestamp,
        });
      } else {
        this.lastKnownVersion = Math.max(this.lastKnownVersion, payload.version);
        this.notifyStatus();
      }
      return;
    }

    if (payload.version <= this.lastKnownVersion && payload.type !== "sync:manual") {
      return;
    }
    this.lastKnownVersion = Math.max(this.lastKnownVersion, payload.version);
    invalidateApiGetCache();
    this.notifyStatus();
    this.emit(payload);
  }

  public async reconcileWithServer(
    forceBroadcast = false,
    resources: SyncResource[] = ["*"]
  ): Promise<number> {
    if (typeof window === "undefined" || navigator.onLine === false) return this.lastKnownVersion;
    if (!forceBroadcast && isApiRateLimited()) {
      return this.lastKnownVersion;
    }
    if (!forceBroadcast && Date.now() - this.lastReconcileAt < 2000) {
      return this.reconcileInFlight || this.lastKnownVersion;
    }
    if (this.reconcileInFlight) {
      if (!forceBroadcast) return this.reconcileInFlight;
      await this.reconcileInFlight.catch(() => this.lastKnownVersion);
    }

    this.lastReconcileAt = Date.now();
    const run = (async () => {
      try {
        const res = await fetch("/api/sync/version", { cache: "no-store" });
        if (!res.ok) return this.lastKnownVersion;
        const data = await res.json();
        if (typeof data?.buildId === "string") {
          this.checkBuildUpdate(data.buildId);
        }
        const serverVersion = Number(data?.version || 0);
        if (forceBroadcast || (this.lastKnownVersion > 0 && serverVersion > this.lastKnownVersion)) {
          this.lastKnownVersion = Math.max(this.lastKnownVersion, serverVersion);
          invalidateApiGetCache();
          this.notifyStatus();
          this.emit({
            type: forceBroadcast ? "sync:manual" : "sync:update",
            version: this.lastKnownVersion,
            resources,
            timestamp: new Date().toISOString(),
          });
        } else {
          this.lastKnownVersion = Math.max(this.lastKnownVersion, serverVersion);
          this.notifyStatus();
        }
        return this.lastKnownVersion;
      } catch {
        return this.lastKnownVersion;
      } finally {
        this.reconcileInFlight = null;
      }
    })();

    this.reconcileInFlight = run;
    return run;
  }

  public emitLocalAll(resources: SyncResource[] = ["*"]): void {
    invalidateApiGetCache();
    this.emit({
      type: "sync:manual",
      version: this.lastKnownVersion,
      resources,
      timestamp: new Date().toISOString(),
    });
  }

  private emit(event: SyncEventPayload) {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // isolate individual listener errors
      }
    });
  }

  public subscribe(listener: SyncListener): () => void {
    this.start();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const syncBus = new CentralSyncBus();

export async function triggerManualFullSync(): Promise<{ ok: boolean; version: number }> {
  syncBus.start();
  const version = await syncBus.reconcileWithServer(true);
  return { ok: true, version };
}

export function useSyncRefresh(
  resources: SyncResource[],
  onRefresh: (event: SyncEventPayload) => void,
  enabled = true
): void {
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;

  const resourcesKey = resources.join(",");
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const watched = new Set<SyncResource>(resourcesKey.split(",").filter(Boolean) as SyncResource[]);

    const unsubscribe = syncBus.subscribe((event) => {
      const incoming = event.resources || [];
      const matches =
        watched.has("*") ||
        incoming.includes("*") ||
        incoming.some((r) => watched.has(r));

      if (!matches) return;

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        callbackRef.current(event);
      }, 140);
    });

    return () => {
      unsubscribe();
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [resourcesKey, enabled]);
}
