import React, { useState, useEffect } from "react";
import {
  AlertTriangle,
  Flame,
  Plus,
  CheckCircle2,
  Clock,
  Filter,
  FileText,
  MapPin,
  Calendar,
  Pencil,
  Trash2,
  Search,
  X,
  RefreshCw,
  AlertOctagon,
  ShieldCheck,
  Check,
  Activity,
  Layers,
  Droplets,
  Wrench,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";

export interface Incident {
  id: string;
  code: string;
  title: string;
  category: "حريق" | "تسرب" | "إصابة" | "مخالفة سلامة" | "عطل فني" | "أمني";
  severity: "حرجة" | "متوسطة" | "منخفضة";
  location: string;
  reporter: string;
  time: string;
  date: string;
  status: "مفتوح" | "قيد المعالجة" | "مغلق";
  actionTaken?: string;
  notes?: string;
  updatedAt?: string;
}

export const IncidentsView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSeverity, setFilterSeverity] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [deletingIncident, setDeletingIncident] = useState<Incident | null>(null);

  // Form fields
  const [formData, setFormData] = useState({
    title: "",
    category: "مخالفة سلامة" as Incident["category"],
    severity: "متوسطة" as Incident["severity"],
    location: "",
    reporter: "إدارة الأمن والسلامة",
    status: "مفتوح" as Incident["status"],
    actionTaken: "",
    notes: "",
  });

  const [notification, setNotification] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Fetch incidents list
  const fetchIncidents = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch("/api/incidents", { cache: "no-store" });
      const data = await res.json();
      if (data.incidents) {
        setIncidents(data.incidents);
      }
    } catch {
      if (!silent) showToast("فشل جلب قائمة البلاغات والحوادث من الخادم.", "error");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents(false);
  }, []);

  useSyncRefresh(
    ["incidents"],
    () => {
      fetchIncidents(true);
    },
    true
  );

  // Open Add Modal
  const handleOpenAdd = () => {
    setFormData({
      title: "",
      category: "مخالفة سلامة",
      severity: "متوسطة",
      location: `مقر ${branding.organizationName}`,
      reporter: user?.name || "مشرف الأمن والسلامة",
      status: "مفتوح",
      actionTaken: "",
      notes: "",
    });
    setShowAddModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (inc: Incident) => {
    setEditingIncident(inc);
    setFormData({
      title: inc.title,
      category: inc.category,
      severity: inc.severity,
      location: inc.location || "",
      reporter: inc.reporter || "",
      status: inc.status,
      actionTaken: inc.actionTaken || "",
      notes: inc.notes || "",
    });
  };

  // Submit Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      showToast("يرجى إدخال عنوان أو وصف البلاغ.", "error");
      return;
    }

    try {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.incident) {
        setIncidents((prev) => [data.incident, ...prev]);
        setShowAddModal(false);
        showToast("تم تسجيل البلاغ وحفظه في النظام بنجاح.");
      } else {
        showToast(data.error || "فشل تسجيل البلاغ.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Submit Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIncident) return;
    if (!formData.title.trim()) {
      showToast("يرجى كتابة عنوان البلاغ.", "error");
      return;
    }

    try {
      const res = await fetch(`/api/incidents/${editingIncident.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.incident) {
        setIncidents((prev) =>
          prev.map((i) => (i.id === editingIncident.id ? data.incident : i))
        );
        setEditingIncident(null);
        showToast("تم تعديل بيانات البلاغ بنجاح.");
      } else {
        showToast(data.error || "فشل تعديل البلاغ.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Confirm Delete
  const handleDeleteConfirm = async () => {
    if (!deletingIncident) return;
    try {
      const res = await fetch(`/api/incidents/${deletingIncident.id}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (res.ok) {
        setIncidents((prev) => prev.filter((i) => i.id !== deletingIncident.id));
        setDeletingIncident(null);
        showToast("تم حذف البلاغ نهائياً من سجل النظام.");
      } else {
        showToast(data.error || "فشل حذف البلاغ.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Quick Status change directly from card
  const handleQuickStatusChange = async (
    inc: Incident,
    newStatus: Incident["status"]
  ) => {
    try {
      const res = await fetch(`/api/incidents/${inc.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok && data.incident) {
        setIncidents((prev) =>
          prev.map((i) => (i.id === inc.id ? data.incident : i))
        );
        showToast(`تم تغيير حالة البلاغ إلى "${newStatus}".`);
      }
    } catch {
      showToast("فشل تحديث حالة البلاغ.", "error");
    }
  };

  // Filtered incidents
  const filteredIncidents = incidents.filter((inc) => {
    const matchesSearch =
      inc.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.location?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.reporter?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.actionTaken?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.notes?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesSeverity =
      filterSeverity === "all" || inc.severity === filterSeverity;

    const matchesStatus =
      filterStatus === "all" || inc.status === filterStatus;

    const matchesCategory =
      filterCategory === "all" || inc.category === filterCategory;

    return matchesSearch && matchesSeverity && matchesStatus && matchesCategory;
  });

  // KPI calculations
  const totalCount = incidents.length;
  const criticalCount = incidents.filter((i) => i.severity === "حرجة").length;
  const inProgressCount = incidents.filter(
    (i) => i.status === "قيد المعالجة"
  ).length;
  const closedCount = incidents.filter((i) => i.status === "مغلق").length;

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-7xl mx-auto w-full bg-[#eef5fa] dark:bg-[#051424] min-h-full text-slate-900 dark:text-slate-100 transition-colors" dir="rtl">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 text-sm font-bold border transition-all ${
            notification.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400"
              : "bg-red-700 text-white border-red-400"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-200 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 p-4 lg:p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-500/15 border border-cyan-400/35 rounded-xl text-cyan-300 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg lg:text-xl font-black text-white">
                سجل البلاغات وحوادث الأمن والسلامة
              </h1>
              <span className="text-xs font-medium text-cyan-300">
                · {branding.organizationName}
              </span>
            </div>
            <p className="text-xs text-cyan-200/90 mt-1">
              توثيق فوري للبلاغات، إدارة الحالات، وتحديث الإجراءات التصحيحية مع دعم كامل للإضافة والتعديل والحذف
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={() => fetchIncidents(false)}
            disabled={isLoading}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/15 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title="تحديث القائمة"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-cyan-300" : ""}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="bg-[#0891b2] hover:bg-[#0284c7] text-white font-black text-xs py-2.5 px-4 rounded-xl shadow-sm flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل بلاغ جديد</span>
          </button>
        </div>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">إجمالي البلاغات</span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{totalCount}</p>
          </div>
          <div className="p-2.5 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 rounded-xl text-[#0891b2] dark:text-cyan-300">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-red-700 dark:text-red-300 block">بلاغات حرجة</span>
            <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1 tabular-nums">{criticalCount}</p>
          </div>
          <div className="p-2.5 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/35 rounded-xl text-red-600 dark:text-red-400">
            <AlertOctagon className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 block">قيد المعالجة</span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{inProgressCount}</p>
          </div>
          <div className="p-2.5 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 rounded-xl text-amber-600 dark:text-amber-400">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">بلاغات مغلقة ومحلولة</span>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">{closedCount}</p>
          </div>
          <div className="p-2.5 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 rounded-xl text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filter Tabs */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          {/* Search bar */}
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث بالرمز، الوصف، الموقع، أو المبلغ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-9 pl-8 py-2 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 transition-all"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Severity & Status filters */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <button
              onClick={() => {
                setFilterSeverity("all");
                setFilterStatus("all");
                setFilterCategory("all");
              }}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterSeverity === "all" && filterStatus === "all" && filterCategory === "all"
                  ? "bg-[#0a2540] dark:bg-cyan-500 text-white dark:text-slate-950 shadow-xs"
                  : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61]"
              }`}
            >
              الكل ({incidents.length})
            </button>
            <button
              onClick={() => setFilterSeverity("حرجة")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                filterSeverity === "حرجة"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/35"
              }`}
            >
              <span>حرجة</span>
              <span className="tabular-nums opacity-85">({criticalCount})</span>
            </button>
            <button
              onClick={() => setFilterSeverity("متوسطة")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterSeverity === "متوسطة"
                  ? "bg-amber-500 text-slate-950 shadow-xs"
                  : "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35"
              }`}
            >
              متوسطة
            </button>
            <button
              onClick={() => setFilterStatus("قيد المعالجة")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterStatus === "قيد المعالجة"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61]"
              }`}
            >
              قيد المعالجة ({inProgressCount})
            </button>
            <button
              onClick={() => setFilterStatus("مغلق")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterStatus === "مغلق"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/35"
              }`}
            >
              مغلق ({closedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-3.5">
        {filteredIncidents.length === 0 ? (
          <div className="bg-white dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-cyan-500/30 p-10 rounded-2xl text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mx-auto border border-cyan-200 dark:border-cyan-400/35">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {incidents.length === 0
                ? "سجل الحوادث والبلاغات فارغ حالياً"
                : "لا توجد بلاغات تطابق معايير البحث والفرز"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              عند رصد أي حادث أمني أو سلامة في الموقع، يمكنك تسجيله وتوثيقه مباشرة من هنا.
            </p>
            <button
              onClick={handleOpenAdd}
              className="text-xs bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold py-2.5 px-5 rounded-xl transition-colors cursor-pointer"
            >
              + تسجيل بلاغ جديد الآن
            </button>
          </div>
        ) : (
          filteredIncidents.map((incident) => {
            const isCritical = incident.severity === "حرجة";
            const isMedium = incident.severity === "متوسطة";

            return (
              <div
                key={incident.id}
                className={`bg-white dark:bg-[#081d33] border rounded-2xl p-4 lg:p-5 shadow-xs space-y-3.5 transition-colors hover:border-[#0891b2]/50 ${
                  isCritical
                    ? "border-red-200 dark:border-red-500/40"
                    : isMedium
                    ? "border-amber-200 dark:border-amber-500/40"
                    : "border-[#cadce9] dark:border-cyan-500/25"
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#163d61] pb-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl border mt-0.5 shrink-0 ${
                        incident.category === "حريق"
                          ? "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border-red-200 dark:border-red-500/35"
                          : incident.category === "تسرب"
                          ? "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-400/35"
                          : incident.category === "عطل فني"
                          ? "bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-200 dark:border-purple-500/35"
                          : "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-500/35"
                      }`}
                    >
                      {incident.category === "حريق" ? (
                        <Flame className="w-5 h-5 text-red-600 dark:text-red-400" />
                      ) : incident.category === "تسرب" ? (
                        <Droplets className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
                      ) : incident.category === "عطل فني" ? (
                        <Wrench className="w-5 h-5 text-purple-600 dark:text-purple-300" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-300" />
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-[#0891b2] dark:text-cyan-300 font-bold">
                          {incident.code}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                          {incident.title}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>{incident.location}</span>
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span dir="ltr">{incident.time}</span>
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{incident.date}</span>
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span>
                          المبلّغ: <strong className="text-slate-800 dark:text-slate-200">{incident.reporter}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status & Actions */}
                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <span
                      className={`text-xs font-bold ${
                        incident.severity === "حرجة"
                          ? "text-red-700 dark:text-red-300"
                          : incident.severity === "متوسطة"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      الخطورة: {incident.severity}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">/</span>
                    <span
                      className={`text-xs font-bold ${
                        incident.status === "قيد المعالجة"
                          ? "text-[#0891b2] dark:text-cyan-300"
                          : incident.status === "مفتوح"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {incident.status}
                    </span>

                    {/* Edit & Delete buttons (Manager Only) */}
                    {isManager && (
                      <div className="flex items-center gap-1.5 mr-2">
                        <button
                          onClick={() => handleOpenEdit(incident)}
                          className="p-1.5 px-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#0891b2] text-slate-700 dark:text-slate-200 hover:text-white rounded-lg border border-[#cadce9] dark:border-[#163d61] transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                          title="تعديل البلاغ"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">تعديل</span>
                        </button>

                        <button
                          onClick={() => setDeletingIncident(incident)}
                          className="p-1.5 px-2.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-600 text-red-700 dark:text-red-300 hover:text-white rounded-lg border border-red-200 dark:border-red-500/35 transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                          title="حذف البلاغ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">حذف</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Taken & Notes */}
                <div className="space-y-2 text-xs">
                  {incident.actionTaken && (
                    <div className="p-3 rounded-xl bg-cyan-50/70 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 text-slate-800 dark:text-slate-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#0891b2] dark:text-cyan-300">الإجراء التصحيحي المتخذ: </strong>
                        {incident.actionTaken}
                      </span>
                    </div>
                  )}

                  {incident.notes && (
                    <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-300 text-xs">
                      <strong className="text-slate-900 dark:text-white">ملاحظات إضافية: </strong>
                      {incident.notes}
                    </div>
                  )}
                </div>

                {/* Quick Status Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-[#163d61] text-xs text-slate-500 dark:text-slate-400">
                  <span>تحديث حالة البلاغ السريع:</span>
                  <div className="flex items-center gap-1.5">
                    {incident.status !== "مفتوح" && (
                      <button
                        onClick={() => handleQuickStatusChange(incident, "مفتوح")}
                        className="px-2.5 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#163d61] font-bold transition-colors cursor-pointer"
                      >
                        إعادة فتح
                      </button>
                    )}
                    {incident.status !== "قيد المعالجة" && (
                      <button
                        onClick={() => handleQuickStatusChange(incident, "قيد المعالجة")}
                        className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 font-bold transition-colors cursor-pointer"
                      >
                        بدء المعالجة
                      </button>
                    )}
                    {incident.status !== "مغلق" && (
                      <button
                        onClick={() => handleQuickStatusChange(incident, "مغلق")}
                        className="px-2.5 py-1 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold transition-colors cursor-pointer"
                      >
                        إغلاق البلاغ بنجاح
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ======================================================== */}
      {/* 1. Modal: Add Incident */}
      {/* ======================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-xl w-full p-5 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 rounded-xl border border-cyan-200 dark:border-cyan-500/30">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">تسجيل بلاغ أو حادث أمني جديد</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    أدخل تفاصيل البلاغ وتصنيفه وموقعه والإجراءات المتخذة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  عنوان أو وصف البلاغ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="مثال: رصد تسرب مياه أو تصاعد دخان في الدور الأول..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">التصنيف</label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value as Incident["category"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="حريق">حريق</option>
                    <option value="تسرب">تسرب</option>
                    <option value="إصابة">إصابة</option>
                    <option value="مخالفة سلامة">مخالفة سلامة</option>
                    <option value="عطل فني">عطل فني</option>
                    <option value="أمني">أمني</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">درجة الخطورة</label>
                  <select
                    value={formData.severity}
                    onChange={(e) =>
                      setFormData({ ...formData, severity: e.target.value as Incident["severity"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="حرجة">حرجة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الحالة الأولية</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as Incident["status"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="مفتوح">مفتوح</option>
                    <option value="قيد المعالجة">قيد المعالجة</option>
                    <option value="مغلق">مغلق</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع بالتفصيل</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="مثال: الدور الأرضي - بهو المراجعين"
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">اسم المبلّغ</label>
                  <input
                    type="text"
                    value={formData.reporter}
                    onChange={(e) => setFormData({ ...formData, reporter: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  الإجراء المتخذ (إن وُجد)
                </label>
                <textarea
                  rows={2}
                  value={formData.actionTaken}
                  onChange={(e) => setFormData({ ...formData, actionTaken: e.target.value })}
                  placeholder="مثال: تم إغلاق المحبس وتوجيه فرقة الصيانة..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">ملاحظات إضافية</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="ملاحظات المتابعة والتوثيق..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-cyan-100" />
                  <span>تسجيل وحفظ البلاغ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. Modal: Edit Incident */}
      {/* ======================================================== */}
      {editingIncident && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-xl w-full p-5 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 rounded-xl border border-cyan-200 dark:border-cyan-500/30">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    تعديل بيانات البلاغ ({editingIncident.code})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    تحديث العنوان أو درجة الخطورة أو الحالة والإجراء التصحيحي
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingIncident(null)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  عنوان أو وصف البلاغ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">التصنيف</label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value as Incident["category"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="حريق">حريق</option>
                    <option value="تسرب">تسرب</option>
                    <option value="إصابة">إصابة</option>
                    <option value="مخالفة سلامة">مخالفة سلامة</option>
                    <option value="عطل فني">عطل فني</option>
                    <option value="أمني">أمني</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">درجة الخطورة</label>
                  <select
                    value={formData.severity}
                    onChange={(e) =>
                      setFormData({ ...formData, severity: e.target.value as Incident["severity"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="حرجة">حرجة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">حالة البلاغ</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as Incident["status"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="مفتوح">مفتوح</option>
                    <option value="قيد المعالجة">قيد المعالجة</option>
                    <option value="مغلق">مغلق</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع بالتفصيل</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">اسم المبلّغ</label>
                  <input
                    type="text"
                    value={formData.reporter}
                    onChange={(e) => setFormData({ ...formData, reporter: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  الإجراء التصحيحي المتخذ
                </label>
                <textarea
                  rows={2}
                  value={formData.actionTaken}
                  onChange={(e) => setFormData({ ...formData, actionTaken: e.target.value })}
                  placeholder="وصف الإجراء أو التدخل الوقائي الذي تم اتخاذه..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">ملاحظات إضافية</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setEditingIncident(null)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-cyan-100" />
                  <span>تحديث وحفظ البلاغ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. Modal: Confirm Delete */}
      {/* ======================================================== */}
      {deletingIncident && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-red-200 dark:border-red-500/35 rounded-2xl max-w-md w-full p-5 lg:p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-100">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 rounded-2xl border border-red-200 dark:border-red-500/30">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">تأكيد حذف البلاغ</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  هل أنت متأكد من رغبتك في حذف هذا البلاغ نهائياً من السجل؟
                </p>
              </div>
            </div>

            <div className="bg-red-50/60 dark:bg-red-500/10 p-3.5 rounded-xl border border-red-200 dark:border-red-500/30 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[#0891b2] dark:text-cyan-300 font-bold">
                  {deletingIncident.code}
                </span>
                <span className="text-red-700 dark:text-red-300 font-bold">{deletingIncident.severity}</span>
              </div>
              <p className="font-bold text-slate-900 dark:text-white">{deletingIncident.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                الموقع: {deletingIncident.location} · الحالة: {deletingIncident.status}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeletingIncident(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
              >
                تراجع وإلغاء
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>نعم، حذف البلاغ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
