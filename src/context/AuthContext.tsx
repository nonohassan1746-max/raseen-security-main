import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { AuthUser } from "../types";
import { ALL_MANAGER_PERMISSIONS } from "../utils/permissions";

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (phone: string, pass: string) => Promise<{ success: boolean; error?: string; needsActivation?: boolean }>;
  activate: (phone: string, code: string, newPass: string) => Promise<{ success: boolean; error?: string }>;
  requestPasswordReset: (phone: string, empId: string) => Promise<{ success: boolean; error?: string; message?: string }>;
  resetPassword: (phone: string, resetCode: string, newPass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  setupManagerProfile: (data: {
    name: string;
    phone: string;
    employeeId?: string;
    password: string;
    title?: string;
  }) => Promise<{ success: boolean; error?: string; message?: string }>;
  updateOwnProfile: (data: {
    name: string;
    employeeId: string;
    title: string;
    phone: string;
    avatarUrl?: string | null;
  }) => Promise<{ success: boolean; error?: string; message?: string; user?: AuthUser; unchanged?: boolean }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const AUTH_STORAGE_KEY = "security_auth_user_v1";

const DEFAULT_MANAGER: AuthUser = {
  id: "mgr-001",
  name: "حسن داحش محرزي",
  employeeId: "MGR-001",
  phone: "0550799230",
  role: "manager",
  title: "مدير منظومة الأمن والسلامة",
  shiftId: null,
  status: "active",
  isPrimaryManager: true,
  permissions: ALL_MANAGER_PERMISSIONS,
  createdAt: "2026-11-10T06:26:49.624Z",
  activatedAt: "2026-11-10T06:26:49.624Z",
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const explicitLogout = localStorage.getItem("explicit_logout");
      if (explicitLogout === "true") return null;
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_MANAGER;
    } catch {
      return DEFAULT_MANAGER;
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const userRef = useRef<AuthUser | null>(user);
  const refreshInFlightRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    userRef.current = user;
    if (user) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
      localStorage.removeItem("explicit_logout");
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, [user]);

  const login = async (phone: string, pass: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password: pass }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error, needsActivation: data.needsActivation };
      }
      setUser(data.user);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الاتصال بالخادم." };
    } finally {
      setIsLoading(false);
    }
  };

  const activate = async (phone: string, code: string, newPass: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, activationCode: code, newPassword: newPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error };
      }
      setUser(data.user);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل تفعيل الحساب." };
    } finally {
      setIsLoading(false);
    }
  };

  const requestPasswordReset = async (phone: string, empId: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, employeeId: empId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error };
      }
      return { success: true, message: data.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل إرسال طلب الاستعادة." };
    } finally {
      setIsLoading(false);
    }
  };

  const resetPassword = async (phone: string, resetCode: string, newPass: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, resetCode, newPassword: newPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل إعادة تعيين كلمة المرور." };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.setItem("explicit_logout", "true");
    setUser(null);
  };

  const setupManagerProfile = async (data: {
    name: string;
    phone: string;
    employeeId?: string;
    password: string;
    title?: string;
  }) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/manager/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) {
        return { success: false, error: resData.error };
      }
      setUser(resData.user);
      return { success: true, message: resData.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل حفظ بيانات المدير." };
    } finally {
      setIsLoading(false);
    }
  };

  const updateOwnProfile = useCallback(
    async (data: {
      name: string;
      employeeId: string;
      title: string;
      phone: string;
      avatarUrl?: string | null;
    }) => {
      const currentUser = userRef.current;
      if (!currentUser?.id) {
        return { success: false, error: "يرجى تسجيل الدخول أولاً." };
      }
      try {
        const res = await fetch("/api/auth/profile", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": String(currentUser.id),
            "x-user-role": String(currentUser.role || "employee"),
          },
          body: JSON.stringify(data),
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: resData.error || "تعذر حفظ تعديلات الملف الشخصي.",
          };
        }
        if (resData.user) {
          userRef.current = resData.user;
          setUser(resData.user);
          try {
            localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(resData.user));
            if (localStorage.getItem("remember_me") === "true" && resData.user.phone) {
              localStorage.setItem("saved_phone", resData.user.phone);
            }
          } catch {
            // ignore storage errors
          }
        }
        return {
          success: true,
          message: resData.message,
          user: resData.user,
          unchanged: Boolean(resData.unchanged),
        };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || "تعذر الاتصال بالخادم أثناء حفظ الملف الشخصي.",
        };
      }
    },
    []
  );

  const refreshProfile = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser?.id) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (refreshInFlightRef.current) return;

    refreshInFlightRef.current = true;
    lastRefreshAtRef.current = Date.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch("/api/auth/session-profile", {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          "x-user-id": String(currentUser.id),
          "x-user-role": String(currentUser.role || "employee"),
        },
      });
      if (res.status === 403 || res.status === 404) {
        localStorage.setItem("explicit_logout", "true");
        setUser(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      const me = data.user as AuthUser | undefined;
      if (me) {
        if (me.status === "suspended" || me.isArchived) {
          localStorage.setItem("explicit_logout", "true");
          setUser(null);
        } else {
          setUser((prev) => {
            if (prev && JSON.stringify(prev) === JSON.stringify(me)) {
              return prev;
            }
            return me;
          });
        }
      }
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      const message = String(e?.message || "");
      const isTransientNetworkError =
        e instanceof TypeError ||
        /failed to fetch|networkerror|load failed|network request failed/i.test(message);
      if (!isTransientNetworkError) {
        console.warn("Refresh profile warning:", e);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      refreshInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    refreshProfile();
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        refreshProfile();
      }
    }, 20000);
    const handleFocus = () => {
      if (Date.now() - lastRefreshAtRef.current >= 3000) {
        refreshProfile();
      }
    };
    const handleOnline = () => {
      refreshProfile();
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      refreshInFlightRef.current = false;
    };
  }, [user?.id, refreshProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        activate,
        requestPasswordReset,
        resetPassword,
        logout,
        setupManagerProfile,
        updateOwnProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
};
