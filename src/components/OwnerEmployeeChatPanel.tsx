import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Paperclip,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  Volume2,
} from "lucide-react";
import {
  EmployeeChatOwnerConfigState,
  EmployeeChatSettings,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../utils/syncBus";

interface OwnerEmployeeChatPanelProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

interface ChatMetricsStats {
  totalMessages: number;
  attachmentsCount: number;
  activeEmployeesCount: number;
  activeManagersCount: number;
  onlineCount: number;
  lastMessageAt: string | null;
}

const DEFAULT_CHAT_SETTINGS: EmployeeChatSettings = {
  enabled: true,
  isOpen: true,
  chatTitle: "شات الموظفين",
  supervisionNotice: "المحادثات محفوظة وتخضع لإشراف المدير والالتزام بضوابط العمل.",
  allowAttachments: true,
  allowImages: true,
  allowFiles: true,
  allowManagerDelete: true,
  allowManagerToggleOpen: true,
  maxMessageLength: 1200,
  maxAttachmentSizeMb: 15,
  notifyAllEmployeesOnNewMessage: true,
  notifyManagerOnNewMessage: true,
  soundEnabledByDefault: true,
  updatedAt: new Date().toISOString(),
};

export const OwnerEmployeeChatPanel: React.FC<OwnerEmployeeChatPanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [chatState, setChatState] = useState<EmployeeChatOwnerConfigState | null>(null);
  const [draft, setDraft] = useState<EmployeeChatSettings>(DEFAULT_CHAT_SETTINGS);
  const [stats, setStats] = useState<ChatMetricsStats>({
    totalMessages: 0,
    attachmentsCount: 0,
    activeEmployeesCount: 0,
    activeManagersCount: 0,
    onlineCount: 0,
    lastMessageAt: null,
  });
  const [publishNote, setPublishNote] = useState<string>("");
  const [previewClosedDemo, setPreviewClosedDemo] = useState<boolean>(false);

  const loadConfig = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/owner/employee-chat", { cache: "no-store" });
      if (!res.ok) {
        const err = await extractApiErrorMessage(res, "تعذر تحميل إعدادات شات الموظفين.");
        if (!silent) onNotify("error", err);
        return;
      }
      const data = await safeReadJson<{
        chatState?: EmployeeChatOwnerConfigState;
        stats?: ChatMetricsStats;
      }>(res, {});
      if (data.chatState) {
        setChatState(data.chatState);
        setDraft(data.chatState.draft || data.chatState.published || DEFAULT_CHAT_SETTINGS);
      }
      if (data.stats) {
        setStats(data.stats);
      }
    } catch {
      if (!silent) onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadConfig(false);
  }, [loadConfig]);

  useSyncRefresh(
    ["employee_chat"],
    () => {
      void loadConfig(true);
    },
    true
  );

  const updateDraft = (patch: Partial<EmployeeChatSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      const res = await fetch("/api/owner/employee-chat/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: draft }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", data.error || "تعذر حفظ المسودة.");
        return;
      }
      if (data.chatState) {
        setChatState(data.chatState);
        setDraft(data.chatState.draft);
      }
      onNotify("success", data.message || "تم حفظ مسودة شات الموظفين للمعاينة.");
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await fetch("/api/owner/employee-chat/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: draft, note: publishNote }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", data.error || "تعذر نشر إعدادات شات الموظفين.");
        return;
      }
      if (data.chatState) {
        setChatState(data.chatState);
        setDraft(data.chatState.draft);
      }
      setPublishNote("");
      onNotify("success", data.message || "تم اعتماد ونشر إعدادات شات الموظفين.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async (snapshotId: string) => {
    setRollingBackId(snapshotId);
    try {
      const res = await fetch("/api/owner/employee-chat/rollback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshotId }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", data.error || "تعذر استعادة النسخة السابقة.");
        return;
      }
      if (data.chatState) {
        setChatState(data.chatState);
        setDraft(data.chatState.draft);
      }
      onNotify("success", data.message || "تمت استعادة إعدادات الشات بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setRollingBackId(null);
    }
  };

  const previewOpenState = draft.isOpen && !previewClosedDemo;

  if (loading && !chatState) {
    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-300">
        جاري تحميل إدارة شات الموظفين...
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4 text-xs">
      {/* Top Header + Status + Publish Bar */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0a2540] text-white font-black text-[11px]">
                <MessageSquare className="w-3.5 h-3.5 text-cyan-300" />
                <span>إدارة شات الموظفين (مخصص لتطبيق الموظفين)</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] border ${
                  chatState?.published.enabled
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35"
                    : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35"
                }`}
              >
                <Power className="w-3 h-3" />
                <span>
                  {chatState?.published.enabled ? "مفعّل حالياً بالنظام" : "معطّل حالياً"}
                </span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                الإصدار المنشور #{chatState?.publishedVersionNumber || 1}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              التحكم المركزي في المحادثة الجماعية، الصلاحيات، والإشعارات الفورية
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              عدّل الإعدادات، عاين شكل أيقونة وغرفة «شات الموظفين» مباشرة، ثم اضغط «اعتماد ونشر» لتحديث جميع الأجهزة على نفس الرابط فوراً.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadConfig(true)}
              className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={savingDraft || publishing}
              className="h-9 px-3.5 rounded-xl bg-[#0e3459] hover:bg-[#144472] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 text-cyan-300" />
              <span>{savingDraft ? "جاري الحفظ..." : "حفظ المسودة"}</span>
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing || savingDraft}
              className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{publishing ? "جاري النشر..." : "اعتماد ونشر الشات"}</span>
            </button>
          </div>
        </div>

        {/* Live Operational Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-[#143554]">
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">إجمالي الرسائل المحفوظة</div>
            <div className="text-base font-black font-mono tabular-nums text-[#0a2540] dark:text-white mt-0.5">
              {stats.totalMessages}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">الصور والملفات المرفقة</div>
            <div className="text-base font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-300 mt-0.5">
              {stats.attachmentsCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">الموظفون المصرح لهم</div>
            <div className="text-base font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {stats.activeEmployeesCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">المدراء المشرفون</div>
            <div className="text-base font-black font-mono tabular-nums text-indigo-600 dark:text-indigo-300 mt-0.5">
              {stats.activeManagersCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">متصلون بالبث المباشر الآن</div>
            <div className="text-base font-black font-mono tabular-nums text-cyan-600 dark:text-cyan-300 mt-0.5">
              {stats.onlineCount}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Left Config Controls + Right Live Interactive Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Controls Column (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          {/* 1. Activation & Texts */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3.5">
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#143554] pb-2">
              <Power className="w-4 h-4 text-[#0891b2]" />
              <span>1. تفعيل الشات والبيانات الأساسية</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <div>
                  <div className="font-black text-[#0a2540] dark:text-white">
                    تفعيل شات الموظفين بالكامل
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    إظهار الأيقونة وفتح الخدمة داخل تطبيق الموظفين والمدير
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => updateDraft({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <div>
                  <div className="font-black text-[#0a2540] dark:text-white">
                    حالة المشاركة (مفتوح / للقراءة فقط)
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    عند الإغلاق تتوقف الرسائل الجديدة والإشعارات مع بقاء السجل
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.isOpen}
                  onChange={(e) => updateDraft({ isOpen: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2] cursor-pointer shrink-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم الأيقونة والقسم
                </label>
                <input
                  type="text"
                  value={draft.chatTitle}
                  onChange={(e) => updateDraft({ chatTitle: e.target.value })}
                  placeholder="شات الموظفين"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظة الإصدار (اختياري عند النشر)
                </label>
                <input
                  type="text"
                  value={publishNote}
                  onChange={(e) => setPublishNote(e.target.value)}
                  placeholder="مثال: تفعيل إرسال الصور وإشعارات المدير"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                تنبيه الإشراف التنظيمي داخل الشات
              </label>
              <textarea
                rows={2}
                value={draft.supervisionNotice}
                onChange={(e) => updateDraft({ supervisionNotice: e.target.value })}
                placeholder="المحادثات محفوظة وتخضع لإشراف المدير..."
                className="w-full p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            </div>
          </section>

          {/* 2. Attachments & Manager Controls */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3.5">
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#143554] pb-2">
              <ShieldCheck className="w-4 h-4 text-[#0891b2]" />
              <span>2. المرفقات وصلاحيات إشراف المدير</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100">السماح بالمرفقات</span>
                <input
                  type="checkbox"
                  checked={draft.allowAttachments}
                  onChange={(e) => updateDraft({ allowAttachments: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100">السماح بالصور</span>
                <input
                  type="checkbox"
                  disabled={!draft.allowAttachments}
                  checked={draft.allowAttachments && draft.allowImages}
                  onChange={(e) => updateDraft({ allowImages: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100">السماح بالملفات</span>
                <input
                  type="checkbox"
                  disabled={!draft.allowAttachments}
                  checked={draft.allowAttachments && draft.allowFiles}
                  onChange={(e) => updateDraft({ allowFiles: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    تمكين المدير من فتح وإغلاق الشات
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    يتحول الشات للقراءة فقط عند الإغلاق مع حفظ الرسائل
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.allowManagerToggleOpen}
                  onChange={(e) => updateDraft({ allowManagerToggleOpen: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    تمكين المدير من حذف الرسائل المخالفة
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    الحذف الفوري من القاعدة والبث المباشر لجميع الأجهزة
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.allowManagerDelete}
                  onChange={(e) => updateDraft({ allowManagerDelete: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2] shrink-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الحد الأقصى لطول الرسالة (حرف)
                </label>
                <input
                  type="number"
                  min={100}
                  max={4000}
                  step={100}
                  value={draft.maxMessageLength}
                  onChange={(e) =>
                    updateDraft({ maxMessageLength: Number(e.target.value) || 1200 })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الحد الأقصى لحجم المرفق (ميجابايت)
                </label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={draft.maxAttachmentSizeMb}
                  onChange={(e) =>
                    updateDraft({ maxAttachmentSizeMb: Number(e.target.value) || 15 })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </section>

          {/* 3. Real-Time & Background Mobile Notifications */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#143554] pb-2">
              <Bell className="w-4 h-4 text-[#0891b2]" />
              <span>3. الإشعارات الفورية وصوت التنبيه وإشعارات الجوال</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  إشعار لجميع الموظفين
                </span>
                <input
                  type="checkbox"
                  checked={draft.notifyAllEmployeesOnNewMessage}
                  onChange={(e) =>
                    updateDraft({ notifyAllEmployeesOnNewMessage: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  إشعار فوري للمدير
                </span>
                <input
                  type="checkbox"
                  checked={draft.notifyManagerOnNewMessage}
                  onChange={(e) =>
                    updateDraft({ notifyManagerOnNewMessage: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] cursor-pointer">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>صوت التنبيه الافتراضي</span>
                </span>
                <input
                  type="checkbox"
                  checked={draft.soundEnabledByDefault}
                  onChange={(e) =>
                    updateDraft({ soundEnabledByDefault: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0891b2]"
                />
              </label>
            </div>
          </section>

          {/* 4. Version History & Instant Rollback */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#143554] pb-2">
              <History className="w-4 h-4 text-[#0891b2]" />
              <span>4. سجل الإصدارات والرجوع الفوري للنسخة السابقة</span>
            </h3>

            {!chatState?.history || chatState.history.length === 0 ? (
              <div className="p-4 text-center text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#06182c] rounded-xl border border-[#cadce9] dark:border-[#184468]">
                لم يتم حفظ نسخ سابقة بعد. يتم إنشاء نقطة استعادة تلقائياً عند كل عملية «اعتماد ونشر».
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {chatState.history.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                        <span>{snap.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            snap.settings.enabled
                              ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {snap.settings.enabled ? "مفعّل" : "معطّل"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {snap.note || snap.settings.chatTitle} · بواسطة {snap.publishedByName} ·{" "}
                        {new Date(snap.publishedAt).toLocaleString("ar-SA")}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={rollingBackId === snap.id}
                      onClick={() => handleRollback(snap.id)}
                      className="h-8 px-3 rounded-lg bg-[#0a2540] hover:bg-[#123960] text-white font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-cyan-300" />
                      <span>{rollingBackId === snap.id ? "جاري الاستعادة..." : "استعادة"}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Live Interactive Preview Column (5 cols) */}
        <div className="xl:col-span-5 space-y-3">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#143554] pb-2">
              <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0891b2]" />
                <span>معاينة حية قبل النشر</span>
              </h3>
              <button
                type="button"
                onClick={() => setPreviewClosedDemo((p) => !p)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-[10.5px] font-bold text-[#0a2540] dark:text-cyan-200 cursor-pointer"
              >
                {previewOpenState ? "معاينة وضع الإغلاق" : "معاينة وضع الفتح"}
              </button>
            </div>

            {!draft.enabled ? (
              <div className="p-6 rounded-2xl border border-dashed border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 text-center space-y-2">
                <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" />
                <div className="font-black text-rose-800 dark:text-rose-200">
                  شات الموظفين معطّل في هذه المسودة
                </div>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  عند نشر هذا الوضع، تختفي أيقونة «{draft.chatTitle || "شات الموظفين"}» وتُغلق الخدمة دون حذف الرسائل المحفوظة.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Standalone Icon Preview */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="relative w-11 h-11 rounded-2xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shadow-sm">
                      <MessageSquare className="w-5 h-5" />
                      <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center border-2 border-white dark:border-[#06182c]">
                        3
                      </span>
                    </div>
                    <div>
                      <div className="font-black text-[#0a2540] dark:text-white">
                        {draft.chatTitle || "شات الموظفين"}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        أيقونة مستقلة + عداد الرسائل غير المقروءة
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 font-bold text-[10.5px]">
                    تطبيق الموظفين
                  </span>
                </div>

                {/* Chat Room Mockup */}
                <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] overflow-hidden bg-[#eef5fa] dark:bg-[#051424] shadow-sm">
                  <div className="bg-[#0a2540] text-white px-3.5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-cyan-300" />
                      <span className="font-black text-xs">
                        {draft.chatTitle || "شات الموظفين"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="p-1 rounded bg-white/10" title="كتم الإشعارات">
                        <BellOff className="w-3.5 h-3.5 text-cyan-200" />
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${
                          previewOpenState
                            ? "bg-emerald-500/25 text-emerald-200"
                            : "bg-rose-500/30 text-rose-200"
                        }`}
                      >
                        {previewOpenState ? (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>مفتوح</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>للقراءة فقط</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Supervision Banner */}
                  <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-500/30 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="line-clamp-2">
                      {draft.supervisionNotice ||
                        "المحادثات محفوظة وتخضع لإشراف المدير والالتزام بضوابط العمل."}
                    </span>
                  </div>

                  {/* Sample Messages */}
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#0891b2] text-white font-black text-[10px] flex items-center justify-center shrink-0">
                        أح
                      </div>
                      <div className="flex-1 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-black text-[#0a2540] dark:text-cyan-200">
                            أحمد الحربي · موظف
                          </span>
                          <div className="flex items-center gap-1.5 text-slate-400">
                            <span>08:15 ص</span>
                            {draft.allowManagerDelete && (
                              <span title="حذف (للمدير)">
                                <Trash2 className="w-3 h-3 text-rose-500" />
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-800 dark:text-slate-100">
                          تم استلام النقطة والتأكد من جاهزية البوابة الرئيسية.
                        </p>
                        {draft.allowAttachments && draft.allowImages && (
                          <div className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 text-[10px] font-bold">
                            <ImageIcon className="w-3 h-3" />
                            <span>صورة_الموقع.jpg</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2 flex-row-reverse">
                      <div className="w-7 h-7 rounded-full bg-[#0a2540] text-cyan-300 font-black text-[10px] flex items-center justify-center shrink-0">
                        م
                      </div>
                      <div className="flex-1 bg-cyan-50/90 dark:bg-[#0c2d4d] border border-cyan-200 dark:border-cyan-500/35 rounded-xl p-2 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-black text-[#0a2540] dark:text-cyan-200">
                            المدير المباشر
                          </span>
                          <span className="text-slate-400">08:17 ص</span>
                        </div>
                        <p className="text-[11px] text-slate-800 dark:text-slate-100">
                          ممتاز، يرجى إرفاق تقرير الجولات الدورية بنهاية الوردية.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Composer Preview */}
                  <div className="p-2.5 bg-white dark:bg-[#081d33] border-t border-[#cadce9] dark:border-[#184468]">
                    {previewOpenState ? (
                      <div className="flex items-center gap-1.5">
                        {draft.allowAttachments && draft.allowImages && (
                          <span className="w-8 h-8 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2]">
                            <ImageIcon className="w-4 h-4" />
                          </span>
                        )}
                        {draft.allowAttachments && draft.allowFiles && (
                          <span className="w-8 h-8 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2]">
                            <Paperclip className="w-4 h-4" />
                          </span>
                        )}
                        <div className="flex-1 h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-400 flex items-center text-[11px]">
                          اكتب رسالتك هنا...
                        </div>
                        <span className="h-8 px-3 rounded-lg bg-[#0891b2] text-white font-bold flex items-center gap-1 text-[11px]">
                          <Send className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200 text-center text-[11px] font-bold flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        <span>الشات مغلق من قِبل المدير — متاح للقراءة فقط وتوقفت الإشعارات</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>نظام إشعارات فعّال:</strong> عند تفعيل الشات وفتحه، تُرسل إشعارات فورية وصوت تنبيه وإشعارات خلفية للجوال للمستخدمين غير الكاتمين، وتتوقف فور إغلاق المدير للشات.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
