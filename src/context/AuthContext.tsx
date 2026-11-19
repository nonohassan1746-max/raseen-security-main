import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { AuthUser, BiometricModality } from "../types";
import {
  OWNER_TOKEN_STORAGE_KEY,
  isApiRateLimited,
  invalidateApiGetCache,
  safeReadJson,
  extractApiErrorMessage,
} from "../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../utils/syncBus";
import { authenticateWithDeviceBiometric } from "../utils/webauthnBiometrics";

export type AuthModalMode =
  | "login"
  | "owner_login"
  | "register"
  | "activate"
  | "request_reset"
  | "confirm_reset"
  | "owner_setup";

export interface PendingRegistrationInfo {
  userId: string;
  username: string;
  name: string;
  status: "pending_activation" | "active" | "rejected";
  createdAt: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  pendingRegistration: PendingRegistrationInfo | null;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  login: (
    phone: string,
    pass: string
  ) => Promise<{
    success: boolean;
    error?: string;
    needsActivation?: boolean;
    pendingSupervisorApproval?: boolean;
  }>;
  loginOwner: (
    identity: string,
    pass: string
  ) => Promise<{
    success: boolean;
    error?: string;
    nonOwnerRejected?: boolean;
  }>;
  loginOwnerWithRecoveryCode: (
    identity: string,
    recoveryCode: string
  ) => Promise<{
    success: boolean;
    error?: string;
    nonOwnerRejected?: boolean;
    requiresOwnerPasswordReset?: boolean;
  }>;
  register: (data: {
    username: string;
    password: string;
    name?: string;
    phone?: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    message?: string;
    user?: AuthUser;
  }>;
  checkPendingRegistrationStatus: () => Promise<{
    found: boolean;
    status?: "pending_activation" | "active" | "rejected";
    message?: string;
  }>;
  clearPendingRegistration: () => void;
  loginWithBiometric: (
    identity: string,
    modality: BiometricModality
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  refreshCurrentUser: (updatedUser: AuthUser) => void;
  initializeOwner: (data: {
    name: string;
    phone: string;
    email?: string;
    employeeId?: string;
    password: string;
    setupKey?: string;
  }) => Promise<{ success: boolean; error?: string; message?: string }>;
  syncOwnerSession: (user: AuthUser, ownerToken?: string) => void;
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
const PENDING_REGISTRATION_STORAGE_KEY = "raseen_pending_registration_v1";

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function loadSavedPendingRegistration(): PendingRegistrationInfo | null {
  try {
    const raw = localStorage.getItem(PENDING_REGISTRATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed) || (!parsed.userId && !parsed.username)) return null;
    return parsed as PendingRegistrationInfo;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const explicitLogout = localStorage.getItem("explicit_logout");
      if (explicitLogout === "true") return null;
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (!isPlainObject(parsed) || typeof parsed.id !== "string" || typeof parsed.role !== "string") {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return null;
      }
      if (parsed.status !== "active" || parsed.isArchived) return null;
      if (parsed.role === "owner" && !localStorage.getItem(OWNER_TOKEN_STORAGE_KEY)) {
        return null;
      }
      if (parsed.permissions !== undefined && !Array.isArray(parsed.permissions)) {
        parsed.permissions = [];
      }
      return parsed as AuthUser;
    } catch {
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {}
      return null;
    }
  });
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistrationInfo | null>(
    loadSavedPendingRegistration
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("login");
  const [isLoading, setIsLoading] = useState(false);
  const userRef = useRef<AuthUser | null>(user);
  const refreshInFlightRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const openAuthModal = useCallback((mode: AuthModalMode = "login") => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const clearPendingRegistration = useCallback(() => {
    setPendingRegistration(null);
    try {
      localStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
    } catch {
      // ignore storage error
    }
  }, []);

  const commitAuthenticatedSession = useCallback(
    (nextUser: AuthUser, ownerToken?: string | null) => {
      try {
        if (nextUser.role === "owner" && ownerToken) {
          localStorage.setItem(OWNER_TOKEN_STORAGE_KEY, String(ownerToken));
        } else if (nextUser.role !== "owner") {
          localStorage.removeItem(OWNER_TOKEN_STORAGE_KEY);
        }
        if (nextUser.status === "active" && !nextUser.isArchived) {
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser));
          localStorage.removeItem("explicit_logout");
        }
      } catch {
        // ignore storage errors
      }
      userRef.current = nextUser;
      invalidateApiGetCache();
      setUser(nextUser);
    },
    []
  );

  useEffect(() => {
    userRef.current = user;
    if (user && user.status === "active" && !user.isArchived) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
      localStorage.removeItem("explicit_logout");
      if (user.role !== "owner") {
        localStorage.removeItem(OWNER_TOKEN_STORAGE_KEY);
      }
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(OWNER_TOKEN_STORAGE_KEY);
    }
  }, [user]);

  useEffect(() => {
    try {
      if (pendingRegistration) {
        localStorage.setItem(PENDING_REGISTRATION_STORAGE_KEY, JSON.stringify(pendingRegistration));
      } else {
        localStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
      }
    } catch {
      // ignore storage error
    }
  }, [pendingRegistration]);

  const login = async (phone: string, pass: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, username: phone, password: pass }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        return {
          success: false,
          error: extractApiErrorMessage(res, data, "بيانات الدخول غير صحيحة."),
          needsActivation: Boolean(data.needsActivation),
          pendingSupervisorApproval: Boolean(data.pendingSupervisorApproval),
        };
      }
      commitAuthenticatedSession(
        data.user,
        data.user?.role === "owner" ? data.ownerToken : null
      );
      clearPendingRegistration();
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الاتصال بالخادم." };
    } finally {
      setIsLoading(false);
    }
  };

  const loginOwner = async (identity: string, pass: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/owner-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity, phone: identity, username: identity, password: pass }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        return {
          success: false,
          error: extractApiErrorMessage(res, data, "بيانات دخول المالك غير صحيحة."),
          nonOwnerRejected: Boolean(data.nonOwnerRejected),
        };
      }
      if (data.user?.role !== "owner" || !data.ownerToken) {
        return {
          success: false,
          error: "هذه البوابة مخصصة لحساب المالك فقط.",
          nonOwnerRejected: true,
        };
      }
      commitAuthenticatedSession(data.user, String(data.ownerToken));
      clearPendingRegistration();
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الاتصال بالخادم." };
    } finally {
      setIsLoading(false);
    }
  };

  const loginOwnerWithRecoveryCode = async (identity: string, recoveryCode: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/owner-recovery-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity,
          phone: identity,
          username: identity,
          recoveryCode,
          code: recoveryCode,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        return {
          success: false,
          error: extractApiErrorMessage(res, data, "تعذر التحقق من رمز الدخول المؤقت للمالك."),
          nonOwnerRejected: Boolean(data.nonOwnerRejected),
        };
      }
      if (data.user?.role !== "owner" || !data.ownerToken) {
        return {
          success: false,
          error: "الدخول بالرمز المؤقت مخصص لحساب المالك الرئيسي فقط.",
          nonOwnerRejected: true,
        };
      }
      commitAuthenticatedSession(data.user, String(data.ownerToken));
      clearPendingRegistration();
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
      return {
        success: true,
        requiresOwnerPasswordReset: Boolean(
          data.requiresOwnerPasswordReset ?? data.user?.requiresOwnerPasswordReset
        ),
      };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الاتصال بالخادم." };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: {
    username: string;
    password: string;
    name?: string;
    phone?: string;
  }) => {
    setIsLoading(true);
    try {
      let organizationSlug = "";
      try {
        const params = new URLSearchParams(window.location.search);
        organizationSlug = (
          params.get("org") ||
          params.get("tenant") ||
          sessionStorage.getItem("raseen_scoped_org_slug") ||
          ""
        ).trim();
      } catch {
        organizationSlug = "";
      }
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          ...(organizationSlug ? { organizationSlug } : {}),
        }),
      });
      const resData = await safeReadJson<any>(res, {});
      if (!res.ok) {
        return {
          success: false,
          error: extractApiErrorMessage(res, resData, "تعذر إنشاء الحساب الجديد."),
        };
      }
      if (resData.user) {
        const nextPending: PendingRegistrationInfo = {
          userId: String(resData.user.id || ""),
          username: String(resData.user.username || data.username).trim().toLowerCase(),
          name: String(resData.user.name || data.name || data.username),
          status: "pending_activation",
          createdAt: String(resData.user.createdAt || new Date().toISOString()),
        };
        setPendingRegistration(nextPending);
      }
      syncBus.reconcileWithServer(true);
      return {
        success: true,
        message:
          resData.message ||
          "تم إنشاء الحساب وإرسال طلب التفعيل إلى حساب المدير. لا يمكنك استخدام أي خدمات داخل التطبيق حتى تتم الموافقة على حسابك.",
        user: resData.user as AuthUser | undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "فشل الاتصال بالخادم أثناء إنشاء الحساب.",
      };
    } finally {
      setIsLoading(false);
    }
  };

  const checkPendingRegistrationStatus = useCallback(async () => {
    const current = pendingRegistration;
    if (!current) {
      return { found: false };
    }
    try {
      const res = await fetch("/api/auth/registration-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: current.userId,
          username: current.username,
        }),
      });
      if (!res.ok) {
        return { found: false };
      }
      const data = await res.json();
      if (!data?.found) {
        clearPendingRegistration();
        return { found: false };
      }
      const nextStatus = (data.status || "pending_activation") as
        | "pending_activation"
        | "active"
        | "rejected";
      setPendingRegistration((prev) =>
        prev
          ? {
              ...prev,
              name: data.userName || prev.name,
              username: data.username || prev.username,
              status: nextStatus,
            }
          : null
      );
      return {
        found: true,
        status: nextStatus,
        message:
          nextStatus === "active"
            ? "تمت الموافقة على حسابك وتفعيله! يمكنك الآن تسجيل الدخول."
            : nextStatus === "rejected"
            ? "لم يتم اعتماد طلب الحساب من الإدارة."
            : "لا يزال طلب تفعيل حسابك بانتظار موافقة المدير.",
      };
    } catch {
      return { found: false };
    }
  }, [pendingRegistration, clearPendingRegistration]);

  const loginWithBiometric = async (identity: string, modality: BiometricModality) => {
    setIsLoading(true);
    try {
      const result = await authenticateWithDeviceBiometric({ identity, modality });
      if (!result.ok || !result.user) {
        return {
          success: false,
          error: result.error || "تعذر تسجيل الدخول عبر المصادقة البيومترية للجهاز.",
        };
      }
      commitAuthenticatedSession(
        result.user,
        result.user.role === "owner" ? result.ownerToken : null
      );
      clearPendingRegistration();
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
      return { success: true, message: result.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الدخول بالمصادقة البيومترية." };
    } finally {
      setIsLoading(false);
    }
  };

  const refreshCurrentUser = useCallback((updatedUser: AuthUser) => {
    userRef.current = updatedUser;
    setUser(updatedUser);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updatedUser));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const initializeOwner = async (data: {
    name: string;
    phone: string;
    email?: string;
    employeeId?: string;
    password: string;
    setupKey?: string;
  }) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/owner-initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: resData.error || "تعذر تهيئة حساب المالك." };
      }
      commitAuthenticatedSession(resData.user, resData.ownerToken || null);
      setAuthModalOpen(false);
      return { success: true, message: resData.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "فشل الاتصال بالخادم." };
    } finally {
      setIsLoading(false);
    }
  };

  const syncOwnerSession = useCallback(
    (updatedUser: AuthUser, ownerToken?: string) => {
      commitAuthenticatedSession(updatedUser, ownerToken || null);
    },
    [commitAuthenticatedSession]
  );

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
      clearPendingRegistration();
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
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
    localStorage.removeItem(OWNER_TOKEN_STORAGE_KEY);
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
      setAuthModalOpen(false);
      syncBus.reconcileWithServer(true);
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

  const refreshProfile = useCallback(async (force = false) => {
    const currentUser = userRef.current;
    if (!currentUser?.id || currentUser.status !== "active" || currentUser.isArchived) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (refreshInFlightRef.current) return;
    if (!force && (isApiRateLimited() || Date.now() - lastRefreshAtRef.current < 2500)) return;

    refreshInFlightRef.current = true;
    lastRefreshAtRef.current = Date.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const sessionHeaders: Record<string, string> = {
        "x-user-id": String(currentUser.id),
        "x-user-role": String(currentUser.role || "employee"),
      };
      if (currentUser.role === "owner") {
        const storedOwnerToken = localStorage.getItem(OWNER_TOKEN_STORAGE_KEY);
        if (storedOwnerToken) {
          sessionHeaders["x-owner-token"] = storedOwnerToken;
        }
      }
      const res = await fetch("/api/auth/session-profile", {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
        headers: sessionHeaders,
      });
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        localStorage.setItem("explicit_logout", "true");
        setUser(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      const me = data.user as AuthUser | undefined;
      if (me) {
        if (me.status !== "active" || me.isArchived) {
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
    syncBus.start();
  }, []);

  useSyncRefresh(
    ["auth", "employees", "managers"],
    () => {
      if (userRef.current?.id) {
        void refreshProfile(true);
      } else if (pendingRegistration) {
        checkPendingRegistrationStatus();
      }
    },
    Boolean(user?.id || pendingRegistration)
  );

  useEffect(() => {
    if (!user?.id && pendingRegistration && pendingRegistration.status === "pending_activation") {
      checkPendingRegistrationStatus();
      const timer = setInterval(() => {
        if (
          !isApiRateLimited() &&
          (typeof document === "undefined" || document.visibilityState === "visible")
        ) {
          checkPendingRegistrationStatus();
        }
      }, 15000);
      return () => clearInterval(timer);
    }
  }, [user?.id, pendingRegistration, checkPendingRegistrationStatus]);

  useEffect(() => {
    if (!user?.id || user.status !== "active" || user.isArchived) return;
    void refreshProfile(true);
    const timer = setInterval(() => {
      if (
        !isApiRateLimited() &&
        (typeof document === "undefined" || document.visibilityState === "visible")
      ) {
        void refreshProfile(false);
      }
    }, 45000);
    const handleFocus = () => {
      if (Date.now() - lastRefreshAtRef.current >= 5000) {
        void refreshProfile(false);
      }
    };
    const handleOnline = () => {
      void refreshProfile(true);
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
  }, [user?.id, user?.status, user?.isArchived, refreshProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        authModalOpen,
        authModalMode,
        pendingRegistration,
        openAuthModal,
        closeAuthModal,
        login,
        loginOwner,
        loginOwnerWithRecoveryCode,
        register,
        checkPendingRegistrationStatus,
        clearPendingRegistration,
        loginWithBiometric,
        refreshCurrentUser,
        initializeOwner,
        syncOwnerSession,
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
