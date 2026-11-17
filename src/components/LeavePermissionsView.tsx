import React, { useState, useEffect, useMemo } from "react";
import {
  ChevronRight,
  Clock,
  Calendar,
  CheckCircle2,
  XCircle,
  Send,
  RefreshCw,
  Search,
  FileText,
  Printer,
  ShieldCheck,
  UserCheck,
  X,
  ClipboardList,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { LeavePermissionRequest, RequestAuditLog } from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface LeavePermissionsViewProps {
  onBack?: () => void;
}

export const LeavePermissionsView: React.FC<LeavePermissionsViewProps> = ({
  onBack,
}) => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [permissions, setPermissions] = useState<LeavePermissionRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<RequestAuditLog[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(false);

  // Employee Submission Form State
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [exitTime, setExitTime] = useState("10:00");
  const [returnTime, setReturnTime] = useState("12:00");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Manager Review & Filter State
  const [activeSubTab, setActiveSubTab] = useState<"requests" | "audit">(
    "requests"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [decisionModal, setDecisionModal] = useState<{
    item: LeavePermissionRequest;
    decision: "approved" | "rejected";
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [processingDecision, setProcessingDecision] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchPermissions = async (silent = false) => {
    if (!user) return;
    try {
      if (!silent) setLoading(true);
      const res = await fetch(
        `/api/permissions?userId=${encodeURIComponent(
          user.id
        )}&role=${encodeURIComponent(user.role)}`,
        {
          cache: "no-store",
          headers: {
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
        }
      );
      if (res.ok) {
        const data = await res.json();
        const list: LeavePermissionRequest[] = Array.isArray(data.permissions) ? data.permissions : [];
        setPermissions(list);
        setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
        if (data.summary) setSummary(data.summary);
        setDecisionModal((prev) => {
          if (!prev) return null;
          const updated = list.find((p) => p.id === prev.item.id);
          return updated && updated.status === "pending" ? { ...prev, item: updated } : null;
        });
      }
    } catch {
      // silent
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchPermissions(false);
  }, [user?.id, user?.role]);

  useSyncRefresh(
    ["permissions", "employees"],
    () => {
      void fetchPermissions(true);
    },
    Boolean(user?.id)
  );

  const handleSubmitPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!date || !exitTime || !returnTime || !reason.trim()) {
      showToast("error", "يرجى تعبئة جميع الحقول المطلوبة قبل الإرسال.");
      return;
    }
    if (exitTime >= returnTime) {
      showToast("error", "يجب أن يكون وقت العودة بعد وقت الخروج.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/permissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          date,
          exitTime,
          returnTime,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "تعذر إرسال طلب الاستئذان.");
        return;
      }
      showToast("success", data.message || "تم إرسال طلب الاستئذان بنجاح.");
      setReason("");
      await fetchPermissions();
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDecision = async () => {
    if (!decisionModal || !user || !isManager) return;
    try {
      setProcessingDecision(true);
      const res = await fetch(
        `/api/permissions/${encodeURIComponent(decisionModal.item.id)}/decision`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            userId: user.id,
            decision: decisionModal.decision,
            decisionNote: decisionNote.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "تعذر تنفيذ القرار.");
        return;
      }
      showToast("success", data.message || "تم تحديث حالة الطلب بنجاح.");
      setDecisionModal(null);
      setDecisionNote("");
      await fetchPermissions();
    } catch {
      showToast("error", "حدث خطأ في الاتصال بالخادم.");
    } finally {
      setProcessingDecision(false);
    }
  };

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return permissions.filter((p) => {
      const matchStatus = statusFilter === "all" || p.status === statusFilter;
      const matchQuery =
        !q ||
        p.userName.toLowerCase().includes(q) ||
        p.employeeId.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.reason.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [permissions, statusFilter, searchQuery]);

  const renderStatusBadge = (status: LeavePermissionRequest["status"]) => {
    if (status === "approved") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>مقبول</span>
        </span>
      );
    }
    if (status === "rejected") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-300 text-xs font-bold">
          <XCircle className="w-3.5 h-3.5" />
          <span>مرفوض</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-bold">
        <Clock className="w-3.5 h-3.5" />
        <span>قيد المراجعة</span>
      </span>
    );
  };

  return (
    <div
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col font-sans overflow-y-auto pb-24 lg:pb-8 select-none transition-colors"
      dir="rtl"
    >
      {/* Top App Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 -mr-2 text-white hover:text-cyan-300 transition-colors cursor-pointer"
              title="رجوع"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
          <div>
            <h1 className="text-sm sm:text-base font-black text-white">
              استئذانات الأفراد
            </h1>
            <p className="text-[11px] text-cyan-200/90 hidden sm:block">
              {isManager
                ? "مراجعة طلبات الاستئذان الواردة من الموظفين واتخاذ قرار الموافقة أو الرفض"
                : "تقديم طلب استئذان شخصي ومتابعة حالة الاعتماد من المشرف"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchPermissions(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 ${loading ? "animate-spin" : ""}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* Toast Message */}
      {toast && (
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-3 print:hidden">
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
              toast.type === "success"
                ? "bg-cyan-50 dark:bg-cyan-950/70 border-cyan-300 dark:border-cyan-500/40 text-cyan-950 dark:text-cyan-100"
                : "bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-100"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="p-3 sm:p-5 lg:p-6 max-w-[1320px] w-full mx-auto space-y-5">
        {/* Role Clarity Banner */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs print:hidden">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center shrink-0">
              {isManager ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
                {isManager
                  ? "بوابة اعتماد المشرف العام — استئذانات الأفراد"
                  : `الحساب الشخصي: ${user?.name} (${user?.employeeId})`}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                {isManager
                  ? "تصل جميع طلبات الاستئذان هنا. المشرف فقط يملك صلاحية الموافقة أو الرفض مع حفظ كافة القرارات في السجل الرسمي."
                  : "قدّم طلب الاستئذان بتحديد التاريخ ووقت الخروج والعودة والسبب، وسيتم إشعار المشرف ومتابعة حالة الطلب من هنا."}
              </p>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-4 gap-2 shrink-0">
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] rounded-xl px-3 py-2 text-center">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">الإجمالي</div>
              <div className="text-base font-black text-[#0a2540] dark:text-white font-mono tabular-nums">
                {summary.total}
              </div>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/35 rounded-xl px-3 py-2 text-center">
              <div className="text-[10px] text-amber-800 dark:text-amber-200 font-semibold">انتظار</div>
              <div className="text-base font-black text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                {summary.pending}
              </div>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 rounded-xl px-3 py-2 text-center">
              <div className="text-[10px] text-emerald-800 dark:text-emerald-200 font-semibold">مقبول</div>
              <div className="text-base font-black text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
                {summary.approved}
              </div>
            </div>
            <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 rounded-xl px-3 py-2 text-center">
              <div className="text-[10px] text-rose-800 dark:text-rose-200 font-semibold">مرفوض</div>
              <div className="text-base font-black text-rose-800 dark:text-rose-300 font-mono tabular-nums">
                {summary.rejected}
              </div>
            </div>
          </div>
        </div>

        {/* Employee Personal Submission Form */}
        {!isManager && (
          <form
            onSubmit={handleSubmitPermission}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#143554] pb-3">
              <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>تقديم طلب استئذان جديد</span>
              </h3>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                يُرسل مباشرة لحساب المشرف
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  تاريخ الاستئذان
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  وقت الخروج
                </label>
                <input
                  type="time"
                  required
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  وقت العودة المتوقع
                </label>
                <input
                  type="time"
                  required
                  value={returnTime}
                  onChange={(e) => setReturnTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                سبب الاستئذان
              </label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="اكتب سبب الاستئذان بوضوح (مثال: مراجعة طبية، ظرف عائلي طارئ، معاملة حكومية)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-black disabled:opacity-50 cursor-pointer shadow-xs transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? "جاري إرسال الطلب..." : "إرسال طلب الاستئذان للمشرف"}</span>
              </button>
            </div>
          </form>
        )}

        {/* Sub-Tabs + Filters */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-3 shadow-xs print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSubTab("requests")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  activeSubTab === "requests"
                    ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#163d61] hover:bg-[#e4f3fa] dark:hover:bg-[#103254]"
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>
                  {isManager ? `طلبات الموظفين (${permissions.length})` : `متابعة طلباتي (${permissions.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab("audit")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  activeSubTab === "audit"
                    ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#163d61] hover:bg-[#e4f3fa] dark:hover:bg-[#103254]"
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>سجل القرارات ({auditLogs.length})</span>
              </button>
            </div>

            {activeSubTab === "audit" && isManager && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#e4f3fa] hover:bg-[#d2ecf8] dark:bg-[#0d2c4b] dark:hover:bg-[#123960] border border-cyan-300/60 dark:border-cyan-500/30 text-[#0369a1] dark:text-cyan-200 text-xs font-bold cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة السجل</span>
              </button>
            )}
          </div>

          {activeSubTab === "requests" && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-[#143554]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "الكل" },
                    { id: "pending", label: "قيد المراجعة" },
                    { id: "approved", label: "مقبول" },
                    { id: "rejected", label: "مرفوض" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      statusFilter === f.id
                        ? "bg-[#0a2540] dark:bg-cyan-500 text-white dark:text-slate-950"
                        : "bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#103254]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالاسم أو الرقم أو السبب..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* Requests View */}
        {activeSubTab === "requests" ? (
          filteredPermissions.length === 0 ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد طلبات استئذان مطابقة حالياً.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPermissions.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#0891b2] dark:text-cyan-300">
                          {item.code}
                        </span>
                        <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                          {item.userName}
                        </h4>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          ({item.employeeId})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 mt-1">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>{item.date}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>
                            الخروج: {item.exitTime} — العودة: {item.returnTime}
                          </span>
                        </span>
                      </div>
                    </div>

                    {renderStatusBadge(item.status)}
                  </div>

                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] rounded-xl p-3 text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                    <span className="font-bold text-[#0891b2] dark:text-cyan-300">سبب الاستئذان: </span>
                    <span>{item.reason}</span>
                  </div>

                  {/* Decision Info / Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.status === "pending" ? (
                        <span>بانتظار مراجعة وقرار المشرف العام</span>
                      ) : (
                        <span>
                          القرار بواسطة المشرف:{" "}
                          <strong className="text-slate-800 dark:text-white">{item.reviewedBy}</strong>{" "}
                          {item.reviewedAt && (
                            <span className="font-mono">
                              ({item.reviewedAt.slice(0, 10)})
                            </span>
                          )}
                          {item.decisionNote && (
                            <span className="block text-slate-700 dark:text-slate-300 mt-1">
                              ملاحظة المشرف: {item.decisionNote}
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    {isManager && item.status === "pending" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionModal({ item, decision: "approved" });
                            setDecisionNote("");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>موافقة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionModal({ item, decision: "rejected" });
                            setDecisionNote("");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>رفض</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          /* Audit Log Table */
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white flex items-center justify-between">
              <h3 className="text-sm font-black">
                سجل طلبات وقرارات استئذانات الأفراد
              </h3>
              <span className="text-[11px] text-cyan-300 font-mono tabular-nums">
                {auditLogs.length} سجل
              </span>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد قيود مسجلة في السجل بعد.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-slate-200 dark:border-[#143554] text-slate-600 dark:text-cyan-200">
                    <tr>
                      <th className="py-3 px-4 font-bold">رقم الطلب</th>
                      <th className="py-3 px-4 font-bold">التاريخ والوقت</th>
                      <th className="py-3 px-4 font-bold">الموظف</th>
                      <th className="py-3 px-4 font-bold">الإجراء</th>
                      <th className="py-3 px-4 font-bold">المشرف</th>
                      <th className="py-3 px-4 font-bold">التفاصيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]">
                        <td className="py-3 px-4 font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                          {log.requestCode}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {log.actionDate} {log.actionTime}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {log.employeeName} ({log.employeeNumber})
                        </td>
                        <td className="py-3 px-4 font-bold">
                          {log.action === "approved" ? (
                            <span className="text-emerald-700 dark:text-emerald-300">موافقة</span>
                          ) : log.action === "rejected" ? (
                            <span className="text-rose-700 dark:text-rose-300">رفض</span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-300">تقديم طلب</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {log.supervisorName || "—"}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                          <div>{log.summary}</div>
                          {log.decisionNote && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              ملاحظة: {log.decisionNote}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Inline Manager Decision Modal */}
      {decisionModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDecisionModal(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl max-w-md w-full overflow-hidden border border-[#cadce9] dark:border-cyan-500/30 shadow-2xl text-slate-900 dark:text-slate-100"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-5 py-4 text-white flex items-center justify-between border-b-2 ${
                decisionModal.decision === "approved"
                  ? "bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-emerald-400/60"
                  : "bg-gradient-to-l from-rose-900 via-rose-800 to-rose-950 border-rose-400/60"
              }`}
            >
              <h3 className="text-sm sm:text-base font-black">
                {decisionModal.decision === "approved"
                  ? "تأكيد الموافقة على طلب الاستئذان"
                  : "تأكيد رفض طلب الاستئذان"}
              </h3>
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] rounded-xl p-3 text-xs space-y-1">
                <div>
                  <strong>الموظف:</strong> {decisionModal.item.userName} (
                  {decisionModal.item.employeeId})
                </div>
                <div>
                  <strong>التاريخ:</strong> {decisionModal.item.date} ·{" "}
                  <strong>الوقت:</strong> {decisionModal.item.exitTime} –{" "}
                  {decisionModal.item.returnTime}
                </div>
                <div>
                  <strong>السبب:</strong> {decisionModal.item.reason}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  ملاحظة المشرف (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="أضف ملاحظة أو توجيه للموظف..."
                  className="w-full px-3 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionModal(null)}
                  className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0b2540] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={processingDecision}
                  onClick={handleConfirmDecision}
                  className={`px-4 py-2 min-h-[40px] rounded-xl text-white text-xs font-bold disabled:opacity-50 cursor-pointer ${
                    decisionModal.decision === "approved"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {processingDecision
                    ? "جاري التنفيذ..."
                    : decisionModal.decision === "approved"
                    ? "اعتماد الموافقة"
                    : "تأكيد الرفض"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
