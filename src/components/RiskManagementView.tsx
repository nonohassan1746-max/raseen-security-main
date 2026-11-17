import React, { useState, useEffect } from "react";
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  TrendingDown,
  Plus,
  Search,
  Pencil,
  Trash2,
  Filter,
  RefreshCw,
  X,
  MapPin,
  UserCheck,
  Calendar,
  Layers,
  Activity,
  AlertOctagon,
  Check,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";

export interface SafetyRisk {
  id: string;
  hazard: string;
  category: string;
  probability: "منخفضة" | "متوسطة" | "عالية" | "عالية جداً";
  impact: "منخفضة" | "متوسطة" | "عالية" | "عالية جداً";
  level: "منخفض" | "متوسط" | "مرتفع" | "حرج";
  controls: string;
  status: "تحت السيطرة" | "ملتزم" | "قيد المعالجة" | "يحتاج إجراء عاجل";
  location: string;
  responsiblePerson: string;
  lastReviewDate: string;
  updatedAt?: string;
}

export const RiskManagementView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const [risks, setRisks] = useState<SafetyRisk[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterLevel, setFilterLevel] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRisk, setEditingRisk] = useState<SafetyRisk | null>(null);
  const [deletingRisk, setDeletingRisk] = useState<SafetyRisk | null>(null);

  // Form fields
  const [formData, setFormData] = useState({
    hazard: "",
    category: "كهربائي",
    probability: "متوسطة" as SafetyRisk["probability"],
    impact: "متوسطة" as SafetyRisk["impact"],
    level: "متوسط" as SafetyRisk["level"],
    controls: "",
    status: "ملتزم" as SafetyRisk["status"],
    location: "مبنى الفرع الرئيسي بجدة",
    responsiblePerson: "مشرف الأمن والسلامة",
    lastReviewDate: new Date().toISOString().slice(0, 10),
  });

  const [notification, setNotification] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Fetch risks list from server
  const fetchRisks = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch("/api/risks", { cache: "no-store" });
      const data = await res.json();
      if (data.risks) {
        setRisks(data.risks);
      }
    } catch {
      if (!silent) showToast("فشل جلب قائمة المخاطر من الخادم.", "error");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRisks(false);
  }, []);

  useSyncRefresh(
    ["risks"],
    () => {
      fetchRisks(true);
    },
    true
  );

  // Helper to suggest risk level based on probability & impact
  const autoCalculateLevel = (
    prob: SafetyRisk["probability"],
    imp: SafetyRisk["impact"]
  ): SafetyRisk["level"] => {
    if (prob === "عالية جداً" && imp === "عالية جداً") return "حرج";
    if (prob === "عالية جداً" || imp === "عالية جداً") return "مرتفع";
    if (prob === "عالية" && imp === "عالية") return "مرتفع";
    if (prob === "منخفضة" && imp === "منخفضة") return "منخفض";
    return "متوسط";
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setFormData({
      hazard: "",
      category: "كهربائي",
      probability: "متوسطة",
      impact: "متوسطة",
      level: "متوسط",
      controls: "",
      status: "ملتزم",
      location: `مقر ${branding.organizationName}`,
      responsiblePerson: "مشرف الأمن والسلامة",
      lastReviewDate: new Date().toISOString().slice(0, 10),
    });
    setShowAddModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (risk: SafetyRisk) => {
    setEditingRisk(risk);
    setFormData({
      hazard: risk.hazard,
      category: risk.category || "عام",
      probability: risk.probability,
      impact: risk.impact,
      level: risk.level,
      controls: risk.controls,
      status: risk.status,
      location: risk.location || "",
      responsiblePerson: risk.responsiblePerson || "",
      lastReviewDate: risk.lastReviewDate || new Date().toISOString().slice(0, 10),
    });
  };

  // Submit Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.hazard.trim()) {
      showToast("يرجى كتابة وصف الخطر أو مصدر التهديد.", "error");
      return;
    }

    try {
      const res = await fetch("/api/risks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.risk) {
        setRisks((prev) => [data.risk, ...prev]);
        setShowAddModal(false);
        showToast("تمت إضافة الخطر الجديد إلى المصفوفة بنجاح.");
      } else {
        showToast(data.error || "فشل إضافة الخطر.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Submit Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRisk) return;
    if (!formData.hazard.trim()) {
      showToast("يرجى كتابة وصف الخطر.", "error");
      return;
    }

    try {
      const res = await fetch(`/api/risks/${editingRisk.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.risk) {
        setRisks((prev) =>
          prev.map((r) => (r.id === editingRisk.id ? data.risk : r))
        );
        setEditingRisk(null);
        showToast("تم تعديل بيانات وتقييم الخطر بنجاح.");
      } else {
        showToast(data.error || "فشل تعديل الخطر.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Confirm Delete
  const handleDeleteConfirm = async () => {
    if (!deletingRisk) return;
    try {
      const res = await fetch(`/api/risks/${deletingRisk.id}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (res.ok) {
        setRisks((prev) => prev.filter((r) => r.id !== deletingRisk.id));
        setDeletingRisk(null);
        showToast("تم حذف الخطر من مصفوفة المخاطر بنجاح.");
      } else {
        showToast(data.error || "فشل حذف الخطر.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Filtered risks
  const filteredRisks = risks.filter((item) => {
    const matchesSearch =
      item.hazard.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.controls.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.location?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.responsiblePerson?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesLevel =
      filterLevel === "all" ||
      (filterLevel === "high_critical" &&
        (item.level === "مرتفع" || item.level === "حرج")) ||
      item.level === filterLevel;

    const matchesStatus =
      filterStatus === "all" || item.status === filterStatus;

    return matchesSearch && matchesLevel && matchesStatus;
  });

  // KPI Calculations
  const totalCount = risks.length;
  const criticalAndHighCount = risks.filter(
    (r) => r.level === "مرتفع" || r.level === "حرج"
  ).length;
  const inProgressCount = risks.filter(
    (r) => r.status === "قيد المعالجة" || r.status === "يحتاج إجراء عاجل"
  ).length;
  const controlledCount = risks.filter(
    (r) => r.status === "تحت السيطرة" || r.status === "ملتزم"
  ).length;
  const complianceRate =
    totalCount > 0 ? Math.round((controlledCount / totalCount) * 100) : 100;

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
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg lg:text-xl font-black text-white">
                سجل ومصفوفة إدارة المخاطر المهنية
              </h1>
              <span className="text-xs font-medium text-cyan-300">
                · {branding.organizationName}
              </span>
            </div>
            <p className="text-xs text-cyan-200/90 mt-1">
              تحديد وتحليل مسببات الخطر، تقييم الاحتمالية والأثر، والتحكم بالضوابط الوقائية لحماية الأرواح والمبنى
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={() => fetchRisks(false)}
            disabled={isLoading}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/15 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-cyan-300" : ""}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          {isManager ? (
            <button
              onClick={handleOpenAdd}
              className="brand-primary-btn font-black text-xs py-2.5 px-4 rounded-xl shadow-sm flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة خطر جديد</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-xs text-cyan-100 font-semibold">
              <ShieldCheck className="w-4 h-4 text-cyan-300" />
              <span>استعراض مصفوفة المخاطر فقط (للمدير حق التعديل)</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">إجمالي المخاطر المسجلة</span>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{totalCount}</p>
          </div>
          <div className="p-2.5 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 rounded-xl text-[#0891b2] dark:text-cyan-300">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        {/* High/Critical */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-red-700 dark:text-red-300 block">مخاطر مرتفعة / حرجة</span>
            <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1 tabular-nums">{criticalAndHighCount}</p>
          </div>
          <div className="p-2.5 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/35 rounded-xl text-red-600 dark:text-red-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* Controlled / Compliance */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">نسبة الالتزام بالضوابط</span>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">{complianceRate}%</p>
          </div>
          <div className="p-2.5 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 rounded-xl text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* In Progress */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 block">قيد المعالجة والإجراء</span>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{inProgressCount}</p>
          </div>
          <div className="p-2.5 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 rounded-xl text-amber-600 dark:text-amber-400">
            <Activity className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          {/* Search bar */}
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث بوصف الخطر، الموقع، أو الضابط..."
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

          {/* Level Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <button
              onClick={() => {
                setFilterLevel("all");
                setFilterStatus("all");
              }}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterLevel === "all" && filterStatus === "all"
                  ? "bg-[#0a2540] dark:bg-cyan-500 text-white dark:text-slate-950 shadow-xs"
                  : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61]"
              }`}
            >
              الكل ({risks.length})
            </button>
            <button
              onClick={() => setFilterLevel("high_critical")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                filterLevel === "high_critical"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/35"
              }`}
            >
              <span>مرتفع / حرج</span>
              <span className="tabular-nums opacity-85">({criticalAndHighCount})</span>
            </button>
            <button
              onClick={() => setFilterLevel("متوسط")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterLevel === "متوسط"
                  ? "bg-amber-500 text-slate-950 shadow-xs"
                  : "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35"
              }`}
            >
              متوسط
            </button>
            <button
              onClick={() => setFilterLevel("منخفض")}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                filterLevel === "منخفض"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/35"
              }`}
            >
              منخفض
            </button>
          </div>
        </div>
      </div>

      {/* Risks List */}
      <div className="space-y-3.5">
        {filteredRisks.length === 0 ? (
          <div className="bg-white dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-cyan-500/30 p-10 rounded-2xl text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mx-auto border border-cyan-200 dark:border-cyan-400/35">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {risks.length === 0
                ? "مصفوفة المخاطر المهنية فارغة حالياً"
                : "لا توجد مخاطر مسجلة تطابق معايير البحث والفرز"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              أضف المخاطر المحتملة في الموقع مع الضوابط الوقائية لمتابعة جاهزية السلامة.
            </p>
            {isManager && (
              <button
                onClick={handleOpenAdd}
                className="text-xs bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold py-2.5 px-5 rounded-xl transition-colors cursor-pointer"
              >
                + إضافة أول خطر للمصفوفة
              </button>
            )}
          </div>
        ) : (
          filteredRisks.map((risk) => {
            const isCriticalOrHigh =
              risk.level === "مرتفع" || risk.level === "حرج";
            const isMedium = risk.level === "متوسط";

            return (
              <div
                key={risk.id}
                className={`bg-white dark:bg-[#081d33] border rounded-2xl p-4 lg:p-5 shadow-xs space-y-3.5 hover:border-[#0891b2]/50 transition-colors ${
                  isCriticalOrHigh
                    ? "border-red-200 dark:border-red-500/40"
                    : isMedium
                    ? "border-amber-200 dark:border-amber-500/40"
                    : "border-[#cadce9] dark:border-cyan-500/25"
                }`}
              >
                {/* Top Row: Title, Metadata, and Action Buttons */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#163d61] pb-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl border mt-0.5 shrink-0 ${
                        risk.level === "حرج" || risk.level === "مرتفع"
                          ? "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border-red-200 dark:border-red-500/35"
                          : risk.level === "متوسط"
                          ? "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-500/35"
                          : "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-400/35"
                      }`}
                    >
                      {risk.level === "حرج" ? (
                        <AlertOctagon className="w-5 h-5" />
                      ) : isCriticalOrHigh ? (
                        <AlertTriangle className="w-5 h-5" />
                      ) : (
                        <ShieldAlert className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm lg:text-base font-black text-slate-900 dark:text-white">
                          {risk.hazard}
                        </h2>
                        {risk.category && (
                          <span className="text-xs font-bold text-[#0891b2] dark:text-cyan-300">
                            · {risk.category}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {risk.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                            <span>{risk.location}</span>
                          </span>
                        )}
                        {risk.responsiblePerson && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                              <span>المسؤول: {risk.responsiblePerson}</span>
                            </span>
                          </>
                        )}
                        {risk.lastReviewDate && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="flex items-center gap-1 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>آخر مراجعة: {risk.lastReviewDate}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Level & Status + Action Buttons */}
                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <span
                      className={`text-xs font-bold ${
                        risk.level === "حرج" || risk.level === "مرتفع"
                          ? "text-red-700 dark:text-red-300"
                          : risk.level === "متوسط"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      المستوى: {risk.level}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">/</span>
                    <span
                      className={`text-xs font-bold ${
                        risk.status === "تحت السيطرة" || risk.status === "ملتزم"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : risk.status === "قيد المعالجة"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-red-700 dark:text-red-300"
                      }`}
                    >
                      {risk.status}
                    </span>

                    {/* Edit & Delete buttons (Manager Only) */}
                    {isManager && (
                      <div className="flex items-center gap-1.5 mr-2">
                        <button
                          onClick={() => handleOpenEdit(risk)}
                          className="p-1.5 px-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#0891b2] text-slate-700 dark:text-slate-200 hover:text-white rounded-lg border border-[#cadce9] dark:border-[#163d61] transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                          title="تعديل بيانات الخطر"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">تعديل</span>
                        </button>

                        <button
                          onClick={() => setDeletingRisk(risk)}
                          className="p-1.5 px-2.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-600 text-red-700 dark:text-red-300 hover:text-white rounded-lg border border-red-200 dark:border-red-500/35 transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                          title="حذف الخطر من المصفوفة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">حذف</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Details Grid: Probability, Impact, Controls */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {/* Probability */}
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 block text-xs">احتمالية الحدوث:</span>
                    <p
                      className={`font-bold text-sm ${
                        risk.probability === "عالية جداً" || risk.probability === "عالية"
                          ? "text-red-700 dark:text-red-300"
                          : risk.probability === "متوسطة"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {risk.probability}
                    </p>
                  </div>

                  {/* Impact */}
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 block text-xs">شدة الأثر والضرر:</span>
                    <p
                      className={`font-bold text-sm ${
                        risk.impact === "عالية جداً" || risk.impact === "عالية"
                          ? "text-red-700 dark:text-red-300"
                          : risk.impact === "متوسطة"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {risk.impact}
                    </p>
                  </div>

                  {/* Controls */}
                  <div className="bg-cyan-50/70 dark:bg-cyan-500/10 p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-500/30 space-y-1">
                    <span className="text-[#0891b2] dark:text-cyan-300 block text-xs font-bold">
                      الضوابط الوقائية وإجراءات التحكم:
                    </span>
                    <p className="text-slate-800 dark:text-slate-200 text-xs leading-relaxed font-medium">
                      {risk.controls}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ======================================================== */}
      {/* 1. Modal: Add Risk */}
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
                  <h3 className="text-base font-black text-slate-900 dark:text-white">إضافة خطر جديد إلى المصفوفة</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    أدخل تفاصيل الخطر المحتمل، ومستوى التقييم والضوابط المتبعة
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
              {/* Hazard Description */}
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  وصف مصدر الخطر أو التهديد <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={formData.hazard}
                  onChange={(e) => setFormData({ ...formData, hazard: e.target.value })}
                  placeholder="مثال: مخاطر التماس الكهربائي في غرف السيرفرات والمحولات..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {/* Category & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">تصنيف الخطر</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="كهربائي">كهربائي</option>
                    <option value="حرائق واشتعال">حرائق واشتعال</option>
                    <option value="تشغيلي ومسارات">تشغيلي ومسارات</option>
                    <option value="بشري وتدفق">بشري وتدفق</option>
                    <option value="بيئي وبيئة العمل">بيئي وبيئة العمل</option>
                    <option value="إنشائي وشبكات">إنشائي وشبكات</option>
                    <option value="عام">عام</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع / النطاق الدقيق</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="مثال: الدور الأرضي - بهو المراجعين"
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Probability & Impact */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الاحتمالية</label>
                  <select
                    value={formData.probability}
                    onChange={(e) => {
                      const prob = e.target.value as SafetyRisk["probability"];
                      const newLevel = autoCalculateLevel(prob, formData.impact);
                      setFormData({ ...formData, probability: prob, level: newLevel });
                    }}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="عالية">عالية</option>
                    <option value="عالية جداً">عالية جداً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">شدة الأثر</label>
                  <select
                    value={formData.impact}
                    onChange={(e) => {
                      const imp = e.target.value as SafetyRisk["impact"];
                      const newLevel = autoCalculateLevel(formData.probability, imp);
                      setFormData({ ...formData, impact: imp, level: newLevel });
                    }}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="عالية">عالية</option>
                    <option value="عالية جداً">عالية جداً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">مستوى الخطر</label>
                  <select
                    value={formData.level}
                    onChange={(e) =>
                      setFormData({ ...formData, level: e.target.value as SafetyRisk["level"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفض">منخفض</option>
                    <option value="متوسط">متوسط</option>
                    <option value="مرتفع">مرتفع</option>
                    <option value="حرج">حرج</option>
                  </select>
                </div>
              </div>

              {/* Controls */}
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  إجراءات التحكم والضوابط الوقائية <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={formData.controls}
                  onChange={(e) => setFormData({ ...formData, controls: e.target.value })}
                  placeholder="مثال: فحص دوري بالكاميرا الحرارية، صيانة نظام الإطفاء بالغاز النظيف FM200..."
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {/* Status & Responsible & Review Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">حالة الالتزام</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as SafetyRisk["status"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="ملتزم">ملتزم</option>
                    <option value="تحت السيطرة">تحت السيطرة</option>
                    <option value="قيد المعالجة">قيد المعالجة</option>
                    <option value="يحتاج إجراء عاجل">يحتاج إجراء عاجل</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">المسؤول عن المتابعة</label>
                  <input
                    type="text"
                    value={formData.responsiblePerson}
                    onChange={(e) =>
                      setFormData({ ...formData, responsiblePerson: e.target.value })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">تاريخ المراجعة</label>
                  <input
                    type="date"
                    value={formData.lastReviewDate}
                    onChange={(e) =>
                      setFormData({ ...formData, lastReviewDate: e.target.value })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Action Buttons */}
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
                  <span>حفظ وإضافة الخطر</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. Modal: Edit Risk */}
      {/* ======================================================== */}
      {editingRisk && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-xl w-full p-5 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 rounded-xl border border-cyan-200 dark:border-cyan-500/30">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">تعديل بيانات الخطر والضوابط</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    تحديث تقييم الاحتمالية أو الأثر أو الإجراءات الوقائية
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingRisk(null)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5 text-xs">
              {/* Hazard Description */}
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  وصف مصدر الخطر أو التهديد <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={formData.hazard}
                  onChange={(e) => setFormData({ ...formData, hazard: e.target.value })}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {/* Category & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">تصنيف الخطر</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="كهربائي">كهربائي</option>
                    <option value="حرائق واشتعال">حرائق واشتعال</option>
                    <option value="تشغيلي ومسارات">تشغيلي ومسارات</option>
                    <option value="بشري وتدفق">بشري وتدفق</option>
                    <option value="بيئي وبيئة العمل">بيئي وبيئة العمل</option>
                    <option value="إنشائي وشبكات">إنشائي وشبكات</option>
                    <option value="عام">عام</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع / النطاق الدقيق</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Probability & Impact & Level */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الاحتمالية</label>
                  <select
                    value={formData.probability}
                    onChange={(e) => {
                      const prob = e.target.value as SafetyRisk["probability"];
                      const newLevel = autoCalculateLevel(prob, formData.impact);
                      setFormData({ ...formData, probability: prob, level: newLevel });
                    }}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="عالية">عالية</option>
                    <option value="عالية جداً">عالية جداً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">شدة الأثر</label>
                  <select
                    value={formData.impact}
                    onChange={(e) => {
                      const imp = e.target.value as SafetyRisk["impact"];
                      const newLevel = autoCalculateLevel(formData.probability, imp);
                      setFormData({ ...formData, impact: imp, level: newLevel });
                    }}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفضة">منخفضة</option>
                    <option value="متوسطة">متوسطة</option>
                    <option value="عالية">عالية</option>
                    <option value="عالية جداً">عالية جداً</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">مستوى الخطر</label>
                  <select
                    value={formData.level}
                    onChange={(e) =>
                      setFormData({ ...formData, level: e.target.value as SafetyRisk["level"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="منخفض">منخفض</option>
                    <option value="متوسط">متوسط</option>
                    <option value="مرتفع">مرتفع</option>
                    <option value="حرج">حرج</option>
                  </select>
                </div>
              </div>

              {/* Controls */}
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  إجراءات التحكم والضوابط الوقائية <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={formData.controls}
                  onChange={(e) => setFormData({ ...formData, controls: e.target.value })}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {/* Status & Responsible & Review Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">حالة الالتزام</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as SafetyRisk["status"] })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="ملتزم">ملتزم</option>
                    <option value="تحت السيطرة">تحت السيطرة</option>
                    <option value="قيد المعالجة">قيد المعالجة</option>
                    <option value="يحتاج إجراء عاجل">يحتاج إجراء عاجل</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">المسؤول عن المتابعة</label>
                  <input
                    type="text"
                    value={formData.responsiblePerson}
                    onChange={(e) =>
                      setFormData({ ...formData, responsiblePerson: e.target.value })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">تاريخ المراجعة</label>
                  <input
                    type="date"
                    value={formData.lastReviewDate}
                    onChange={(e) =>
                      setFormData({ ...formData, lastReviewDate: e.target.value })
                    }
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setEditingRisk(null)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-cyan-100" />
                  <span>تحديث وحفظ التعديلات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. Modal: Confirm Delete */}
      {/* ======================================================== */}
      {deletingRisk && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-red-200 dark:border-red-500/35 rounded-2xl max-w-md w-full p-5 lg:p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-100">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 rounded-2xl border border-red-200 dark:border-red-500/30">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">تأكيد حذف الخطر</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">هل أنت متأكد من رغبتك في حذف هذا الخطر نهائياً؟</p>
              </div>
            </div>

            <div className="bg-red-50/60 dark:bg-red-500/10 p-3.5 rounded-xl border border-red-200 dark:border-red-500/30 text-xs space-y-1.5">
              <p className="font-bold text-slate-900 dark:text-white">{deletingRisk.hazard}</p>
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
                <span>المستوى: <strong className="text-red-700 dark:text-red-300">{deletingRisk.level}</strong></span>
                <span>·</span>
                <span>الحالة: {deletingRisk.status}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeletingRisk(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
              >
                تراجع وإلغاء
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>نعم، حذف الخطر</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
