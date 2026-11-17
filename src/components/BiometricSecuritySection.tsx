import React, { useEffect, useState } from "react";
import {
  ScanFace,
  Fingerprint,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Smartphone,
  Lock,
  Loader2,
  UserCheck,
  AtSign,
  Save,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { BiometricModality } from "../types";
import {
  BiometricDeviceCapabilities,
  enrollDeviceBiometric,
  getLocalBiometricBinding,
  inspectBiometricDeviceSupport,
  saveLocalBiometricBinding,
} from "../utils/webauthnBiometrics";

interface BiometricSecuritySectionProps {
  compact?: boolean;
}

export const BiometricSecuritySection: React.FC<BiometricSecuritySectionProps> = ({
  compact = false,
}) => {
  const { user, refreshCurrentUser, refreshProfile } = useAuth();
  const [capabilities, setCapabilities] = useState<BiometricDeviceCapabilities | null>(null);
  const [enrollingModality, setEnrollingModality] = useState<BiometricModality | null>(null);
  const [toggling, setToggling] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [usernameInput, setUsernameInput] = useState(user?.username || "");
  const [savingUsername, setSavingUsername] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    setUsernameInput(user?.username || "");
  }, [user?.username]);

  useEffect(() => {
    let active = true;
    inspectBiometricDeviceSupport().then((caps) => {
      if (active) setCapabilities(caps);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const isApproved = user.status === "active" && !user.isArchived;
  const hasPasswordLogin = Boolean(user.hasPasswordLoginCompleted);
  const canConfigureBiometrics = isApproved && hasPasswordLogin;
  const credentials = user.biometricCredentialsSummary || [];
  const biometricEnabled = Boolean(user.biometricEnabled) && credentials.length > 0;

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingUsername(true);
    try {
      const res = await fetch("/api/auth/username", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          username: usernameInput.trim().toLowerCase() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "تعذر حفظ اسم المستخدم." });
        return;
      }
      if (data.user) {
        refreshCurrentUser(data.user);
      }
      setFeedback({ type: "success", text: data.message || "تم حفظ اسم المستخدم بنجاح." });
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم لتحديث اسم المستخدم." });
    } finally {
      setSavingUsername(false);
    }
  };

  const handleEnroll = async (modality: BiometricModality) => {
    setFeedback(null);
    if (!canConfigureBiometrics) {
      setFeedback({
        type: "error",
        text: !isApproved
          ? "لا يمكن تفعيل البصمة قبل اعتماد الحساب وموافقة المشرف."
          : "يجب تسجيل الدخول أول مرة باسم المستخدم وكلمة المرور قبل تفعيل البصمة أو بصمة الوجه.",
      });
      return;
    }

    setEnrollingModality(modality);
    const result = await enrollDeviceBiometric(user, modality);
    setEnrollingModality(null);

    if (!result.ok || !result.user) {
      setFeedback({
        type: "error",
        text: result.error || "تعذر إتمام ربط بصمة الجهاز.",
      });
      return;
    }

    refreshCurrentUser(result.user);
    setFeedback({
      type: "success",
      text: result.message || "تم تفعيل الدخول البيومتري على هذا الجهاز بنجاح.",
    });
  };

  const handleToggleEnabled = async (nextState: boolean) => {
    setFeedback(null);
    setToggling(true);
    try {
      const res = await fetch("/api/auth/biometric/toggle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ enabled: nextState }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "تعذر تحديث حالة الدخول بالبصمة." });
        return;
      }
      if (data.user) {
        refreshCurrentUser(data.user);
      } else {
        await refreshProfile();
      }
      setFeedback({
        type: "success",
        text:
          data.message ||
          (nextState ? "تم تفعيل الدخول بالبصمة." : "تم إلغاء تفعيل الدخول بالبصمة مؤقتاً."),
      });
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم لتحديث الإعداد." });
    } finally {
      setToggling(false);
    }
  };

  const handleRemoveCredential = async (credentialId: string) => {
    setFeedback(null);
    setRemovingId(credentialId);
    try {
      const res = await fetch("/api/auth/biometric/toggle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ removeCredentialId: credentialId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "تعذر حذف جهاز البصمة." });
        return;
      }
      if (data.user) {
        refreshCurrentUser(data.user);
        const existingLocal = getLocalBiometricBinding();
        if (existingLocal && existingLocal.userId === user.id) {
          const filteredIds = existingLocal.credentialIds.filter((id) => id !== credentialId);
          saveLocalBiometricBinding(
            filteredIds.length > 0
              ? {
                  ...existingLocal,
                  credentialIds: filteredIds,
                  modalities: data.user.biometricModalities || [],
                  updatedAt: new Date().toISOString(),
                }
              : null
          );
        }
      }
      setFeedback({ type: "success", text: data.message || "تم حذف بصمة الجهاز بنجاح." });
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم أثناء حذف البصمة." });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      className={`${
        compact ? "p-3.5" : "p-4"
      } rounded-2xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] space-y-3.5 text-right`}
      dir="rtl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center shrink-0">
            <ScanFace className="w-4 h-4" />
          </div>
          <div>
            <h5 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white">
              اسم المستخدم والمصادقة البيومترية (Face ID / البصمة)
            </h5>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              يعتمد على نظام الأمان المدمج في iPhone وAndroid دون حفظ بيانات الوجه أو الإصبع.
            </p>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
            biometricEnabled
              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35"
              : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#184468]"
          }`}
        >
          {biometricEnabled ? "مفعّل" : "غير مفعّل"}
        </span>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-start gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-300" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* Username Management */}
      <form
        onSubmit={handleSaveUsername}
        className="p-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2"
      >
        <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
          <span className="flex items-center gap-1.5">
            <AtSign className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
            <span>اسم المستخدم لتسجيل الدخول</span>
          </span>
          <span className="text-[10px] font-normal text-slate-400">
            حروف إنجليزية وأرقام فقط (مثال: ahmed.sec)
          </span>
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            dir="ltr"
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            placeholder="مثال: raseen.user1"
            className="flex-1 h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
          />
          <button
            type="submit"
            disabled={savingUsername}
            className="h-9 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            {savingUsername ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>حفظ</span>
          </button>
        </div>
      </form>

      {/* Prerequisites Verification Checklist */}
      <div className="p-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-1.5 text-[11px]">
        <div className="font-bold text-[#0a2540] dark:text-cyan-200 mb-1">
          شروط تفعيل الدخول بالبصمة والوجه:
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#0891b2]" />
            <span>1. إنشاء الحساب واعتماده من المشرف</span>
          </span>
          <span
            className={`font-bold ${
              isApproved ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300"
            }`}
          >
            {isApproved ? "معتمد ✓" : "بانتظار الاعتماد"}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#0891b2]" />
            <span>2. أول دخول باسم المستخدم وكلمة المرور</span>
          </span>
          <span
            className={`font-bold ${
              hasPasswordLogin
                ? "text-emerald-600 dark:text-emerald-300"
                : "text-amber-600 dark:text-amber-300"
            }`}
          >
            {hasPasswordLogin ? "مكتمل ✓" : "لم يكتمل بعد"}
          </span>
        </div>

        {capabilities && (
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>3. توافق الجهاز ({capabilities.platformLabelAr})</span>
            </span>
            <span
              className={`font-bold ${
                capabilities.platformAuthenticatorAvailable
                  ? "text-emerald-600 dark:text-emerald-300"
                  : "text-amber-600 dark:text-amber-300"
              }`}
            >
              {capabilities.platformAuthenticatorAvailable ? "مدعوم ✓" : "فحص البيئة"}
            </span>
          </div>
        )}

        {capabilities && !capabilities.platformAuthenticatorAvailable && (
          <p className="text-[10.5px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 rounded-lg p-2 mt-1 leading-relaxed">
            {capabilities.capabilitySummaryAr}
          </p>
        )}
      </div>

      {/* Master Toggle if Credentials Already Bound */}
      {credentials.length > 0 && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
          <div>
            <div className="text-xs font-bold text-slate-800 dark:text-white">
              تفعيل الدخول السريع بالبصمة / Face ID
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
              يمكنك إيقاف أو تشغيل الدخول البيومتري في أي وقت
            </div>
          </div>
          <button
            type="button"
            disabled={toggling || (!biometricEnabled && !canConfigureBiometrics)}
            onClick={() => handleToggleEnabled(!biometricEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
              biometricEnabled ? "bg-[#0891b2]" : "bg-slate-300 dark:bg-[#184468]"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                biometricEnabled ? "-translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      )}

      {/* Enroll Buttons: Face ID & Fingerprint */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={enrollingModality !== null || !canConfigureBiometrics}
          onClick={() => handleEnroll("face_id")}
          className="py-2.5 px-3 rounded-xl bg-white dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103254] disabled:opacity-55 border border-[#0891b2]/50 dark:border-cyan-500/40 text-[#0a2540] dark:text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {enrollingModality === "face_id" ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#0891b2]" />
          ) : (
            <ScanFace className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
          )}
          <span>ربط بصمة الوجه (Face ID)</span>
        </button>

        <button
          type="button"
          disabled={enrollingModality !== null || !canConfigureBiometrics}
          onClick={() => handleEnroll("fingerprint")}
          className="py-2.5 px-3 rounded-xl bg-white dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103254] disabled:opacity-55 border border-[#0891b2]/50 dark:border-cyan-500/40 text-[#0a2540] dark:text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {enrollingModality === "fingerprint" ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#0891b2]" />
          ) : (
            <Fingerprint className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
          )}
          <span>ربط بصمة الإصبع (Fingerprint)</span>
        </button>
      </div>

      {/* Bound Devices List */}
      {credentials.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
            الأجهزة الموثقة المرتبطة بالحساب ({credentials.length}):
          </div>
          {credentials.map((cred) => (
            <div
              key={cred.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                {cred.modality === "face_id" ? (
                  <ScanFace className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                ) : (
                  <Fingerprint className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-white truncate">
                    {cred.deviceLabel}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {cred.modality === "face_id" ? "Face ID" : "بصمة الإصبع"} •{" "}
                    {cred.lastUsedAt
                      ? `آخر دخول: ${new Date(cred.lastUsedAt).toLocaleDateString("ar-SA")}`
                      : `مربوط في: ${new Date(cred.createdAt).toLocaleDateString("ar-SA")}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={removingId === cred.id}
                onClick={() => handleRemoveCredential(cred.id)}
                title="إلغاء ربط هذا الجهاز"
                className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-500/30 cursor-pointer shrink-0"
              >
                {removingId === cred.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Privacy Notice */}
      <div className="p-2.5 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-500/25 text-[10.5px] text-slate-700 dark:text-cyan-100 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#0891b2] dark:text-cyan-300" />
        <span className="leading-relaxed">
          يتم التحقق عبر نظام المصادقة الآمن في جهازك فقط (WebAuthn / FIDO2)، ولا يتم تخزين أي بيانات للوجه أو البصمة داخل قاعدة بيانات التطبيق.
        </span>
      </div>
    </div>
  );
};
