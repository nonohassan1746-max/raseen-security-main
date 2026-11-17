import React, { useState, useEffect } from "react";
import {
  AlertTriangle,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  FileText,
  User,
  Calendar,
  Shield,
  Trash2,
  Check,
  X,
  RefreshCw,
  Printer,
  ChevronDown,
  Pencil,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { EmployeeWarning } from "../types";
import { PrintBrandHeader } from "./PrintBrandHeader";
import { useSyncRefresh } from "../utils/syncBus";

export const WarningsView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const [warnings, setWarnings] = useState<EmployeeWarning[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Add / Edit Warning Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingWarning, setEditingWarning] = useState<EmployeeWarning | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [warningType, setWarningType] = useState<
    "إنذار شفهي" | "إنذار كتابي أول" | "إنذار كتابي ثانٍ" | "إنذار نهائي ولفت نظر"
  >("إنذار شفهي");
  const [warningStatus, setWarningStatus] = useState<"نشط" | "منتهي">("نشط");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Print slip state
  const [selectedWarningToPrint, setSelectedWarningToPrint] = useState<EmployeeWarning | null>(null);

  // Toast
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [wrnRes, empRes] = await Promise.all([
        fetch("/api/warnings", { cache: "no-store" }),
        fetch("/api/employees", { cache: "no-store" }),
      ]);
      const wrnData = await wrnRes.json();
      const empData = await empRes.json();

      if (wrnData.warnings) setWarnings(wrnData.warnings);
      if (empData.employees) setEmployees(empData.employees.filter((e: any) => e.status === "active"));
    } catch (e: any) {
      console.error(e);
      if (!silent) showToast("error", "فشل جلب سجل الإنذارات.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useSyncRefresh(
    ["warnings", "employees"],
    () => {
      loadData(true);
    },
    true
  );

  const openCreateModal = () => {
    setEditingWarning(null);
    setSelectedEmployeeId("");
    setWarningType("إنذار شفهي");
    setWarningStatus("نشط");
    setReason("");
    setNotes("");
    setIsAddModalOpen(true);
  };

  const openEditModal = (w: EmployeeWarning) => {
    setEditingWarning(w);
    setSelectedEmployeeId(w.employeeId);
    setWarningType(w.type);
    setWarningStatus((w.status as any) || "نشط");
    setReason(w.reason);
    setNotes(w.notes || "");
    setIsAddModalOpen(true);
  };

  const handleCreateOrUpdateWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!editingWarning && !selectedEmployeeId) || !reason.trim()) {
      showToast("error", "يرجى اختيار الموظف وكتابة سبب الإنذار.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingWarning
        ? `/api/warnings/${encodeURIComponent(editingWarning.id)}`
        : "/api/warnings";
      const method = editingWarning ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(
          editingWarning
            ? {
                type: warningType,
                reason: reason.trim(),
                notes: notes.trim(),
                status: warningStatus,
              }
            : {
                employeeId: selectedEmployeeId,
                type: warningType,
                reason: reason.trim(),
                notes: notes.trim(),
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast(
        "success",
        editingWarning
          ? "تم تعديل الإنذار الرسمي ومزامنته مع جميع الأجهزة."
          : "تم إصدار الإنذار الرسمي وتوثيقه في ملف الموظف."
      );
      setIsAddModalOpen(false);
      setEditingWarning(null);
      setReason("");
      setNotes("");
      loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ الإنذار.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/warnings/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setConfirmDeleteId(null);
      showToast("success", "تم حذف الإنذار بنجاح.");
      loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل الحذف.");
    }
  };

  const filteredWarnings = warnings.filter((w) => {
    const matchesSearch =
      w.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.employeeNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      w.reason.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = filterType === "all" || w.type === filterType;
    const matchesStatus = filterStatus === "all" || w.status === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto font-sans text-slate-900 dark:text-slate-100 bg-[#eef5fa] dark:bg-[#051424] min-h-full transition-colors">
      <PrintBrandHeader
        reportTitle={
          selectedWarningToPrint
            ? `إشعار ${selectedWarningToPrint.type} — ${selectedWarningToPrint.employeeName}`
            : "سجل الإنذارات الرسمية والمساءلة"
        }
        reportSubtitle={
          selectedWarningToPrint
            ? `الرمز المرجعي: ${selectedWarningToPrint.code} · الرقم الوظيفي: ${selectedWarningToPrint.employeeNumber} · تاريخ الصدور: ${selectedWarningToPrint.date}`
            : `${branding.organizationName}${branding.departmentName ? ` · ${branding.departmentName}` : ""}`
        }
      />
      {selectedWarningToPrint && (
        <div className="hidden print:block bg-white border border-slate-300 rounded-2xl p-6 space-y-4 text-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-base font-black">{selectedWarningToPrint.employeeName}</h3>
              <p className="text-xs text-slate-600 font-mono">الرقم الوظيفي: {selectedWarningToPrint.employeeNumber}</p>
            </div>
            <span className="px-3 py-1 rounded-lg text-xs font-bold border border-slate-300">
              {selectedWarningToPrint.type}
            </span>
          </div>
          <div className="text-xs space-y-2 leading-relaxed">
            <p className="font-bold">سبب الإنذار والمساءلة:</p>
            <p>{selectedWarningToPrint.reason}</p>
            {selectedWarningToPrint.notes && (
              <p className="pt-2 border-t border-slate-200 font-semibold">
                توجيه الإدارة: {selectedWarningToPrint.notes}
              </p>
            )}
          </div>
        </div>
      )}
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl shadow-xl border text-sm font-semibold transition-all print:hidden ${
            toast.type === "success"
              ? "bg-white dark:bg-[#081d33] border-cyan-300 dark:border-cyan-500/40 text-[#0891b2] dark:text-cyan-200"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 brand-accent-text" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 rounded-2xl p-5 md:p-6 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-white tracking-wide flex flex-wrap items-center gap-2">
                <span>إدارة الإنذارات الرسمية والمساءلة</span>
                <span className="text-xs font-semibold text-cyan-200">· {branding.organizationName}</span>
              </h1>
              <p className="text-xs text-cyan-200/90">
                توثيق الإنذارات الشفهية والكتابية والنهائية الصادرة من الإدارة وتأثيرها في ملف الموظف
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => loadData(false)}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white/10 border border-white/15 hover:bg-white/20 text-cyan-100 hover:text-white transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {isManager && (
            <button
              onClick={openCreateModal}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl brand-primary-btn font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إصدار إنذار جديد</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">إجمالي الإنذارات</span>
          <span className="text-2xl font-black text-[#0a2540] dark:text-white font-mono tabular-nums">{warnings.length}</span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold block mb-1">إنذارات شفهية</span>
          <span className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">
            {warnings.filter((w) => w.type === "إنذار شفهي").length}
          </span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold block mb-1">إنذارات كتابية ونهائية</span>
          <span className="text-2xl font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
            {warnings.filter((w) => w.type.includes("كتابي") || w.type.includes("نهائي")).length}
          </span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-semibold block mb-1">حالة السريان النشط</span>
          <span className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
            {warnings.filter((w) => w.status === "نشط").length}
          </span>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3 rounded-2xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث بالموظف، الرقم الوظيفي، أو السبب..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl pr-9 pl-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          >
            <option value="all">كافة أنواع الإنذارات</option>
            <option value="إنذار شفهي">إنذار شفهي</option>
            <option value="إنذار كتابي أول">إنذار كتابي أول</option>
            <option value="إنذار كتابي ثانٍ">إنذار كتابي ثانٍ</option>
            <option value="إنذار نهائي ولفت نظر">إنذار نهائي ولفت نظر</option>
          </select>
        </div>
      </div>

      {/* Warnings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredWarnings.length === 0 ? (
          <div className="col-span-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center text-slate-500 dark:text-slate-400 shadow-xs">
            لا توجد إنذارات مسجلة تطابق البحث.
          </div>
        ) : (
          filteredWarnings.map((w) => (
            <div
              key={w.id}
              className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-3.5 relative overflow-hidden"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold text-[#0891b2] dark:text-cyan-300 px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30">
                    {w.code}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">{w.employeeName}</h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">{w.employeeNumber}</span>
                </div>

                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    w.type.includes("نهائي")
                      ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                      : w.type.includes("كتابي")
                      ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                      : "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                  }`}
                >
                  {w.type}
                </span>
              </div>

              {/* Reason */}
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] text-xs space-y-1">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">سبب الإنذار والمساءلة:</span>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{w.reason}</p>
                {w.notes && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300 pt-1.5 border-t border-[#cadce9] dark:border-[#163d61] font-medium">
                    توجيه الإدارة: {w.notes}
                  </p>
                )}
              </div>

              {/* Footer info */}
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                  <span>تاريخ الصدور: <span className="font-mono tabular-nums">{w.date}</span></span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setSelectedWarningToPrint(w);
                      setTimeout(() => window.print(), 300);
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 cursor-pointer"
                    title="طباعة إشعار الإنذار"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>

                  {isManager && confirmDeleteId === w.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleDelete(w.id)}
                        className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        تأكيد الحذف
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-white text-[10px] font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : isManager ? (
                    <>
                      <button
                        onClick={() => openEditModal(w)}
                        className="p-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                        title="تعديل الإنذار"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(w.id)}
                        className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 cursor-pointer"
                        title="حذف الإنذار"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add / Edit Warning Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="brand-header-bg px-6 py-4 flex items-center justify-between border-b border-cyan-400/35 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-cyan-300" />
                <h3 className="text-base font-bold">
                  {editingWarning ? `تعديل الإنذار (${editingWarning.code})` : "إصدار إنذار رسمي لموظف"}
                </h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrUpdateWarning} className="p-6 space-y-3.5 text-xs">
              {!editingWarning ? (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">الموظف المعني بالإنذار:</label>
                  <select
                    required
                    value={selectedEmployeeId}
                    onChange={(e) => setSelectedEmployeeId(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="">-- اختر الموظف --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-bold text-slate-800 dark:text-slate-200">
                  الموظف: {editingWarning.employeeName} ({editingWarning.employeeNumber})
                </div>
              )}

              <div className={editingWarning ? "grid grid-cols-2 gap-3" : ""}>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">نوع ودرجة الإنذار:</label>
                  <select
                    value={warningType}
                    onChange={(e) => setWarningType(e.target.value as any)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="إنذار شفهي">إنذار شفهي</option>
                    <option value="إنذار كتابي أول">إنذار كتابي أول</option>
                    <option value="إنذار كتابي ثانٍ">إنذار كتابي ثانٍ</option>
                    <option value="إنذار نهائي ولفت نظر">إنذار نهائي ولفت نظر</option>
                  </select>
                </div>
                {editingWarning && (
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">حالة الإنذار:</label>
                    <select
                      value={warningStatus}
                      onChange={(e) => setWarningStatus(e.target.value as any)}
                      className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    >
                      <option value="نشط">نشط</option>
                      <option value="منتهي">منتهي</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">أسباب ومبررات الإنذار:</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="بيان أسباب الإنذار ومخالفة التعليمات واللوائح..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">التوجيه الإداري للموظف:</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مثال: التنبيه بتفادي التكرار والالتزام التام بجدول الورديات..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="pt-2 border-t border-[#cadce9] dark:border-[#163d61] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl brand-primary-btn font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {submitting
                      ? "جاري الحفظ..."
                      : editingWarning
                      ? "حفظ تعديلات الإنذار"
                      : "اعتماد وإصدار الإنذار"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
