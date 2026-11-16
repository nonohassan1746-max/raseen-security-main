import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AppSettings, BrandingAuditLogRecord, OrganizationBranding, AuthUser as User } from "../types";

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
  systemInstruction: "أنت المساعد الذكي الخاص بمنظومة رَصِين للأمن والسلامة، تحت إدارة وإشراف مدير المنظومة.",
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
      sessionStorage.setItem("raseen_scoped_tenant", fromUrl.trim());
      return fromUrl.trim();
    }
    return sessionStorage.getItem("raseen_scoped_tenant") || "";
  } catch {
    return "";
  }
}

interface SettingsContextType {
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => void;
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
  }, [refreshBranding]);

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
      if (data.branding) {
        commitBrandingState(data.branding, data.tenants, data.activeTenantId);
      }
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
