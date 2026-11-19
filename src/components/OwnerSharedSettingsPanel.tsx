import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  Headphones,
  History,
  Lock,
  MapPin,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  ScanFace,
  ShieldCheck,
  Sliders,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  AppDesignsStore,
  SharedAppSettingsConfig,
  SharedAppSettingsState,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";

interface OwnerSharedSettingsPanelProps {
  sharedState: SharedAppSettingsState;
  onNotify: (type: "success" | "error", text: string) => void;
  onStoreUpdated: (nextStore: AppDesignsStore) => void;
  onChanged?: () => void;
}

type SharedSectionTab =
  | "identity"
  | "security_reg"
  | "operations"
  | "support_footer"
  | "history";

export const OwnerSharedSettingsPanel: React.FC<OwnerSharedSettingsPanelProps> = ({
  sharedState,
  onNotify,
  onStoreUpdated,
  onChanged,
}) => {
  const { user } = useAuth();
  const [draft, setDraft] = useState<SharedAppSettingsConfig>(() =>
    JSON.parse(JSON.stringify(sharedState.draft))
  );
  const [isDirtyLocal, setIsDirtyLocal] = useState(false);
  const [activeSection, setActiveSection] = useState<SharedSectionTab>("identity");

  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [rollbackConfirmTarget, setRollbackConfirmTarget] = useState<{
    snapshotId?: string;
    label: string;
  } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(sharedState.draft)));
    setIsDirtyLocal(false);
  }, [sharedState.lastPublishedAt, sharedState.lastSavedAt, sharedState.publishedVersionNumber]);

  const authHeaders = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (user?.id) h["x-user-id"] = user.id;
    if (user?.role) h["x-user-role"] = user.role;
    return h;
  }, [user?.id, user?.role]);

  const updateDraft = (patch: Partial<SharedAppSettingsConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setIsDirtyLocal(true);
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      const res = await fetch("/api/owner/app-designs/shared/draft", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ settings: draft }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ مسودة الإعدادات المشتركة."));
        return;
      }
      const nextStore = data?.appDesigns || data?.designs;
      if (nextStore) onStoreUpdated(nextStore as AppDesignsStore);
      const nextShared = data?.sharedState || data?.shared || nextStore?.shared;
      if (nextShared?.draft) {
        setDraft(JSON.parse(JSON.stringify(nextShared.draft)));
      }
      setIsDirtyLocal(false);
      onNotify("success", data?.message || "تم حفظ مسودة الإعدادات المشتركة بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء حفظ الإعدادات المشتركة.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmPublish = async () => {
    setPublishing(true);
    try {
      const res = await fetch("/api/owner/app-designs/shared/publish", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          settings: draft,
          note: publishNote.trim() || undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر اعتماد ونشر الإعدادات المشتركة."));
        return;
      }
      const nextStore = data?.appDesigns || data?.designs;
      if (nextStore) onStoreUpdated(nextStore as AppDesignsStore);
      const nextShared = data?.sharedState || data?.shared || nextStore?.shared;
      if (nextShared?.draft) {
        setDraft(JSON.parse(JSON.stringify(nextShared.draft)));
      }
      setIsDirtyLocal(false);
      setPublishModalOpen(false);
      setPublishNote("");
      onNotify(
        "success",
        data?.message || "تم اعتماد ونشر الإعدادات المشتركة على تطبيق المدير وتطبيق الموظفين معاً."
      );
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء نشر الإعدادات المشتركة.");
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackConfirmTarget) return;
    setRollingBack(true);
    try {
      const res = await fetch("/api/owner/app-designs/shared/rollback", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          snapshotId: rollbackConfirmTarget.snapshotId || undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر الرجوع للإعدادات المشتركة السابقة."));
        return;
      }
      const nextStore = data?.appDesigns || data?.designs;
      if (nextStore) onStoreUpdated(nextStore as AppDesignsStore);
      const nextShared = data?.sharedState || data?.shared || nextStore?.shared;
      if (nextShared?.draft) {
        setDraft(JSON.parse(JSON.stringify(nextShared.draft)));
      }
      setIsDirtyLocal(false);
      setRollbackConfirmTarget(null);
      onNotify("success", data?.message || "تمت استعادة الإعدادات المشتركة السابقة ونشرها بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء الاستعادة.");
    } finally {
      setRollingBack(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/owner/app-designs/shared/reset", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ publishImmediately: true }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر استعادة الإعدادات المشتركة الافتراضية."));
        return;
      }
      const nextStore = data?.appDesigns || data?.designs;
      if (nextStore) onStoreUpdated(nextStore as AppDesignsStore);
      const nextShared = data?.sharedState || data?.shared || nextStore?.shared;
      if (nextShared?.draft) {
        setDraft(JSON.parse(JSON.stringify(nextShared.draft)));
      }
      setIsDirtyLocal(false);
      setResetConfirmOpen(false);
      onNotify("success", data?.message || "تمت استعادة الإعدادات المشتركة الافتراضية لـ رَصِين.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setResetting(false);
    }
  };

  const historyList = sharedState.history || [];
  const hasDraftPending = Boolean(sharedState.hasUnpublishedDraft || isDirtyLocal);

  return (
    <div dir="rtl" className="space-y-4">
      {/* Shared Settings Action & Status Bar */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#0891b2]" />
              <span>الإعدادات المشتركة للمنظومة</span>
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
              v{sharedState.publishedVersionNumber}
            </span>
            {hasDraftPending && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-bold text-amber-600 dark:text-amber-300">
                  مسودة تعديلات غير منشورة
                </span>
              </>
            )}
          </div>
          <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
            هذه الإعدادات فقط تؤثر على <strong>تطبيق المدير وتطبيق الموظفين معاً</strong>. بقية الإعدادات والتصاميم داخل كل تطبيق معزولة تماماً.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {historyList.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setRollbackConfirmTarget({
                  label: historyList[0].label,
                })
              }
              className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>الرجوع للسابق</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={savingDraft}
            className="h-9 px-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#0891b2]" />
            <span>{savingDraft ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
          </button>

          <button
            type="button"
            onClick={() => setPublishModalOpen(true)}
            disabled={publishing}
            className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60 whitespace-nowrap"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>اعتماد ونشر التحديثات</span>
          </button>
        </div>
      </div>

      {/* Main Split: Controls (7 cols) + Dual-App Live Impact Preview (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-2 border-b border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] flex items-center gap-1 overflow-x-auto">
            {[
              { id: "identity" as SharedSectionTab, label: "الهوية المشتركة", icon: Building2 },
              { id: "security_reg" as SharedSectionTab, label: "التسجيل والأمان", icon: Lock },
              { id: "operations" as SharedSectionTab, label: "التشغيل والنطاق", icon: MapPin },
              { id: "support_footer" as SharedSectionTab, label: "الدعم والتذييل", icon: Headphones },
              {
                id: "history" as SharedSectionTab,
                label: `السجل والاستعادة (${historyList.length})`,
                icon: History,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeSection === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSection(t.id)}
                  className={`h-8 px-3 rounded-xl text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0a2540] text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#081d33]"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? "text-cyan-300" : "text-[#0891b2]"}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 space-y-4 text-xs">
            {/* TAB 1: SHARED IDENTITY */}
            {activeSection === "identity" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      اسم المنظمة / المنشأة المشترك
                    </label>
                    <input
                      type="text"
                      value={draft.organizationName}
                      onChange={(e) => updateDraft({ organizationName: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      العنوان الإنجليزي / الثانوي
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.organizationSubtitle}
                      onChange={(e) => updateDraft({ organizationSubtitle: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      اسم النظام العام
                    </label>
                    <input
                      type="text"
                      value={draft.systemName}
                      onChange={(e) => updateDraft({ systemName: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      اسم الإدارة المسؤولة
                    </label>
                    <input
                      type="text"
                      value={draft.departmentName}
                      onChange={(e) => updateDraft({ departmentName: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    الشعار النصي العام للمنظومة
                  </label>
                  <input
                    type="text"
                    value={draft.slogan}
                    onChange={(e) => updateDraft({ slogan: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: SECURITY & REGISTRATION POLICIES */}
            {activeSection === "security_reg" && (
              <div className="space-y-2.5">
                <label className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-[#0891b2]" />
                      <span>السماح بإنشاء حساب جديد ذاتياً للزوار</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      عند التعطيل، يُخفى زر «إنشاء حساب جديد» من الشاشة الرئيسية وبوابة الدخول وتُرفض طلبات التسجيل الجديدة من الخادم.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.allowSelfRegistration}
                    onChange={(e) => updateDraft({ allowSelfRegistration: e.target.checked })}
                    className="w-4 h-4 accent-[#0891b2] shrink-0"
                  />
                </label>

                <label className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0891b2]" />
                      <span>اشتراط موافقة المدير لتفعيل الحسابات الجديدة</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      ضمان أمني مشترك يبقي الحسابات المسجلة حديثاً قيد المراجعة حتى اعتماد المدير.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.requireManagerApprovalForNewUsers}
                    onChange={(e) =>
                      updateDraft({ requireManagerApprovalForNewUsers: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0891b2] shrink-0"
                  />
                </label>

                <label className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ScanFace className="w-4 h-4 text-[#0891b2]" />
                      <span>السياسة العامة للدخول بالبصمة وبصمة الوجه (Face ID)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      عند التعطيل، تتوقف المصادقة الحيوية على مستوى التطبيقين معاً مهما كانت إعدادات الحساب الفردية.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.biometricPolicyEnabled}
                    onChange={(e) => updateDraft({ biometricPolicyEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0891b2] shrink-0"
                  />
                </label>
              </div>
            )}

            {/* TAB 3: SHARED OPERATIONS & GEOFENCE */}
            {activeSection === "operations" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      نطاق التحقق الجغرافي الموحد (بالمتر)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={draft.geofenceRadiusMeters}
                      onChange={(e) =>
                        updateDraft({
                          geofenceRadiusMeters: Math.max(
                            10,
                            Math.min(5000, Number(e.target.value) || 50)
                          ),
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      حالة الإشعارات والتنبيهات المركزية
                    </label>
                    <label className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {draft.notificationsEnabled ? "مفعّلة للتطبيقين" : "معطّلة مركزياً"}
                      </span>
                      <input
                        type="checkbox"
                        checked={draft.notificationsEnabled}
                        onChange={(e) => updateDraft({ notificationsEnabled: e.target.checked })}
                        className="w-4 h-4 accent-[#0891b2]"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    التعليمات التشغيلية المشتركة المعتمدة
                  </label>
                  <textarea
                    rows={3}
                    value={draft.operationalInstructions}
                    onChange={(e) => updateDraft({ operationalInstructions: e.target.value })}
                    className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      النموذج الذكي المشترك
                    </label>
                    <select
                      value={draft.selectedModel}
                      onChange={(e) =>
                        updateDraft({ selectedModel: e.target.value as SharedAppSettingsConfig["selectedModel"] })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="gemini-3.8-flash">Gemini 3.8 Flash (افتراضي سريع)</option>
                      <option value="gemini-3.1-flash-lite">Gemini Flash Lite (خفيف وسريع)</option>
                      <option value="gemini-4-argon">Gemini 4 Argon (تحليل متقدم)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      نبرة التوجيه والردود
                    </label>
                    <select
                      value={draft.responseTone}
                      onChange={(e) =>
                        updateDraft({
                          responseTone: e.target.value as SharedAppSettingsConfig["responseTone"],
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="balanced">متوازنة رسمية (Balanced)</option>
                      <option value="concise">مختصرة سريعة (Concise)</option>
                      <option value="creative">تفصيلية مرنة (Creative)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: SUPPORT & FOOTER */}
            {activeSection === "support_footer" && (
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    عنوان مركز الدعم والمساعدة
                  </label>
                  <input
                    type="text"
                    value={draft.supportTitle}
                    onChange={(e) => updateDraft({ supportTitle: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      رقم التواصل / الطوارئ الموحد
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.supportPhone}
                      onChange={(e) => updateDraft({ supportPhone: e.target.value })}
                      placeholder="9200XXXXX"
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      البريد الإلكتروني للدعم
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={draft.supportEmail}
                      onChange={(e) => updateDraft({ supportEmail: e.target.value })}
                      placeholder="support@raseen.sa"
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    عبارة التذييل السفلية المشتركة (Footer)
                  </label>
                  <input
                    type="text"
                    value={draft.footerText}
                    onChange={(e) => updateDraft({ footerText: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* TAB 5: HISTORY & ROLLBACK */}
            {activeSection === "history" && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-xs text-[#0a2540] dark:text-white">
                      الرجوع للإعدادات المشتركة السابقة
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      يعيد الإعدادات المشتركة المنشورة إلى اللقطة السابقة ويطبقها فوراً على التطبيقين.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setResetConfirmOpen(true)}
                      className="h-8 px-3 rounded-xl bg-white dark:bg-[#081d33] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#cadce9] dark:border-[#184468] text-rose-700 dark:text-rose-300 font-bold cursor-pointer"
                    >
                      استعادة الافتراضي
                    </button>
                    {historyList.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRollbackConfirmTarget({
                            label: historyList[0].label,
                          })
                        }
                        className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>رجوع فوري للسابق</span>
                      </button>
                    )}
                  </div>
                </div>

                {historyList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-[#cadce9] dark:border-[#184468] rounded-xl">
                    لا توجد لقطات سابقة للإعدادات المشتركة بعد. سيتم حفظ لقطة تلقائياً عند كل عملية «اعتماد ونشر التحديثات».
                  </div>
                ) : (
                  <div className="space-y-2">
                    {historyList.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-xs text-[#0a2540] dark:text-white">
                              {snap.label}
                            </span>
                            <span className="text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300">
                              {snap.settings.organizationName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                            <span>بواسطة: {snap.publishedByName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums" dir="ltr">
                              {new Date(snap.publishedAt).toLocaleString("ar-SA")}
                            </span>
                            {snap.note && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{snap.note}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDraft(JSON.parse(JSON.stringify(snap.settings)));
                              setIsDirtyLocal(true);
                              onNotify("success", `تم تحميل «${snap.label}» في المعاينة.`);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            معاينة
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRollbackConfirmTarget({
                                snapshotId: snap.id,
                                label: snap.label,
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>استعادة ونشر</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Live Dual-App Impact Preview Column */}
        <div className="xl:col-span-5 xl:sticky xl:top-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 bg-[#f7fbfe] dark:bg-[#06182c]">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0891b2]" />
                <div>
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    معاينة الأثر المشترك قبل النشر
                  </h3>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    تنعكس هذه الإعدادات تلقائياً على تطبيقي المدير والموظفين معاً
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs">
              {/* Dual Preview Card 1: Manager + Employee Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#0a2540] text-white border border-cyan-500/35 space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px] text-cyan-300 font-bold">
                    <span>تطبيق المدير</span>
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div className="font-black text-xs truncate">{draft.systemName}</div>
                  <div className="text-[11px] text-cyan-100/85 truncate">{draft.departmentName}</div>
                  <div className="pt-1.5 border-t border-white/10 text-[10.5px] text-cyan-200 flex items-center justify-between">
                    <span>نطاق المنشأة</span>
                    <span className="font-mono tabular-nums font-bold">{draft.geofenceRadiusMeters}م</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#082c4c] text-white border border-cyan-400/35 space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px] text-cyan-300 font-bold">
                    <span>تطبيق الموظفين</span>
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <div className="font-black text-xs truncate">{draft.organizationName}</div>
                  <div className="text-[11px] text-cyan-100/85 truncate">{draft.slogan}</div>
                  <div className="pt-1.5 border-t border-white/10 text-[10.5px] text-cyan-200 flex items-center justify-between">
                    <span>البصمة والوجه</span>
                    <span className="font-bold">
                      {draft.biometricPolicyEnabled ? "متاحة" : "معطّلة"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Preview Card 2: Access & Registration Gate */}
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2">
                <div className="text-[11px] font-black text-[#0a2540] dark:text-white">
                  معاينة بوابة الدخول والسياسات الأمنية
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">زر «إنشاء حساب جديد» للزوار</span>
                  <span
                    className={`font-bold ${
                      draft.allowSelfRegistration
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {draft.allowSelfRegistration ? "ظاهر ومفعّل" : "مخفي ومعطّل"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">اعتماد المدير للحسابات الجديدة</span>
                  <span className="font-bold text-[#0891b2] dark:text-cyan-300">
                    {draft.requireManagerApprovalForNewUsers ? "إلزامي قبل الاستخدام" : "مباشر"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">الإشعارات المركزية</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {draft.notificationsEnabled ? "مفعّلة" : "متوقفة"}
                  </span>
                </div>
              </div>

              {/* Dual Preview Card 3: Shared Support & Footer */}
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-1.5">
                <div className="text-[11px] font-black text-[#0a2540] dark:text-white">
                  {draft.supportTitle}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums" dir="ltr">
                  <span>{draft.supportPhone || "—"}</span>
                  <span aria-hidden="true">·</span>
                  <span>{draft.supportEmail || "—"}</span>
                </div>
                <div className="pt-1.5 border-t border-slate-200 dark:border-[#143554] text-[10.5px] text-slate-500 dark:text-slate-400">
                  التذييل: {draft.organizationName} · {draft.footerText}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Publish Confirmation Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !publishing && setPublishModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-cyan-400/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#0a2540] dark:text-white font-black text-sm">
                <Rocket className="w-5 h-5 text-[#0891b2]" />
                <span>اعتماد ونشر الإعدادات المشتركة</span>
              </div>
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0b2540] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              سيتم تطبيق الإعدادات المشتركة الجديدة فوراً على <strong>تطبيق المدير وتطبيق الموظفين معاً</strong> دون تغيير التصاميم المستقلة أو حذف أي بيانات حالية، مع حفظ نسخة من الإعدادات الحالية في السجل.
            </p>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                ملاحظة التحديث (اختياري)
              </label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="مثال: تحديث نطاق المنشأة وإعدادات الدعم..."
                className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handleConfirmPublish}
                className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{publishing ? "جاري النشر..." : "اعتماد ونشر للتطبيقين"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rollback Confirmation Modal */}
      {rollbackConfirmTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !rollingBack && setRollbackConfirmTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <RotateCcw className="w-5 h-5" />
              <span>تأكيد الرجوع للإعدادات المشتركة السابقة</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل تريد استعادة <strong>«{rollbackConfirmTarget.label}»</strong> ونشرها فوراً على التطبيقين؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setRollbackConfirmTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={handleConfirmRollback}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{rollingBack ? "جاري الاستعادة..." : "تأكيد الرجوع الآن"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !resetting && setResetConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>استعادة الإعدادات المشتركة الافتراضية</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم إرجاع الإعدادات المشتركة إلى القيم الافتراضية لـ رَصِين مع حفظ نسخة من الإعدادات الحالية في السجل.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(false)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {resetting ? "جاري الاستعادة..." : "تأكيد استعادة الافتراضي"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
