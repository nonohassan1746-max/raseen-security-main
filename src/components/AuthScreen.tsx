import React, { useState, useEffect } from "react";
import {
  Lock,
  User,
  Fingerprint,
  ScanFace,
  LogIn,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Clock,
  RefreshCw,
  X,
  Crown,
  Building2,
  ArrowRight,
  KeyRound,
  Eye,
  EyeOff,
} from "lucide-react";
import { AuthModalMode, useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";
import { BiometricModality } from "../types";
import {
  BiometricDeviceCapabilities,
  getLocalBiometricBinding,
  inspectBiometricDeviceSupport,
} from "../utils/webauthnBiometrics";
import { EmployeeSplashLoginPreview } from "./employee/EmployeeSplashLoginPreview";

interface AuthScreenProps {
  isModal?: boolean;
  initialMode?: AuthModalMode;
  onClose?: () => void;
  bannerNotice?: string | null;
}

interface ServerBiometricAvailability {
  accountFound: boolean;
  userName?: string;
  supervisorApproved: boolean;
  status?: string;
  hasPasswordLoginCompleted: boolean;
  biometricEnabled: boolean;
  hasCredentials: boolean;
  modalities: BiometricModality[];
  reason?: string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  isModal = false,
  initialMode = "login",
  onClose,
  bannerNotice = null,
}) => {
  const {
    login,
    loginOwner,
    loginOwnerWithRecoveryCode,
    register,
    pendingRegistration,
    checkPendingRegistrationStatus,
    clearPendingRegistration,
    loginWithBiometric,
    initializeOwner,
    activate,
    requestPasswordReset,
    resetPassword,
    isLoading,
  } = useAuth();
  const {
    branding,
    sharedSettings,
    activeOrganization,
    isStandaloneOrgMode,
    unifiedOrganizations,
    selectUnifiedOrganization,
    scopedOrgSlug,
    ultimateRuntime,
  } = useSettings();
  const allowSelfRegistration =
    sharedSettings?.allowSelfRegistration !== false &&
    branding.allowSelfRegistration !== false &&
    activeOrganization?.identity?.allowSelfRegistration !== false;
  const biometricPolicyEnabled = sharedSettings?.biometricPolicyEnabled !== false;
  const isOrgSuspended =
    branding.organizationStatus === "suspended" || activeOrganization?.status === "suspended";
  const loginBgUrl =
    branding.loginBgImageUrl ||
    activeOrganization?.loginDesign?.loginBgImageUrl ||
    ultimateRuntime?.loginDesign?.loginBgImageUrl ||
    null;
  const loginOverlayOpacity = Math.min(
    90,
    Math.max(
      15,
      Number(
        branding.loginOverlayOpacity ??
          activeOrganization?.loginDesign?.loginOverlayOpacity ??
          ultimateRuntime?.loginDesign?.loginOverlayOpacity ??
          62
      )
    )
  );
  const loginWelcomeTitle =
    branding.loginWelcomeTitle ||
    activeOrganization?.loginDesign?.loginWelcomeTitle ||
    ultimateRuntime?.loginDesign?.loginWelcomeTitle ||
    "";
  const loginWelcomeSubtitle =
    branding.loginWelcomeSubtitle ||
    activeOrganization?.loginDesign?.loginWelcomeSubtitle ||
    ultimateRuntime?.loginDesign?.loginWelcomeSubtitle ||
    "";

  const localBinding = getLocalBiometricBinding();

  const [mode, setMode] = useState<AuthModalMode>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("portal") === "owner" || window.location.hash === "#owner") {
        return "owner_login";
      }
    } catch {
      // ignore URL parse error
    }
    return initialMode === "register" && !allowSelfRegistration ? "login" : initialMode;
  });
  const [employeePortalView, setEmployeePortalView] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("portal") === "employee";
    } catch {
      return false;
    }
  });
  const [phoneOrUsername, setPhoneOrUsername] = useState(
    () => localStorage.getItem("saved_phone") || localBinding?.identity || ""
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ownerIdentityInput, setOwnerIdentityInput] = useState("");
  const [ownerPasswordInput, setOwnerPasswordInput] = useState("");
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [ownerLoginMethod, setOwnerLoginMethod] = useState<"password" | "recovery_code">("password");
  const [ownerRecoveryCodeInput, setOwnerRecoveryCodeInput] = useState("");
  const [rememberMe] = useState(() => localStorage.getItem("remember_me") === "true");
  const [biometricScanningModality, setBiometricScanningModality] =
    useState<BiometricModality | null>(null);
  const [deviceCapabilities, setDeviceCapabilities] =
    useState<BiometricDeviceCapabilities | null>(null);
  const [biometricAvailability, setBiometricAvailability] =
    useState<ServerBiometricAvailability | null>(null);

  // Self-registration inputs
  const [regUsername, setRegUsername] = useState("");
  const [regFullName, setRegFullName] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regCompletedInfo, setRegCompletedInfo] = useState<{
    username: string;
    name: string;
    message: string;
  } | null>(null);
  const [checkingRegStatus, setCheckingRegStatus] = useState(false);

  // One-time Owner Bootstrap Status (hidden forever once an owner exists on server)
  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);
  const [ownerRequiresSetupKey, setOwnerRequiresSetupKey] = useState(false);
  const [ownerNameInput, setOwnerNameInput] = useState("مالك المنظومة");
  const [ownerPhoneInput, setOwnerPhoneInput] = useState("");
  const [ownerEmailInput, setOwnerEmailInput] = useState("");
  const [ownerEmpIdInput, setOwnerEmpIdInput] = useState("OWN-001");
  const [ownerSetupKeyInput, setOwnerSetupKeyInput] = useState("");

  // Reset & Activation state
  const [activationCode] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode === "register" && !allowSelfRegistration ? "login" : initialMode);
    setError(null);
    setSuccessMessage(null);
    setRegCompletedInfo(null);
  }, [initialMode]);

  useEffect(() => {
    if (!allowSelfRegistration && mode === "register") {
      setMode("login");
    }
  }, [allowSelfRegistration, mode]);

  useEffect(() => {
    fetch("/api/auth/owner-setup-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.hasOwner === false) {
          setOwnerSetupAvailable(true);
          setOwnerRequiresSetupKey(Boolean(d.requiresSetupKey));
        } else {
          setOwnerSetupAvailable(false);
        }
      })
      .catch(() => {});

    inspectBiometricDeviceSupport()
      .then((caps) => setDeviceCapabilities(caps))
      .catch(() => {});
  }, []);

  // Live check of server biometric eligibility for current identity input
  useEffect(() => {
    const clean = phoneOrUsername.trim();
    if (!clean || mode !== "login") {
      setBiometricAvailability(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      fetch("/api/auth/biometric/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity: clean }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setBiometricAvailability(data);
          }
        })
        .catch(() => {});
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneOrUsername, mode]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const result = await login(phoneOrUsername, password);
    if (!result.success) {
      if (result.pendingSupervisorApproval) {
        setError(
          result.error ||
            "حسابك بانتظار موافقة وتفعيل المدير. لا يمكنك استخدام أي خدمات داخل التطبيق قبل اعتماد حسابك."
        );
      } else if (result.needsActivation) {
        setError(result.error || "الحساب يحتاج إلى تفعيل.");
        setMode("activate");
      } else {
        setError(
          result.error ||
            "فشل تسجيل الدخول. يرجى التحقق من اسم المستخدم أو الجوال وكلمة المرور."
        );
      }
    } else {
      if (rememberMe) {
        localStorage.setItem("remember_me", "true");
        localStorage.setItem("saved_phone", phoneOrUsername);
      } else {
        localStorage.removeItem("remember_me");
        localStorage.removeItem("saved_phone");
      }
      onClose?.();
    }
  };

  const handleOwnerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanId = ownerIdentityInput.trim();
    if (ownerLoginMethod === "recovery_code") {
      const cleanCode = ownerRecoveryCodeInput.trim();
      if (!cleanId || !cleanCode) {
        setError("يرجى إدخال معرّف المالك ورمز الدخول المؤقت.");
        return;
      }
      const result = await loginOwnerWithRecoveryCode(cleanId, cleanCode);
      if (!result.success) {
        setError(
          result.error ||
            "تعذر الدخول بالرمز المؤقت. يرجى التحقق من معرّف المالك وصلاحية الرمز المؤقت."
        );
        return;
      }
      setOwnerRecoveryCodeInput("");
      onClose?.();
      return;
    }

    if (!cleanId || !ownerPasswordInput.trim()) {
      setError("يرجى إدخال معرّف المالك وكلمة المرور.");
      return;
    }

    const result = await loginOwner(cleanId, ownerPasswordInput);
    if (!result.success) {
      setError(
        result.error ||
          "تعذر الدخول إلى مركز المالك. يرجى التحقق من بيانات حساب المالك."
      );
      return;
    }
    setOwnerPasswordInput("");
    onClose?.();
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanUsername = regUsername.trim().toLowerCase();
    if (cleanUsername.length < 3 || cleanUsername.length > 32) {
      return setError("يجب أن يتراوح اسم المستخدم بين 3 و 32 حرفاً.");
    }
    if (!/^[\u0600-\u06FFa-z0-9._-]+$/.test(cleanUsername)) {
      return setError(
        "اسم المستخدم يقبل الحروف العربية أو الإنجليزية والأرقام والرموز (. _ -) فقط دون مسافات."
      );
    }
    if (regPassword.length < 6) {
      return setError("يجب ألا تقل كلمة المرور عن 6 خانات.");
    }
    if (regPassword !== regConfirmPassword) {
      return setError("كلمتا المرور غير متطابقتين.");
    }

    const result = await register({
      username: cleanUsername,
      password: regPassword,
      name: regFullName.trim() || undefined,
    });

    if (!result.success) {
      setError(result.error || "تعذر إنشاء الحساب الجديد.");
      return;
    }

    setRegCompletedInfo({
      username: cleanUsername,
      name: result.user?.name || regFullName.trim() || cleanUsername,
      message:
        result.message ||
        "تم إنشاء الحساب بنجاح وإرسال طلب التفعيل إلى المدير. لا يُسمح باستخدام أي خدمات حتى تتم الموافقة على حسابك.",
    });
    setPhoneOrUsername(cleanUsername);
    setRegPassword("");
    setRegConfirmPassword("");
  };

  const handleCheckRegStatus = async () => {
    setError(null);
    setCheckingRegStatus(true);
    const res = await checkPendingRegistrationStatus();
    setCheckingRegStatus(false);
    if (!res.found) {
      setError("لم يتم العثور على طلب تفعيل قائم.");
      return;
    }
    if (res.status === "active") {
      setSuccessMessage("تمت الموافقة على حسابك وتفعيله! يمكنك الآن تسجيل الدخول باسم المستخدم وكلمة المرور.");
      setRegCompletedInfo(null);
      if (pendingRegistration?.username) {
        setPhoneOrUsername(pendingRegistration.username);
      }
      setMode("login");
    } else if (res.status === "rejected") {
      setError("لم يتم اعتماد طلب الحساب من الإدارة.");
    } else {
      setSuccessMessage("لا يزال طلب تفعيل حسابك بانتظار موافقة المدير.");
    }
  };

  const handleBiometricLogin = async (modality: BiometricModality) => {
    setError(null);
    setSuccessMessage(
      modality === "face_id"
        ? "يرجى إتمام التحقق عبر بصمة الوجه (Face ID) على جهازك..."
        : "يرجى وضع إصبعك على مستشعر البصمة للتحقق الآمن..."
    );
    setBiometricScanningModality(modality);

    const effectiveIdentity =
      phoneOrUsername.trim() ||
      localStorage.getItem("saved_phone") ||
      localBinding?.identity ||
      "";

    const result = await loginWithBiometric(effectiveIdentity, modality);
    setBiometricScanningModality(null);

    if (!result.success) {
      setSuccessMessage(null);
      setError(result.error || "تعذر إتمام الدخول بالبصمة.");
    } else {
      setSuccessMessage(result.message || "تم تسجيل الدخول بالبصمة بنجاح.");
      onClose?.();
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) return setError("كلمتا المرور غير متطابقتين.");
    if (newPassword.length < 6) return setError("يجب ألا تقل كلمة المرور عن 6 خانات.");

    const result = await activate(phoneOrUsername, activationCode, newPassword);
    if (!result.success) setError(result.error || "فشل تفعيل الحساب.");
    else onClose?.();
  };

  const handleRequestResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = await requestPasswordReset(phoneOrUsername, employeeId);
    if (!result.success) {
      setError(result.error || "فشل إرسال الطلب.");
    } else {
      setSuccessMessage(result.message || "تم إرسال الطلب إلى الإدارة بنجاح.");
    }
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) return setError("كلمتا المرور غير متطابقتين.");
    const result = await resetPassword(phoneOrUsername, resetCode, newPassword);
    if (!result.success) {
      setError(result.error || "فشل إعادة تعيين كلمة المرور.");
    } else {
      setSuccessMessage("تم تغيير كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول.");
      setMode("login");
      setPassword("");
    }
  };

  const handleInitializeOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    if (newPassword.length < 8) {
      return setError("يجب ألا تقل كلمة مرور المالك عن 8 خانات.");
    }
    if (newPassword !== confirmPassword) {
      return setError("كلمتا المرور غير متطابقتين.");
    }
    const result = await initializeOwner({
      name: ownerNameInput,
      phone: ownerPhoneInput,
      email: ownerEmailInput || undefined,
      employeeId: ownerEmpIdInput || "OWN-001",
      password: newPassword,
      setupKey: ownerSetupKeyInput || undefined,
    });
    if (!result.success) {
      setError(result.error || "تعذر إنشاء حساب المالك.");
    } else {
      onClose?.();
    }
  };

  const isBiometricReadyOnServer = Boolean(
    biometricPolicyEnabled &&
      biometricAvailability?.accountFound &&
      biometricAvailability?.supervisorApproved &&
      biometricAvailability?.hasPasswordLoginCompleted &&
      biometricAvailability?.biometricEnabled &&
      biometricAvailability?.hasCredentials
  );

  const registeredModalities = biometricAvailability?.modalities || [];
  const showFaceIdOption =
    isBiometricReadyOnServer &&
    (registeredModalities.length === 0 ||
      registeredModalities.includes("face_id") ||
      registeredModalities.includes("platform_biometric") ||
      Boolean(deviceCapabilities?.supportsFaceIdOption));
  const showFingerprintOption =
    isBiometricReadyOnServer &&
    (registeredModalities.length === 0 ||
      registeredModalities.includes("fingerprint") ||
      registeredModalities.includes("platform_biometric") ||
      Boolean(deviceCapabilities?.supportsFingerprintOption));

  const authCardContent = (
    <div dir="rtl" className="w-full max-w-md mx-auto">
      {/* Header Brand Banner inside Modal / Page */}
      <div className="flex flex-col items-center text-center mb-4">
        <div className="w-14 h-14 mb-1.5 flex items-center justify-center">
          <BrandEmblem className="w-full h-full" sizeClass="w-14 h-14" />
        </div>
        <h2 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white tracking-tight">
          {loginWelcomeTitle || branding.systemName || "منظومة رَصِين للأمن والسلامة"}
        </h2>
        {branding.organizationName && (
          <span
            className="text-xs font-bold mt-0.5"
            style={{ color: branding.secondaryColor || "#0891b2" }}
          >
            {branding.organizationName}
          </span>
        )}
        {loginWelcomeSubtitle && (
          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 max-w-xs leading-relaxed">
            {loginWelcomeSubtitle}
          </p>
        )}
        {isStandaloneOrgMode && activeOrganization && (
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300/70 dark:border-emerald-500/40 text-[10.5px] font-black text-emerald-800 dark:text-emerald-200">
            <Building2 className="w-3.5 h-3.5" />
            <span>تطبيق مستقل — {activeOrganization.name}</span>
          </div>
        )}
      </div>

      {/* Unified Multi-Tenant Organization Selector (hidden in Standalone Mode) */}
      {!isStandaloneOrgMode && mode === "login" && unifiedOrganizations.length > 1 && (
        <div className="mb-3.5 p-2.5 rounded-2xl bg-[#f1f8fc] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>التطبيق الموحد — اختر جهتك</span>
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              أو سجّل دخولك للتعرف التلقائي
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unifiedOrganizations.map((orgItem) => {
              const isSelected =
                (scopedOrgSlug && scopedOrgSlug.toLowerCase() === orgItem.slug.toLowerCase()) ||
                (!scopedOrgSlug && activeOrganization?.id === orgItem.id) ||
                (!scopedOrgSlug && !activeOrganization && orgItem.isDefaultRaseen);
              return (
                <button
                  key={orgItem.id}
                  type="button"
                  onClick={() => void selectUnifiedOrganization(orgItem.slug)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#0a2540] text-white border-[#0891b2] shadow-xs"
                      : "bg-white dark:bg-[#09213a] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2]"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: orgItem.secondaryColor || orgItem.primaryColor }}
                  />
                  <span className="truncate max-w-[140px]">{orgItem.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isOrgSuspended && (
        <div className="mb-3 p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span className="leading-relaxed font-semibold">
            تم إيقاف هذه الجهة مؤقتاً من قبل المالك الرئيسي للمنظومة. لا يمكن تسجيل الدخول لحسابات الجهة حتى إعادة التفعيل.
          </span>
        </div>
      )}

      {/* Pre-Login Portal Entry Bar: Standalone Owner Center BEFORE Employee & Manager Login */}
      {(mode === "login" || mode === "register") && (
        <div className="mb-3.5 p-2 rounded-2xl bg-gradient-to-l from-[#0a2540] to-[#06182c] border border-amber-400/40 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2 min-w-0 text-right">
            <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-black text-white truncate">
                بوابة مركز المالك المستقلة
              </div>
              <div className="text-[10px] text-amber-200/90 truncate">
                دخول حصري لحساب المالك وإدارة الجهات والشركات
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setOwnerPasswordInput("");
              setMode("owner_login");
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black shrink-0 cursor-pointer transition-colors"
          >
            دخول المالك
          </button>
        </div>
      )}

      {/* Mode Switch Tabs for Login vs Register */}
      {(mode === "login" || mode === "register") && allowSelfRegistration && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#e4f3fa] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-2xl mb-4">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setMode("login");
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "login"
                ? "bg-[#0a2540] text-white shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-[#0b2540]"
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>تسجيل الدخول</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setRegCompletedInfo(null);
              setMode("register");
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === "register"
                ? "bg-[#0891b2] text-white shadow-sm"
                : "text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-[#0b2540]"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>إنشاء حساب جديد</span>
          </button>
        </div>
      )}

      {!allowSelfRegistration && mode === "login" && (
        <div className="mb-3 p-2.5 rounded-xl bg-slate-100 dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-600 dark:text-slate-300 text-center">
          إنشاء الحسابات الجديدة من الزوار معطل حالياً حسب الإعدادات المشتركة للمنظومة.
        </div>
      )}

      {/* Contextual Notice (e.g. when clicking locked feature) */}
      {bannerNotice && !error && !successMessage && (
        <div className="mb-3 p-3 bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/35 rounded-xl text-xs text-[#0a2540] dark:text-cyan-100 flex items-start gap-2">
          <Lock className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
          <span className="leading-relaxed font-medium">{bannerNotice}</span>
        </div>
      )}

      {/* Feedback Alerts */}
      {error && (
        <div className="mb-3 p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2 shadow-sm">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="mb-3 p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{successMessage}</span>
        </div>
      )}

      {/* MODE: SELF-REGISTRATION */}
      {mode === "register" && (
        <div>
          {regCompletedInfo ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 space-y-3 text-right">
              <div className="flex items-start gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-amber-950 dark:text-amber-100">
                    تم إرسال طلب تفعيل الحساب إلى المدير
                  </h4>
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    {regCompletedInfo.message}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#081d33] border border-amber-200 dark:border-amber-500/30 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">اسم المستخدم:</span>
                  <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300" dir="ltr">
                    @{regCompletedInfo.username}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">حالة الحساب:</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 font-bold text-[11px]">
                    بانتظار موافقة المدير
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">صلاحية الخدمات:</span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold text-[11px]">
                    مقفلة حتى الاعتماد
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCheckRegStatus}
                  disabled={checkingRegStatus}
                  className="flex-1 h-10 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingRegStatus ? "animate-spin" : ""}`} />
                  <span>{checkingRegStatus ? "جارٍ التحقق..." : "تحديث حالة الموافقة"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegCompletedInfo(null);
                    setMode("login");
                  }}
                  className="h-10 px-4 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold cursor-pointer"
                >
                  صفحة الدخول
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3">
              {/* Optional Display Name */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الاسم الكامل <span className="text-slate-400 font-normal">(اختياري)</span>
                </label>
                <input
                  type="text"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="مثال: أحمد محمد السالم"
                  className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 text-right font-medium"
                />
              </div>

              {/* Username */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم المستخدم <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="أدخل اسم المستخدم (حروف وأرقام دون مسافات)"
                    className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 text-right font-medium"
                  />
                  <div className="absolute left-3.5 top-3 text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  كلمة المرور <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="6 خانات فأكثر"
                    className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 text-right font-medium"
                  />
                  <div className="absolute left-3.5 top-3 text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                  تأكيد كلمة المرور <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="أعد كتابة كلمة المرور"
                    className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 text-right font-medium"
                  />
                  <div className="absolute left-3.5 top-3 text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-cyan-50/90 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-xl text-right">
                <p className="text-[11px] text-[#0a2540] dark:text-cyan-100 font-medium leading-relaxed">
                  بعد التسجيل يُرسل طلب تفعيل تلقائياً إلى حساب المدير، وتبقى كافة خدمات التطبيق مقفلة حتى تتم الموافقة على حسابك.
                </p>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 brand-primary-btn hover:opacity-95 active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md border border-cyan-400/30 transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isLoading ? "جارٍ إرسال الطلب..." : "إنشاء الحساب وإرسال طلب التفعيل"}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* MODE: REGULAR LOGIN */}
      {mode === "login" && (
        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
          {pendingRegistration && pendingRegistration.status === "pending_activation" && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/35 rounded-xl flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-amber-900 dark:text-amber-100 truncate">
                  طلب التفعيل معلق (@{pendingRegistration.username})
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-300">
                  بانتظار موافقة المدير قبل السماح بالدخول
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCheckRegStatus}
                  disabled={checkingRegStatus}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  {checkingRegStatus ? "..." : "تحديث"}
                </button>
                <button
                  type="button"
                  onClick={clearPendingRegistration}
                  title="إخفاء التنبيه"
                  className="p-1 text-amber-700 dark:text-amber-300 hover:text-amber-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Input 1: Username / Phone / Employee ID */}
          <div className="relative">
            <input
              type="text"
              required
              value={phoneOrUsername}
              onChange={(e) => setPhoneOrUsername(e.target.value)}
              placeholder="اسم المستخدم أو رقم الجوال أو الرقم الوظيفي"
              className="w-full h-12 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-11 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
            />
            <div className="absolute left-3.5 top-3.5 text-slate-400">
              <User className="w-4 h-4" />
            </div>
          </div>

          {/* Input 2: Password */}
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              dir="ltr"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة المرور"
              className="w-full h-12 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-11 pr-11 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
            />
            <div className="absolute right-3.5 top-3.5 text-slate-400 pointer-events-none">
              <Lock className="w-4 h-4" />
            </div>
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              className="absolute left-3 top-3 p-1 text-slate-400 hover:text-[#0891b2] dark:hover:text-cyan-300 cursor-pointer transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {/* Helper hint */}
          <div className="p-2.5 bg-cyan-50/90 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-xl text-right">
            <p className="text-[11px] text-[#0a2540] dark:text-cyan-100 font-medium leading-relaxed">
              أدخل <span className="font-bold">اسم المستخدم</span> أو <span className="font-bold">رقم الجوال</span> وكلمة المرور.
              {" "}للحسابات المعتمدة يمكن تفعيل الدخول ببصمة الوجه والإصبع من <span className="font-bold text-[#0891b2] dark:text-cyan-300">إعدادات الحساب</span> بعد أول دخول.
            </p>
          </div>

          {/* Primary Button: تسجيل الدخول */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 brand-primary-btn hover:opacity-95 active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md border border-cyan-400/30 transition-all cursor-pointer mt-2"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? "جارٍ الدخول..." : "تسجيل الدخول"}</span>
          </button>

          {/* Biometric Options */}
          {isBiometricReadyOnServer ? (
            <div className="space-y-2.5 pt-1">
              <div className="relative flex py-0.5 items-center justify-center">
                <div className="grow border-t border-[#cadce9] dark:border-[#184468]"></div>
                <span className="shrink mx-3 text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                  أو الدخول الآمن بالجهاز
                </span>
                <div className="grow border-t border-[#cadce9] dark:border-[#184468]"></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {showFaceIdOption && (
                  <button
                    type="button"
                    onClick={() => handleBiometricLogin("face_id")}
                    disabled={biometricScanningModality !== null || isLoading}
                    className="h-11 bg-white dark:bg-[#081d33] hover:bg-cyan-50 dark:hover:bg-[#0b2540] border border-[#0891b2] dark:border-cyan-500/50 text-[#0a2540] dark:text-cyan-200 active:scale-[0.99] rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <ScanFace
                      className={`w-4 h-4 text-[#0891b2] dark:text-cyan-400 ${
                        biometricScanningModality === "face_id" ? "animate-pulse" : ""
                      }`}
                    />
                    <span>
                      {biometricScanningModality === "face_id"
                        ? "جاري التحقق..."
                        : "بصمة الوجه (Face ID)"}
                    </span>
                  </button>
                )}

                {showFingerprintOption && (
                  <button
                    type="button"
                    onClick={() => handleBiometricLogin("fingerprint")}
                    disabled={biometricScanningModality !== null || isLoading}
                    className="h-11 bg-white dark:bg-[#081d33] hover:bg-cyan-50 dark:hover:bg-[#0b2540] border border-[#0891b2] dark:border-cyan-500/50 text-[#0a2540] dark:text-cyan-200 active:scale-[0.99] rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <Fingerprint
                      className={`w-4 h-4 text-[#0891b2] dark:text-cyan-400 ${
                        biometricScanningModality === "fingerprint" ? "animate-pulse" : ""
                      }`}
                    />
                    <span>
                      {biometricScanningModality === "fingerprint"
                        ? "جاري التحقق..."
                        : "بصمة الإصبع"}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                <span>
                  تتم المصادقة عبر شريحة الأمان في جهازك ({deviceCapabilities?.platformLabelAr || "iPhone / Android"}) فقط
                </span>
              </div>
            </div>
          ) : (
            biometricAvailability?.accountFound &&
            biometricAvailability.reason && (
              <div className="p-2.5 rounded-xl bg-slate-100/90 dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[10.5px] text-slate-600 dark:text-slate-300 flex items-start gap-2 text-right">
                <Smartphone className="w-4 h-4 text-[#0891b2] dark:text-cyan-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{biometricAvailability.reason}</span>
              </div>
            )
          )}

          {/* Forgot Password & Owner Setup link */}
          <div className="flex items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => setMode("request_reset")}
              className="text-xs text-[#0891b2] dark:text-cyan-300 hover:underline font-semibold cursor-pointer"
            >
              نسيت كلمة المرور؟
            </button>
            {ownerSetupAvailable && (
              <>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMessage(null);
                    setNewPassword("");
                    setConfirmPassword("");
                    setMode("owner_setup");
                  }}
                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:underline font-semibold cursor-pointer"
                >
                  تهيئة حساب المالك الأول
                </button>
              </>
            )}
          </div>
        </form>
      )}

      {/* MODE: PASSWORD RESET REQUEST */}
      {mode === "request_reset" && (
        <form onSubmit={handleRequestResetSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white text-center">طلب استعادة كلمة المرور</h4>
          <input
            type="text"
            required
            value={phoneOrUsername}
            onChange={(e) => setPhoneOrUsername(e.target.value)}
            placeholder="رقم الجوال المسجل"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <input
            type="text"
            required
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="الرقم الوظيفي (مثال: SEC-205)"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <button
            type="submit"
            className="w-full h-11 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            إرسال طلب الاستعادة للإدارة
          </button>
          <div className="flex justify-between text-[11px] pt-1">
            <button type="button" onClick={() => setMode("confirm_reset")} className="text-[#0891b2] dark:text-cyan-300 font-semibold cursor-pointer">
              لديك رمز معتمد؟
            </button>
            <button type="button" onClick={() => setMode("login")} className="text-slate-500 dark:text-slate-400 cursor-pointer">
              العودة لتسجيل الدخول
            </button>
          </div>
        </form>
      )}

      {/* MODE: CONFIRM RESET */}
      {mode === "confirm_reset" && (
        <form onSubmit={handleConfirmResetSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white text-center">إعادة تعيين كلمة المرور</h4>
          <input
            type="text"
            required
            value={phoneOrUsername}
            onChange={(e) => setPhoneOrUsername(e.target.value)}
            placeholder="رقم الجوال"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <input
            type="text"
            required
            value={resetCode}
            onChange={(e) => setResetCode(e.target.value)}
            placeholder="رمز التعيين (RST-XXXXX)"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 font-mono uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="كلمة المرور الجديدة"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="تأكيد كلمة المرور"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
          <button
            type="submit"
            className="w-full h-11 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            حفظ كلمة المرور الجديدة
          </button>
          <div className="text-center pt-1">
            <button type="button" onClick={() => setMode("login")} className="text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
              إلغاء والعودة
            </button>
          </div>
        </form>
      )}

      {/* MODE: ONE-TIME OWNER INITIALIZATION (ONLY WHEN NO OWNER EXISTS YET) */}
      {mode === "owner_setup" && ownerSetupAvailable && (
        <form onSubmit={handleInitializeOwnerSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
          <div className="text-center space-y-1">
            <h4 className="text-xs font-black text-[#0a2540] dark:text-white">تهيئة حساب المالك المستقل لأول مرة</h4>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              تختفي هذه الخطوة نهائياً فور إنشاء الحساب، ويصبح الدخول لاحقاً عبر شاشة الدخول المعتادة.
            </p>
          </div>
          <input
            type="text"
            required
            value={ownerNameInput}
            onChange={(e) => setOwnerNameInput(e.target.value)}
            placeholder="اسم المالك"
            className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              dir="ltr"
              required
              value={ownerPhoneInput}
              onChange={(e) => setOwnerPhoneInput(e.target.value)}
              placeholder="رقم جوال خاص"
              className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
            />
            <input
              type="text"
              dir="ltr"
              required
              value={ownerEmpIdInput}
              onChange={(e) => setOwnerEmpIdInput(e.target.value.toUpperCase())}
              placeholder="OWN-001"
              className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
            />
          </div>
          <input
            type="email"
            dir="ltr"
            value={ownerEmailInput}
            onChange={(e) => setOwnerEmailInput(e.target.value)}
            placeholder="البريد الإلكتروني للمالك (اختياري)"
            className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          {ownerRequiresSetupKey && (
            <input
              type="password"
              required
              value={ownerSetupKeyInput}
              onChange={(e) => setOwnerSetupKeyInput(e.target.value)}
              placeholder="مفتاح التهيئة السري (OWNER_SETUP_KEY)"
              className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
            />
          )}
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="كلمة مرور المالك (8 خانات فأكثر)"
            className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="تأكيد كلمة المرور"
            className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/40 rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            {isLoading ? "جاري إنشاء حساب المالك..." : "إنشاء وتأمين حساب المالك"}
          </button>
          <div className="text-center pt-1">
            <button type="button" onClick={() => setMode("login")} className="text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
              العودة لتسجيل الدخول
            </button>
          </div>
        </form>
      )}

      {mode === "activate" && (
        <form onSubmit={handleActivateSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white text-center">تفعيل الحساب وتعيين كلمة المرور</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            أدخل كلمة المرور الجديدة لتأكيد تفعيل الحساب.
          </p>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="كلمة المرور الجديدة"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="تأكيد كلمة المرور"
            className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
          />
          <button
            type="submit"
            className="w-full h-11 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            تفعيل وتسجيل الدخول
          </button>
          <div className="text-center pt-1">
            <button type="button" onClick={() => setMode("login")} className="text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
              العودة لتسجيل الدخول
            </button>
          </div>
        </form>
      )}

      {mode === "login" && (
        <div className="mt-4 pt-3 border-t border-[#d8e7f2] dark:border-[#184468]/60 text-center">
          <button
            type="button"
            onClick={() => setEmployeePortalView(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-[#08453a]/10 hover:bg-[#08453a]/15 border border-[#08453a]/25 text-[#08453a] dark:text-emerald-300 text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            <span>بوابة دخول تطبيق الموظفين (شاشة الجوال)</span>
          </button>
        </div>
      )}
    </div>
  );

  if (employeePortalView) {
    if (isModal) {
      return (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="بوابة دخول تطبيق الموظفين"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={onClose}
        >
          <div
            className="w-full max-w-[400px] rounded-[34px] overflow-hidden shadow-2xl border-[5px] border-[#0a2a23] bg-white my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <EmployeeSplashLoginPreview
              mode="live"
              initialScreen="splash"
              backLabel="بوابة الإدارة"
              onClose={() => setEmployeePortalView(false)}
              onForgotPassword={() => {
                setEmployeePortalView(false);
                setMode("request_reset");
              }}
            />
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen w-full bg-[#e6f0ed] flex items-center justify-center sm:p-4">
        <div className="w-full sm:max-w-[410px] min-h-screen sm:min-h-[720px] sm:rounded-[34px] overflow-hidden sm:shadow-2xl sm:border-[5px] sm:border-[#0a2a23] bg-white">
          <EmployeeSplashLoginPreview
            mode="live"
            initialScreen="splash"
            backLabel="دخول الإدارة"
            onClose={() => setEmployeePortalView(false)}
            onForgotPassword={() => {
              setEmployeePortalView(false);
              setMode("request_reset");
            }}
          />
        </div>
      </div>
    );
  }

  // Dedicated Standalone Owner Center Login Portal (Strictly Owner Account Only)
  if (mode === "owner_login") {
    const ownerPortalCard = (
      <div
        dir="rtl"
        className="relative w-full max-w-md mx-auto bg-gradient-to-b from-[#061a30] via-[#071f38] to-[#04101f] border border-amber-400/40 rounded-3xl shadow-2xl p-5 sm:p-6 text-white overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-l from-amber-400 via-cyan-400 to-amber-400"
        />
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة مركز المالك"
            className="absolute top-4 left-4 w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/30 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Executive Owner Identity Header */}
        <div className="flex flex-col items-center text-center mb-5 pt-1">
          <div className="relative w-16 h-16 mb-2.5 flex items-center justify-center rounded-2xl bg-[#0a2540] border-2 border-amber-400/55 shadow-lg p-2">
            <BrandEmblem className="w-full h-full" sizeClass="w-12 h-12" />
            <span className="absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shadow">
              <Crown className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[10.5px] font-black mb-2">
            <Lock className="w-3 h-3 text-amber-300" />
            <span>بوابة دخول المالك المستقلة — محمية ومشفّرة</span>
          </div>

          <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
            مركز المالك الرئيسي — منظومة رَصِين
          </h2>
          <p className="text-[11px] text-cyan-100/85 mt-1 max-w-xs leading-relaxed">
            واجهة دخول معزولة لحساب المالك فقط للتحكم الكامل بالجهات والشركات والأقسام والصلاحيات والتحديثات.
          </p>
        </div>

        {/* Owner Capabilities Strip */}
        <div className="grid grid-cols-2 gap-2 mb-4 text-[10.5px]">
          <div className="p-2.5 rounded-xl bg-white/5 border border-cyan-400/20 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-bold text-slate-100">إدارة الجهات والشركات</span>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5 border border-cyan-400/20 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="font-bold text-slate-100">صلاحيات وتحديثات فورية</span>
          </div>
        </div>

        {error && (
          <div className="mb-3.5 p-3 bg-rose-500/15 border border-rose-400/40 rounded-xl text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed font-semibold">{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-3.5 p-3 bg-emerald-500/15 border border-emerald-400/40 rounded-xl text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed font-semibold">{successMessage}</span>
          </div>
        )}

        {/* Owner Login Method Switcher: Official Password vs One-Time Temporary Password */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041222] border border-cyan-400/25 mb-4">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setOwnerLoginMethod("password");
            }}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              ownerLoginMethod === "password"
                ? "bg-amber-400 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>كلمة المرور الرسمية</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setOwnerLoginMethod("recovery_code");
            }}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              ownerLoginMethod === "recovery_code"
                ? "bg-cyan-400 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>كلمة المرور المؤقتة</span>
          </button>
        </div>

        <form onSubmit={handleOwnerLoginSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-amber-200/95 mb-1.5">
              معرّف المالك (رقم الجوال أو المعرف الوظيفي أو اسم المستخدم)
            </label>
            <div className="relative">
              <input
                type="text"
                required
                autoComplete="username"
                value={ownerIdentityInput}
                onChange={(e) => setOwnerIdentityInput(e.target.value)}
                placeholder="مثال: OWN-001 أو 05XXXXXXXX"
                className="w-full h-12 bg-[#041222] border border-cyan-500/35 rounded-xl px-4 pl-11 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 text-right font-medium"
              />
              <div className="absolute left-3.5 top-3.5 text-amber-300/80">
                <User className="w-4 h-4" />
              </div>
            </div>
          </div>

          {ownerLoginMethod === "password" ? (
            <div>
              <label className="block text-[11px] font-bold text-amber-200/95 mb-1.5">
                كلمة مرور المالك الرسمية
              </label>
              <div className="relative">
                <input
                  type={showOwnerPassword ? "text" : "password"}
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={ownerPasswordInput}
                  onChange={(e) => setOwnerPasswordInput(e.target.value)}
                  placeholder="أدخل كلمة مرور حساب المالك"
                  className="w-full h-12 bg-[#041222] border border-cyan-500/35 rounded-xl px-4 pl-11 pr-11 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 text-right font-medium"
                />
                <div className="absolute right-3.5 top-3.5 text-amber-300/80 pointer-events-none">
                  <Lock className="w-4 h-4" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowOwnerPassword((prev) => !prev)}
                  aria-label={showOwnerPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  className="absolute left-3 top-3 p-1 text-amber-300/80 hover:text-amber-200 cursor-pointer transition-colors"
                >
                  {showOwnerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-cyan-200 mb-1.5">
                كلمة المرور المؤقتة (صالح لمرة واحدة فقط)
              </label>
              <div className="relative">
                <input
                  type="text"
                  dir="ltr"
                  required
                  autoComplete="one-time-code"
                  value={ownerRecoveryCodeInput}
                  onChange={(e) => setOwnerRecoveryCodeInput(e.target.value.toUpperCase())}
                  placeholder="أدخل كلمة المرور المؤقتة"
                  className="w-full h-12 bg-[#041222] border border-cyan-400/50 rounded-xl px-4 pl-11 text-sm font-mono tracking-widest uppercase text-cyan-200 placeholder-slate-500 focus:outline-none focus:border-cyan-300 text-center font-bold"
                />
                <div className="absolute left-3.5 top-3.5 text-cyan-300">
                  <KeyRound className="w-4 h-4" />
                </div>
              </div>
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/25 text-[10.5px] text-amber-100/90 leading-relaxed flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              {ownerLoginMethod === "recovery_code" ? (
                <>
                  كلمة المرور المؤقتة مخصصة <strong>لحساب المالك الرئيسي فقط</strong>، صالحة لمرة واحدة فقط. فور نجاح الدخول سيُطلب تعيين كلمة مرور رسمية جديدة وإلغاء الكلمة المؤقتة نهائياً مع توثيق العملية في سجل الأمان.
                </>
              ) : (
                <>
                  الدخول عبر هذه الواجهة متاح <strong>لحساب المالك فقط</strong>. يتم رفض أي محاولة دخول بحسابات الموظفين أو المدراء وتسجيلها في سجل الأمان.
                </>
              )}
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className={`w-full h-12 rounded-xl active:scale-[0.99] text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-60 ${
              ownerLoginMethod === "recovery_code"
                ? "bg-gradient-to-l from-cyan-400 via-sky-300 to-cyan-400 hover:from-cyan-300 hover:to-sky-200"
                : "bg-gradient-to-l from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300"
            }`}
          >
            {ownerLoginMethod === "recovery_code" ? (
              <KeyRound className="w-4 h-4" />
            ) : (
              <Crown className="w-4 h-4" />
            )}
            <span>
              {isLoading
                ? "جارٍ التحقق الأمني..."
                : ownerLoginMethod === "recovery_code"
                ? "الدخول بكلمة المرور المؤقتة وتغييرها"
                : "الدخول إلى مركز المالك"}
            </span>
          </button>

          {ownerSetupAvailable && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccessMessage(null);
                setNewPassword("");
                setConfirmPassword("");
                setMode("owner_setup");
              }}
              className="w-full h-10 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>تهيئة حساب المالك لأول مرة</span>
            </button>
          )}
        </form>

        <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSuccessMessage(null);
              setMode("login");
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-cyan-400/25 text-cyan-100 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>الانتقال إلى بوابة دخول الموظفين والمدراء</span>
          </button>
        </div>
      </div>
    );

    if (isModal) {
      return (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="واجهة تسجيل دخول المالك المستقلة"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={onClose}
        >
          {ownerPortalCard}
        </div>
      );
    }

    return (
      <div className="relative w-full min-h-screen bg-gradient-to-b from-[#020b17] via-[#041428] to-[#08223d] flex items-center justify-center p-4 overflow-y-auto font-sans select-none">
        {ownerPortalCard}
      </div>
    );
  }

  if (isModal) {
    return (
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="بوابة الدخول والتسجيل"
        className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        onClick={onClose}
      >
        {loginBgUrl && (
          <>
            <img
              src={loginBgUrl}
              alt=""
              aria-hidden="true"
              className="fixed inset-0 w-full h-full object-cover pointer-events-none"
            />
            <div
              className="fixed inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(180deg, rgba(4,16,31,${(loginOverlayOpacity / 100).toFixed(2)}), rgba(6,24,44,${Math.min(0.95, (loginOverlayOpacity + 12) / 100).toFixed(2)}))`,
              }}
            />
          </>
        )}
        <div
          className="relative z-10 w-full max-w-md bg-[#f4f9fd] dark:bg-[#071a2e] border border-[#cadce9] dark:border-cyan-500/35 rounded-3xl shadow-2xl p-5 sm:p-6 my-auto max-h-[92vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="absolute top-4 left-4 w-8 h-8 rounded-full bg-white dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300 hover:text-rose-600 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {authCardContent}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-screen bg-gradient-to-b from-[#d8edf8] via-[#eef5fa] to-[#ffffff] dark:from-[#04101f] dark:via-[#061a30] dark:to-[#0a2540] text-slate-900 dark:text-slate-100 flex flex-col justify-between items-center overflow-y-auto font-sans select-none px-4 py-6 transition-colors">
      {loginBgUrl && (
        <>
          <img
            src={loginBgUrl}
            alt=""
            aria-hidden="true"
            className="fixed inset-0 w-full h-full object-cover pointer-events-none"
          />
          <div
            className="fixed inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(180deg, rgba(4,16,31,${(loginOverlayOpacity / 100).toFixed(2)}), rgba(6,24,44,${Math.min(0.95, (loginOverlayOpacity + 10) / 100).toFixed(2)}))`,
            }}
          />
        </>
      )}
      <div className="w-full max-w-md my-auto z-10 py-4 bg-white/90 dark:bg-[#071a2e]/92 backdrop-blur-sm border border-[#cadce9] dark:border-cyan-500/30 rounded-3xl p-5 sm:p-6 shadow-xl">
        {authCardContent}
      </div>
    </div>
  );
};
