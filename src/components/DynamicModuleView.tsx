import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  Database,
  Download,
  FileText,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  DynamicFieldDefinition,
  DynamicModuleDefinition,
  DynamicModuleIcon,
  DynamicModuleRecord,
  DynamicRole,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { isPrimaryManagerUser } from "../utils/permissions";
import { useSyncRefresh } from "../utils/syncBus";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";

interface DynamicModuleViewProps {
  module: DynamicModuleDefinition;
  onBack?: () => void;
}

interface EmployeeOption {
  id: string;
  name: string;
  employeeId: string;
}

export function getDynamicModuleLucideIcon(
  iconName: DynamicModuleIcon | undefined
): React.ElementType {
  switch (iconName) {
    case "ClipboardList":
      return ClipboardList;
    case "FileText":
      return FileText;
    case "Shield":
      return Shield;
    case "CheckSquare":
      return CheckSquare;
    case "Database":
      return Database;
    case "AlertTriangle":
      return AlertTriangle;
    case "Users":
      return Users;
    case "Clock":
      return Clock;
    case "FolderPlus":
      return FolderPlus;
    default:
      return Layers;
  }
}

export function renderDynamicModuleIcon(
  iconName: DynamicModuleIcon | undefined,
  className = "w-5 h-5"
): React.ReactNode {
  const IconComp = getDynamicModuleLucideIcon(iconName);
  return <IconComp className={className} />;
}

export const DynamicModuleView: React.FC<DynamicModuleViewProps> = ({ module, onBack }) => {
  const { user } = useAuth();
  const [records, setRecords] = useState<DynamicModuleRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DynamicModuleRecord | null>(null);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<DynamicModuleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const callerRole: DynamicRole =
    user?.role === "owner" ? "owner" : user?.role === "manager" ? "manager" : "employee";
  const isPrimaryMgr = isPrimaryManagerUser(user);
  const roleBlockedByPrimary =
    callerRole === "manager" && Boolean(module.permissions.primaryManagerOnly) && !isPrimaryMgr;

  const canCreate =
    !roleBlockedByPrimary && (module.permissions.allowCreateRoles || []).includes(callerRole);
  const canEditRole =
    !roleBlockedByPrimary && (module.permissions.allowEditRoles || []).includes(callerRole);
  const canDeleteRole =
    !roleBlockedByPrimary && (module.permissions.allowDeleteRoles || []).includes(callerRole);

  const canModifyRecord = (rec: DynamicModuleRecord, mode: "edit" | "delete"): boolean => {
    const allowed = mode === "edit" ? canEditRole : canDeleteRole;
    if (!allowed) return false;
    if (callerRole === "employee" && module.permissions.employeeScope === "own_records") {
      return rec.createdByUserId === user?.id;
    }
    return true;
  };

  const hasEmployeeField = useMemo(
    () => module.fields.some((f) => f.type === "employee_select"),
    [module.fields]
  );

  const fetchRecords = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetch(`/api/dynamic-modules/${encodeURIComponent(module.id)}/records`, {
          cache: "no-store",
        });
        const data = await safeReadJson<any>(res, {});
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: extractApiErrorMessage(res, data, "تعذر تحميل سجلات القسم."),
          });
          setRecords([]);
          return;
        }
        setRecords(Array.isArray(data.records) ? data.records : []);
      } catch {
        setFeedback({ type: "error", text: "تعذر الاتصال بالخادم لتحديث السجلات." });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [module.id]
  );

  const fetchEmployeesIfNeeded = useCallback(async () => {
    if (!hasEmployeeField) return;
    try {
      const res = await fetch("/api/employees", { cache: "no-store" });
      if (!res.ok) return;
      const data = await safeReadJson<any>(res, {});
      const list = Array.isArray(data.employees)
        ? data.employees
        : Array.isArray(data.users)
        ? data.users
        : [];
      setEmployees(
        list
          .filter((u: any) => !u.isArchived && u.role !== "owner")
          .map((u: any) => ({
            id: u.id,
            name: u.name,
            employeeId: u.employeeId || "",
          }))
      );
    } catch {
      // ignore employee lookup failure
    }
  }, [hasEmployeeField]);

  useEffect(() => {
    void fetchRecords(false);
    void fetchEmployeesIfNeeded();
  }, [fetchRecords, fetchEmployeesIfNeeded]);

  useSyncRefresh(
    ["dynamic_modules", "*"],
    () => {
      void fetchRecords(true);
    },
    true
  );

  const sortedFields = useMemo(
    () => [...(module.fields || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [module.fields]
  );

  const tableFields = useMemo(
    () => sortedFields.filter((f) => f.showInTable !== false),
    [sortedFields]
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((rec) => {
      if (rec.code.toLowerCase().includes(q)) return true;
      if (rec.createdByName.toLowerCase().includes(q)) return true;
      return sortedFields.some((f) => {
        const val = rec.values?.[f.key];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      });
    });
  }, [records, search, sortedFields]);

  const buildInitialFormValues = (rec?: DynamicModuleRecord | null) => {
    const init: Record<string, any> = {};
    for (const f of sortedFields) {
      if (rec && rec.values && rec.values[f.key] !== undefined) {
        init[f.key] = rec.values[f.key];
      } else if (f.type === "boolean") {
        init[f.key] = false;
      } else if (f.type === "date") {
        init[f.key] = new Date().toISOString().slice(0, 10);
      } else {
        init[f.key] = "";
      }
    }
    return init;
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormValues(buildInitialFormValues(null));
    setFeedback(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: DynamicModuleRecord) => {
    setEditingRecord(rec);
    setFormValues(buildInitialFormValues(rec));
    setFeedback(null);
    setModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const endpoint = editingRecord
        ? `/api/dynamic-modules/${encodeURIComponent(module.id)}/records/${encodeURIComponent(
            editingRecord.id
          )}`
        : `/api/dynamic-modules/${encodeURIComponent(module.id)}/records`;
      const method = editingRecord ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: formValues }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: extractApiErrorMessage(res, data, "تعذر حفظ السجل."),
        });
        return;
      }

      setModalOpen(false);
      setFeedback({
        type: "success",
        text: data.message || (editingRecord ? "تم تحديث السجل بنجاح." : "تم إضافة السجل بنجاح."),
      });
      await fetchRecords(true);
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء الاتصال بالخادم." });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(module.id)}/records/${encodeURIComponent(
          deleteTarget.id
        )}`,
        { method: "DELETE" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: extractApiErrorMessage(res, data, "تعذر حذف السجل."),
        });
        return;
      }
      setDeleteTarget(null);
      setFeedback({ type: "success", text: data.message || "تم حذف السجل بنجاح." });
      await fetchRecords(true);
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم." });
    } finally {
      setDeleting(false);
    }
  };

  const formatCellDisplay = (field: DynamicFieldDefinition, raw: any): string => {
    if (raw === null || raw === undefined || raw === "") return "—";
    if (field.type === "boolean") return raw ? "نعم" : "لا";
    return String(raw);
  };

  const handleExportCsv = () => {
    const header = ["الرمز", ...sortedFields.map((f) => f.label), "أنشئ بواسطة", "التاريخ"];
    const rows = filteredRecords.map((rec) => [
      rec.code,
      ...sortedFields.map((f) => formatCellDisplay(f, rec.values?.[f.key]).replace(/"/g, '""')),
      rec.createdByName,
      rec.createdAt.slice(0, 16).replace("T", " "),
    ]);
    const csv =
      "\uFEFF" +
      [header.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `raseen-${module.slug || module.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div dir="rtl" className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header Card */}
      <header className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#0a2540] text-cyan-300 border border-cyan-500/35 flex items-center justify-center shrink-0">
            {renderDynamicModuleIcon(module.icon, "w-5 h-5")}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
              <span>قسم ديناميكي متزامن</span>
              <span className="text-slate-400">•</span>
              <span className="font-mono tabular-nums">{records.length} سجل محفوظ</span>
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white">
              {module.title}
            </h1>
            {module.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {module.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fetchRecords(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0891b2] ${refreshing ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>تصدير CSV</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة سجل جديد</span>
            </button>
          )}
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Records Card */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في السجلات أو اسم المدخل أو الرمز..."
              className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
            />
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            عرض {filteredRecords.length} من أصل {records.length} سجل
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">جاري تحميل السجلات...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
            <p>لا توجد سجلات مضافة في هذا القسم حتى الآن.</p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة أول سجل</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 font-bold">الرمز</th>
                    {tableFields.map((field) => (
                      <th key={field.id} className="py-2.5 px-3 font-bold">
                        {field.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-bold">بواسطة</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ</th>
                    {(canEditRole || canDeleteRole) && (
                      <th className="py-2.5 px-3 font-bold text-center">إجراءات</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredRecords.map((rec) => {
                    const allowEdit = canModifyRecord(rec, "edit");
                    const allowDelete = canModifyRecord(rec, "delete");
                    return (
                      <tr key={rec.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                          {rec.code}
                        </td>
                        {tableFields.map((field) => (
                          <td key={field.id} className="py-2.5 px-3 text-slate-800 dark:text-slate-100">
                            {formatCellDisplay(field, rec.values?.[field.key])}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {rec.createdByName}
                        </td>
                        <td
                          className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400"
                          dir="ltr"
                        >
                          {rec.createdAt.slice(0, 16).replace("T", " ")}
                        </td>
                        {(canEditRole || canDeleteRole) && (
                          <td className="py-2.5 px-3 whitespace-nowrap text-center">
                            <div className="inline-flex items-center gap-1">
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rec)}
                                  title="تعديل"
                                  className="p-1.5 rounded-lg hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(rec)}
                                  title="حذف"
                                  className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#143554]">
              {filteredRecords.map((rec) => {
                const allowEdit = canModifyRecord(rec, "edit");
                const allowDelete = canModifyRecord(rec, "delete");
                return (
                  <div key={rec.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                        {rec.code}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                        {rec.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 bg-[#f7fbfe] dark:bg-[#06182c] p-3 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                      {sortedFields.map((field) => (
                        <div key={field.id} className="flex items-start justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400 font-semibold">
                            {field.label}:
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white text-left">
                            {formatCellDisplay(field, rec.values?.[field.key])}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500">بواسطة: {rec.createdByName}</span>
                      <div className="flex items-center gap-1.5">
                        {allowEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>
                        )}
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Record Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between shrink-0">
              <div className="font-black flex items-center gap-2 text-sm">
                {renderDynamicModuleIcon(module.icon, "w-4 h-4 text-cyan-300")}
                <span>{editingRecord ? `تعديل السجل [${editingRecord.code}]` : `إضافة سجل جديد — ${module.title}`}</span>
              </div>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="p-4 space-y-3 overflow-y-auto">
              {sortedFields.map((field) => {
                const val = formValues[field.key];
                return (
                  <div key={field.id}>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {field.label}
                      {field.required && <span className="text-rose-500 mr-1">*</span>}
                    </label>

                    {field.type === "textarea" ? (
                      <textarea
                        rows={3}
                        required={field.required}
                        placeholder={field.placeholder || ""}
                        value={val ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    ) : field.type === "select" ? (
                      <select
                        required={field.required}
                        value={val ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      >
                        <option value="">-- اختر --</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === "employee_select" ? (
                      <select
                        required={field.required}
                        value={val ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      >
                        <option value="">-- اختر الموظف --</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.name}>
                            {emp.name} {emp.employeeId ? `(${emp.employeeId})` : ""}
                          </option>
                        ))}
                      </select>
                    ) : field.type === "boolean" ? (
                      <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.key]: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#0891b2]"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {val ? "نعم / مطبق" : "لا / غير مطبق"}
                        </span>
                      </label>
                    ) : (
                      <input
                        type={
                          field.type === "number"
                            ? "number"
                            : field.type === "date"
                            ? "date"
                            : field.type === "time"
                            ? "time"
                            : "text"
                        }
                        dir={
                          field.type === "number" || field.type === "date" || field.type === "time"
                            ? "ltr"
                            : "rtl"
                        }
                        required={field.required}
                        placeholder={field.placeholder || ""}
                        value={val ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? "جاري الحفظ..." : editingRecord ? "حفظ التعديلات" : "إضافة وحفظ في قاعدة البيانات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف السجل [{deleteTarget.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف هذا السجل نهائياً من قسم <strong>"{module.title}"</strong>؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteRecord}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {deleting ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
