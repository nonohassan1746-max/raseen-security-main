import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppSettings, BrandingAuditLogRecord, OrganizationBranding, AuthUser as User } from "../types";
import {
  syncBus,
  SyncBusStatus,
  SyncEventPayload,
  SyncResource,
  SyncTransportMode,
} from "../utils/syncBus";
import { isApiRateLimited } from "../utils/fetchSessionInterceptor";

export const DEFAULT_RASEEN_BRANDING: OrganizationBranding = {
  tenantId: "raseen-default",
  organizationName: "منظومة رَصِين",
  organizationSubtitle: "RASEEN SECURITY & SAFETY",
  departmentName: "إدارة الأمن والسلامة",
  systemName: "منظومة رَصِين للأمن والسلامة",
  slogan: "معاً .. لبيئة عمل آمنة ومستدامة",
  logoDataUrl: null,
  primaryColor: "#0a2540",
  secondaryColor: "#0891b2",
  isDefaultRaseen: true,
  updatedAt: new Date().toISOString(),
  updatedBy: "النظام الأساسي",
};

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  selectedModel: "gemini-3.8-flash",
  responseTone: "balanced",
  systemInstruction: "تطبيق معايير السلامة والأمن المهني المعتمدة في منظومة رَصِين والالتزام بنطاق التغطية الجغرافي والورديات.",
  operationalInstructions: "الالتزام الكامل بالزي الرسمي، تفقد نقاط التفتيش في موعدها، ورفع البلاغات والمخالفات فور رصدها.",
  notificationsEnabled: true,
  geofenceRadiusMeters: 50,
};

const STORAGE_KEY = "security_settings_v1";
const BRANDING_CACHE_KEY = "raseen_branding_cache_v1";

function shiftHexColor(hex: string, percent: number): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "0a2540";
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 0xff) + (255 * percent) / 100)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 0xff) + (255 * percent) / 100)));
  const b = Math.min(255, Math.max(0, Math.round((num & 0xff) + (255 * percent) / 100)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function applyBrandThemeVariables(primaryColor?: string, secondaryColor?: string) {
  if (typeof document === "undefined") return;
  const primary = /^#[0-9a-fA-F]{6}$/.test(primaryColor || "") ? primaryColor! : "#0a2540";
  const secondary = /^#[0-9a-fA-F]{6}$/.test(secondaryColor || "") ? secondaryColor! : "#0891b2";
  const root = document.documentElement;
  root.style.setProperty("--brand-primary", primary);
  root.style.setProperty("--brand-primary-mid", shiftHexColor(primary, 6));
  root.style.setProperty("--brand-primary-dark", shiftHexColor(primary, -6));
  root.style.setProperty("--brand-secondary", secondary);
  root.style.setProperty("--brand-secondary-light", shiftHexColor(secondary, 10));
}

function buildAuthHeaders(actor?: Partial<User> | null): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (actor?.id) headers["x-user-id"] = actor.id;
  if (actor?.role) headers["x-user-role"] = actor.role;
  return headers;
}

function getScopedTenantParam(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("tenant");
    if (fromUrl && fromUrl.trim()) {
      return fromUrl.trim();
    }
    return "";
  } catch {
    return "";
  }
}

export interface UnifiedRealtimeSyncResult {
  ok: boolean;
  version: number;
  transport: SyncTransportMode;
  syncedAt: string;
}

export interface UnifiedRealtimeSyncStatus {
  transport: SyncTransportMode;
  wsConnected: boolean;
  version: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
}

export interface UnifiedRealtimeSyncOptions {
  resources?: SyncResource[];
  fallbackPollIntervalMs?: number;
  heartbeatPollIntervalMs?: number;
  onSync: (event: SyncEventPayload) => void | Promise<void>;
  onStatusChange?: (status: SyncBusStatus) => void;
}

export interface UnifiedRealtimeSyncController {
  syncNow: (overrideResources?: SyncResource[]) => Promise<UnifiedRealtimeSyncResult>;
  stop: () => void;
}

/**
 * دالة موحدة لإدارة المزامنة الفورية (WebSockets كقناة أساسية + Polling تكيفي كبديل تلقائي)
 * لضمان انعكاس تعديلات لوحة تحكم المدير فوراً في واجهات الموظفين دون إعادة تحميل التطبيق.
 */
export function createUnifiedRealtimeSync(
  options: UnifiedRealtimeSyncOptions
): UnifiedRealtimeSyncController {
  const watchedList: SyncResource[] =
    options.resources && options.resources.length > 0 ? options.resources : ["*"];
  const watchedSet = new Set<SyncResource>(watchedList);
  const fallbackPollMs = Math.max(2500, options.fallbackPollIntervalMs ?? 5000);
  const heartbeatPollMs = Math.max(10000, options.heartbeatPollIntervalMs ?? 30000);

  let stopped = false;
  let debounceTimer: number | null = null;
  let pollTimer: number | null = null;
  let currentStatus: SyncBusStatus = syncBus.getStatus();

  const clearPollTimer = () => {
    if (pollTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const runOnSync = async (event: SyncEventPayload) => {
    if (stopped) return;
    try {
      await options.onSync(event);
    } catch {
      // isolate callback error
    }
  };

  const scheduleNextPoll = () => {
    clearPollTimer();
    if (stopped || typeof window === "undefined") return;
    const delay =
      currentStatus.wsConnected || currentStatus.sseConnected
        ? heartbeatPollMs
        : fallbackPollMs;
    pollTimer = window.setTimeout(async () => {
      if (stopped) return;
      if (
        !isApiRateLimited() &&
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        await syncBus.reconcileWithServer(false, watchedList);
      }
      scheduleNextPoll();
    }, delay);
  };

  syncBus.start();

  const unsubscribeEvents = syncBus.subscribe((event) => {
    if (stopped) return;
    const incoming = event.resources || [];
    const matches =
      watchedSet.has("*") ||
      incoming.includes("*") ||
      incoming.some((resource) => watchedSet.has(resource));
    if (!matches) return;

    if (debounceTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(debounceTimer);
    }
    if (typeof window !== "undefined") {
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void runOnSync(event);
      }, 120);
    } else {
      void runOnSync(event);
    }
  });

  const unsubscribeStatus = syncBus.subscribeStatus((status) => {
    if (stopped) return;
    const wasWsConnected = currentStatus.wsConnected;
    currentStatus = status;
    try {
      options.onStatusChange?.(status);
    } catch {
      // isolate listener error
    }
    if (wasWsConnected !== status.wsConnected) {
      if (!status.wsConnected) {
        void syncBus.reconcileWithServer(false, watchedList);
      }
      scheduleNextPoll();
    }
  });

  scheduleNextPoll();

  const syncNow = async (
    overrideResources?: SyncResource[]
  ): Promise<UnifiedRealtimeSyncResult> => {
    const targetResources =
      overrideResources && overrideResources.length > 0 ? overrideResources : watchedList;
    const version = await syncBus.reconcileWithServer(true, targetResources);
    await runOnSync({
      type: "sync:manual",
      version,
      resources: targetResources,
      timestamp: new Date().toISOString(),
    });
    const latestStatus = syncBus.getStatus();
    return {
      ok: true,
      version: Math.max(version, latestStatus.lastKnownVersion),
      transport: latestStatus.transport,
      syncedAt: new Date().toISOString(),
    };
  };

  const stop = () => {
    stopped = true;
    unsubscribeEvents();
    unsubscribeStatus();
    clearPollTimer();
    if (debounceTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  return { syncNow, stop };
}

interface SettingsContextType {
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => void;
  saveSystemSettings: (
    updates: Partial<AppSettings>,
    actor?: Partial<User> | null
  ) => Promise<{ ok: boolean; message?: string; error?: string; settings?: AppSettings }>;
  refreshSettings: () => Promise<void>;
  resetSettings: () => void;
  branding: OrganizationBranding;
  tenants: OrganizationBranding[];
  activeTenantId: string;
  brandingLoading: boolean;
  refreshBranding: (actor?: Partial<User> | null) => Promise<void>;
  saveBranding: (
    updates: Partial<OrganizationBranding>,
    actor: Partial<User> | null
  ) => Promise<{ ok: boolean; message?: string; error?: string; branding?: OrganizationBranding }>;
  resetBrandingToRaseen: (
    actor: Partial<User> | null,
    tenantId?: string
  ) => Promise<{ ok: boolean; message?: string; error?: string; branding?: OrganizationBranding }>;
  createTenantBranding: (
    payload: Partial<OrganizationBranding> & { activateImmediately?: boolean },
    actor: Partial<User> | null
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  switchTenantBranding: (
    tenantId: string,
    actor: Partial<User> | null
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  deleteTenantBranding: (
    tenantId: string,
    actor: Partial<User> | null
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  fetchBrandingAuditLogs: (actor: Partial<User> | null) => Promise<BrandingAuditLogRecord[]>;
  unifiedRealtimeSync: (options?: {
    resources?: SyncResource[];
    actor?: Partial<User> | null;
    forceBroadcast?: boolean;
  }) => Promise<UnifiedRealtimeSyncResult>;
  realtimeSyncStatus: UnifiedRealtimeSyncStatus;
}

const SettingsContext = createContext<SettingsContextType | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.error("Failed to load settings:", e);
    }
    return DEFAULT_SETTINGS;
  });

  const [branding, setBranding] = useState<OrganizationBranding>(() => {
    try {
      const cached = localStorage.getItem(BRANDING_CACHE_KEY);
      if (cached) {
        return { ...DEFAULT_RASEEN_BRANDING, ...JSON.parse(cached) };
      }
    } catch {
      // ignore cache errors
    }
    return DEFAULT_RASEEN_BRANDING;
  });

  const [tenants, setTenants] = useState<OrganizationBranding[]>([DEFAULT_RASEEN_BRANDING]);
  const [activeTenantId, setActiveTenantId] = useState<string>("raseen-default");
  const [brandingLoading, setBrandingLoading] = useState<boolean>(true);
  const unifiedSyncRef = useRef<UnifiedRealtimeSyncController | null>(null);
  const [realtimeSyncStatus, setRealtimeSyncStatus] = useState<UnifiedRealtimeSyncStatus>(() => {
    const initial = syncBus.getStatus();
    return {
      transport: initial.transport,
      wsConnected: initial.wsConnected,
      version: initial.lastKnownVersion,
      isSyncing: false,
      lastSyncedAt: null,
    };
  });

  const commitBrandingState = useCallback(
    (nextBranding: OrganizationBranding, nextTenants?: OrganizationBranding[], nextActiveId?: string) => {
      const merged = { ...DEFAULT_RASEEN_BRANDING, ...nextBranding };
      setBranding(merged);
      applyBrandThemeVariables(merged.primaryColor, merged.secondaryColor);
      try {
        localStorage.setItem(BRANDING_CACHE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
      if (Array.isArray(nextTenants) && nextTenants.length > 0) {
        setTenants(nextTenants);
      }
      if (nextActiveId) {
        setActiveTenantId(nextActiveId);
      } else if (merged.tenantId) {
        setActiveTenantId(merged.tenantId);
      }
    },
    []
  );

  const refreshSettings = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      const res = await fetch("/api/system-settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.settings && typeof data.settings === "object") {
        setSettings((prev) => ({
          ...prev,
          ...data.settings,
          // Keep user's local UI theme preference while syncing all central operational settings
          theme: prev.theme || data.settings.theme || "dark",
        }));
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  const refreshBranding = useCallback(
    async (actor?: Partial<User> | null) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setBrandingLoading(false);
        return;
      }
      try {
        const scopedTenant = getScopedTenantParam();
        const url = scopedTenant
          ? `/api/branding?tenant=${encodeURIComponent(scopedTenant)}`
          : "/api/branding";
        const res = await fetch(url, {
          cache: "no-store",
          headers: buildAuthHeaders(actor),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.branding) {
            commitBrandingState(data.branding, data.tenants, data.activeTenantId);
          }
        }
      } catch (e: any) {
        if (e?.name !== "AbortError") {
          const msg = String(e?.message || "");
          if (!(e instanceof TypeError) && !/failed to fetch|networkerror|load failed/i.test(msg)) {
            console.warn("Branding refresh warning:", e);
          }
        }
      } finally {
        setBrandingLoading(false);
      }
    },
    [commitBrandingState]
  );

  useEffect(() => {
    applyBrandThemeVariables(branding.primaryColor, branding.secondaryColor);
    if (typeof document !== "undefined") {
      document.title = `${branding.systemName || "منظومة رَصِين للأمن والسلامة"} | ${branding.organizationName || "منظومة رَصِين"}`;
    }
  }, [branding]);

  useEffect(() => {
    refreshBranding();
    refreshSettings();
  }, [refreshBranding, refreshSettings]);

  // الدالة الموحدة للمزامنة الفورية (WebSockets + Polling التكيفي)
  useEffect(() => {
    const controller = createUnifiedRealtimeSync({
      resources: ["settings", "branding"],
      fallbackPollIntervalMs: 15000,
      heartbeatPollIntervalMs: 60000,
      onSync: async () => {
        await Promise.all([refreshSettings(), refreshBranding()]);
        const current = syncBus.getStatus();
        setRealtimeSyncStatus((prev) => ({
          ...prev,
          transport: current.transport,
          wsConnected: current.wsConnected,
          version: current.lastKnownVersion,
          lastSyncedAt: new Date().toISOString(),
        }));
      },
      onStatusChange: (status) => {
        setRealtimeSyncStatus((prev) => ({
          ...prev,
          transport: status.transport,
          wsConnected: status.wsConnected,
          version: status.lastKnownVersion,
        }));
      },
    });
    unifiedSyncRef.current = controller;
    return () => {
      controller.stop();
      if (unifiedSyncRef.current === controller) {
        unifiedSyncRef.current = null;
      }
    };
  }, [refreshBranding, refreshSettings]);

  const unifiedRealtimeSync = useCallback(
    async (options?: {
      resources?: SyncResource[];
      actor?: Partial<User> | null;
      forceBroadcast?: boolean;
    }): Promise<UnifiedRealtimeSyncResult> => {
      const targetResources: SyncResource[] =
        options?.resources && options.resources.length > 0 ? options.resources : ["*"];
      const forceBroadcast = options?.forceBroadcast !== false;
      setRealtimeSyncStatus((prev) => ({ ...prev, isSyncing: true }));
      try {
        let version = syncBus.getStatus().lastKnownVersion;
        if (unifiedSyncRef.current && forceBroadcast) {
          const result = await unifiedSyncRef.current.syncNow(targetResources);
          version = result.version;
          if (options?.actor) {
            await refreshBranding(options.actor);
          }
        } else {
          version = await syncBus.reconcileWithServer(forceBroadcast, targetResources);
          await Promise.all([refreshSettings(), refreshBranding(options?.actor)]);
        }
        const status = syncBus.getStatus();
        const syncedAt = new Date().toISOString();
        const resolvedVersion = Math.max(version, status.lastKnownVersion);
        setRealtimeSyncStatus({
          transport: status.transport,
          wsConnected: status.wsConnected,
          version: resolvedVersion,
          isSyncing: false,
          lastSyncedAt: syncedAt,
        });
        return {
          ok: true,
          version: resolvedVersion,
          transport: status.transport,
          syncedAt,
        };
      } catch {
        const status = syncBus.getStatus();
        const syncedAt = new Date().toISOString();
        setRealtimeSyncStatus((prev) => ({
          ...prev,
          transport: status.transport,
          wsConnected: status.wsConnected,
          version: status.lastKnownVersion,
          isSyncing: false,
        }));
        return {
          ok: false,
          version: status.lastKnownVersion,
          transport: status.transport,
          syncedAt,
        };
      }
    },
    [refreshBranding, refreshSettings]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") {
      root.classList.add("dark");
    } else if (settings.theme === "light") {
      root.classList.remove("dark");
    } else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (prefersDark) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    }
  }, [settings.theme]);

  // Ensure RTL Arabic default
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("lang", "ar");
    root.setAttribute("dir", "rtl");
  }, []);

  const saveSystemSettings = async (
    updates: Partial<AppSettings>,
    actor?: Partial<User> | null
  ) => {
    setSettings((prev) => ({ ...prev, ...updates }));
    try {
      const res = await fetch("/api/system-settings", {
        method: "PUT",
        headers: buildAuthHeaders(actor),
        body: JSON.stringify({
          ...updates,
          userId: actor?.id,
          userRole: actor?.role,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await refreshSettings();
        return { ok: false, error: data.error || "تعذر حفظ إعدادات المنظومة في الخادم." };
      }
      if (data.settings) {
        setSettings((prev) => ({
          ...prev,
          ...data.settings,
          theme: prev.theme || data.settings.theme || "dark",
        }));
      }
      void syncBus.reconcileWithServer(false, ["settings"]);
      return { ok: true, message: data.message, settings: data.settings };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const saveBranding = async (
    updates: Partial<OrganizationBranding>,
    actor: Partial<User> | null
  ) => {
    try {
      const res = await fetch("/api/branding", {
        method: "PUT",
        headers: buildAuthHeaders(actor),
        body: JSON.stringify({
          ...updates,
          tenantId: updates.tenantId || branding.tenantId || activeTenantId,
          userId: actor?.id,
          userRole: actor?.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "تعذر حفظ إعدادات الهوية." };
      }
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
      void syncBus.reconcileWithServer(false, ["branding"]);
      return { ok: true, message: data.message, branding: data.branding };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const resetBrandingToRaseen = async (actor: Partial<User> | null, tenantId?: string) => {
    try {
      const res = await fetch("/api/branding/reset", {
        method: "POST",
        headers: buildAuthHeaders(actor),
        body: JSON.stringify({
          tenantId: tenantId || branding.tenantId || activeTenantId,
          userId: actor?.id,
          userRole: actor?.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "تعذر استعادة هوية رَصِين الافتراضية." };
      }
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
      void syncBus.reconcileWithServer(false, ["branding"]);
      return { ok: true, message: data.message, branding: data.branding };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const createTenantBranding = async (
    payload: Partial<OrganizationBranding> & { activateImmediately?: boolean },
    actor: Partial<User> | null
  ) => {
    try {
      const res = await fetch("/api/branding/tenants", {
        method: "POST",
        headers: buildAuthHeaders(actor),
        body: JSON.stringify({
          ...payload,
          userId: actor?.id,
          userRole: actor?.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "تعذر إنشاء ملف الجهة." };
      }
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
      void syncBus.reconcileWithServer(false, ["branding"]);
      return { ok: true, message: data.message };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const switchTenantBranding = async (tenantId: string, actor: Partial<User> | null) => {
    try {
      const res = await fetch("/api/branding/tenants/switch", {
        method: "POST",
        headers: buildAuthHeaders(actor),
        body: JSON.stringify({
          tenantId,
          userId: actor?.id,
          userRole: actor?.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "تعذر تبديل الجهة." };
      }
      try {
        sessionStorage.removeItem("raseen_scoped_tenant");
      } catch {}
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
      void syncBus.reconcileWithServer(false, ["branding"]);
      return { ok: true, message: data.message };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const deleteTenantBranding = async (tenantId: string, actor: Partial<User> | null) => {
    try {
      const res = await fetch(`/api/branding/tenants/${encodeURIComponent(tenantId)}`, {
        method: "DELETE",
        headers: buildAuthHeaders(actor),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "تعذر حذف ملف الجهة." };
      }
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
      void syncBus.reconcileWithServer(false, ["branding"]);
      return { ok: true, message: data.message };
    } catch (err: any) {
      return { ok: false, error: err?.message || "خطأ في الاتصال بالخادم." };
    }
  };

  const fetchBrandingAuditLogs = async (
    actor: Partial<User> | null
  ): Promise<BrandingAuditLogRecord[]> => {
    try {
      const res = await fetch("/api/branding/audit-logs", {
        headers: buildAuthHeaders(actor),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.logs) ? data.logs : [];
    } catch {
      return [];
    }
  };

  const updateSettings = (updates: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSettings,
        saveSystemSettings,
        refreshSettings,
        resetSettings,
        branding,
        tenants,
        activeTenantId,
        brandingLoading,
        refreshBranding,
        saveBranding,
        resetBrandingToRaseen,
        createTenantBranding,
        switchTenantBranding,
        deleteTenantBranding,
        fetchBrandingAuditLogs,
        unifiedRealtimeSync,
        realtimeSyncStatus,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
};
