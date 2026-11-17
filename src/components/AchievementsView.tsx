import React, { useState, useEffect } from "react";
import {
  Trophy,
  Plus,
  Search,
  CheckCircle2,
  Calendar,
  User,
  Star,
  Award,
  Trash2,
  Check,
  X,
  RefreshCw,
  Sparkles,
  Medal,
  Pencil,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { EmployeeAchievement } from "../types";
import { useSyncRefresh } from "../utils/syncBus";

export const AchievementsView: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [achievements, setAchievements] = useState<EmployeeAchievement[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("all");

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingAchievement, setEditingAchievement] = useState<EmployeeAchievement | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<
    "سرعة استجابة" | "يقظة أمنية" | "مبادرة سلامة" | "انضباط مثالي" | "شكر وتقدير"
  >("يقظة أمنية");
  const [bonusPoints, setBonusPoints] = useState<number>(10);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [achRes, empRes] = await Promise.all([
        fetch("/api/achievements", { cache: "no-store" }),
        fetch("/api/employees", { cache: "no-store" }),
      ]);
      const achData = await achRes.json();
      const empData = await empRes.json();

      if (achData.achievements) setAchievements(achData.achievements);
      if (empData.employees) setEmployees(empData.employees.filter((e: any) => e.status === "active"));
    } catch (e: any) {
      console.error(e);
      if (!silent) showToast("error", "فشل جلب سجل الأعمال المتميزة.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useSyncRefresh(
    ["achievements", "employees"],
    () => {
      loadData(true);
    },
    true
  );

  const openCreateModal = () => {
    setEditingAchievement(null);
    setSelectedEmployeeId("");
    setTitle("");
    setCategory("يقظة أمنية");
    setBonusPoints(10);
    setDate(new Date().toISOString().slice(0, 10));
    setDescription("");
    setIsAddModalOpen(true);
  };

  const openEditModal = (ach: EmployeeAchievement) => {
    setEditingAchievement(ach);
    setSelectedEmployeeId(ach.employeeId);
    setTitle(ach.title);
    setCategory(ach.category);
    setBonusPoints(ach.bonusPoints || 10);
    setDate(ach.date || new Date().toISOString().slice(0, 10));
    setDescription(ach.description || "");
    setIsAddModalOpen(true);
  };

  const handleCreateOrUpdateAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!editingAchievement && !selectedEmployeeId) || !title.trim() || !description.trim()) {
      showToast("error", "يرجى تعبئة كافة الحقول المطلوبة.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingAchievement
        ? `/api/achievements/${encodeURIComponent(editingAchievement.id)}`
        : "/api/achievements";
      const method = editingAchievement ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(
          editingAchievement
            ? {
                title: title.trim(),
                category,
                bonusPoints,
                date,
                description: description.trim(),
              }
            : {
                employeeId: selectedEmployeeId,
                title: title.trim(),
                category,
                bonusPoints,
                date,
                description: description.trim(),
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast(
        "success",
        editingAchievement
          ? "تم تعديل العمل المتميز ومزامنته مع التقييم الشهري للجميع."
          : data.message || "تم توثيق العمل المتميز بنجاح."
      );
      setIsAddModalOpen(false);
      setEditingAchievement(null);
      setTitle("");
      setDescription("");
      loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ العمل المتميز.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/achievements/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setConfirmDeleteId(null);
      showToast("success", "تم حذف السجل وتحديث التقييم الشهري.");
      loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل الحذف.");
    }
  };

  const filteredAchievements = achievements.filter((a) => {
    const matchesSearch =
      a.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.employeeNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.description.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory = filterCategory === "all" || a.category === filterCategory;

    return matchesSearch && matchesCategory;
  });

  const totalBonusPointsAwarded = achievements.reduce((sum, a) => sum + (a.bonusPoints || 10), 0);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto font-sans text-slate-900 dark:text-slate-100 bg-[#eef5fa] dark:bg-[#051424] min-h-full transition-colors">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl shadow-xl border text-sm font-semibold ${
            toast.type === "success"
              ? "bg-white dark:bg-[#081d33] border-cyan-300 dark:border-cyan-500/40 text-[#0891b2] dark:text-cyan-200"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-[#0891b2] dark:text-cyan-400" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 rounded-2xl p-5 md:p-6 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-white tracking-wide">
                الأعمال المتميزة ولوحة الشرف
              </h1>
              <p className="text-xs text-cyan-200/90">
                توثيق المبادرات الأمنية واليقظة العالية وإضافة نقاط إيجابية للتقييم الشهري
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => loadData(false)}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white/10 border border-white/15 text-cyan-100 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {isManager && (
            <button
              onClick={openCreateModal}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل عمل متميز</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">إجمالي الأعمال الموثقة</span>
          <span className="text-2xl font-black text-[#0a2540] dark:text-white font-mono tabular-nums">{achievements.length}</span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold block mb-1">نقاط التميز الممنوحة</span>
          <span className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">+{totalBonusPointsAwarded} نقطة</span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-semibold block mb-1">يقظة أمنية واستجابة</span>
          <span className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
            {achievements.filter((a) => a.category === "يقظة أمنية" || a.category === "سرعة استجابة").length}
          </span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-indigo-200 dark:border-indigo-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-indigo-700 dark:text-indigo-300 font-semibold block mb-1">مبادرات السلامة والانضباط</span>
          <span className="text-2xl font-black text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
            {achievements.filter((a) => a.category === "مبادرة سلامة" || a.category === "انضباط مثالي").length}
          </span>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3 rounded-2xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث بالموظف، الرقم الوظيفي، أو العمل المتميز..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl pr-9 pl-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          >
            <option value="all">كافة الفئات</option>
            <option value="يقظة أمنية">يقظة أمنية</option>
            <option value="سرعة استجابة">سرعة استجابة</option>
            <option value="مبادرة سلامة">مبادرة سلامة</option>
            <option value="انضباط مثالي">انضباط مثالي</option>
            <option value="شكر وتقدير">شكر وتقدير</option>
          </select>
        </div>
      </div>

      {/* Achievements Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredAchievements.length === 0 ? (
          <div className="col-span-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center text-slate-500 dark:text-slate-400 shadow-xs">
            لا توجد أعمال متميزة مسجلة حالياً تطابق معايير البحث.
          </div>
        ) : (
          filteredAchievements.map((ach) => (
            <div
              key={ach.id}
              className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-3.5 relative overflow-hidden group hover:border-[#0891b2] dark:hover:border-cyan-400/50 transition-all"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center shrink-0">
                    <Medal className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="font-mono text-[10px] font-bold text-[#0891b2] dark:text-cyan-300 px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30">
                      {ach.code}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">{ach.title}</h3>
                    <p className="text-xs text-[#0891b2] dark:text-cyan-300 font-semibold">
                      الموظف: {ach.employeeName} ({ach.employeeNumber})
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-mono tabular-nums">
                    +{ach.bonusPoints} نقطة
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1 font-medium">{ach.category}</span>
                </div>
              </div>

              {/* Description */}
              <p className="text-xs text-slate-700 dark:text-slate-200 bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] leading-relaxed">
                {ach.description}
              </p>

              {/* Footer */}
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                  <span>تاريخ التوثيق: <span className="font-mono tabular-nums">{ach.date}</span></span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">معتمد من: {ach.recognizedBy}</span>
                  {isManager && confirmDeleteId === ach.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleDelete(ach.id)}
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
                        onClick={() => openEditModal(ach)}
                        className="p-1.5 rounded-lg text-[#0891b2] dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-500/15 transition-colors cursor-pointer"
                        title="تعديل"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(ach.id)}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                        title="حذف"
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

      {/* Add / Edit Achievement Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] px-6 py-4 flex items-center justify-between border-b border-cyan-400/35 text-white">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-cyan-300" />
                <h3 className="text-base font-bold">
                  {editingAchievement ? `تعديل العمل المتميز (${editingAchievement.code})` : "تسجيل وتكريم عمل متميز"}
                </h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrUpdateAchievement} className="p-6 space-y-3.5 text-xs">
              {!editingAchievement ? (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">اسم الموظف المتميز:</label>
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
                  الموظف: {editingAchievement.employeeName} ({editingAchievement.employeeNumber})
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">عنوان العمل المتميز / المبادرة:</label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: يقظة أمنية عالية وسرعة استجابة في منع حريق..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">فئة التميز:</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="يقظة أمنية">يقظة أمنية</option>
                    <option value="سرعة استجابة">سرعة استجابة</option>
                    <option value="مبادرة سلامة">مبادرة سلامة</option>
                    <option value="انضباط مثالي">انضباط مثالي</option>
                    <option value="شكر وتقدير">شكر وتقدير</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">نقاط التميز (+Bonus):</label>
                  <select
                    value={bonusPoints}
                    onChange={(e) => setBonusPoints(Number(e.target.value))}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value={5}>+5 نقاط إضافية</option>
                    <option value={10}>+10 نقاط إضافية (الافتراضي)</option>
                    <option value={15}>+15 نقطة تميز كبرى</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">تفاصيل ووقائع العمل المتميز:</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="بيان تفاصيل الموقف الإيجابي وما قام به الموظف بدقة..."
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
                  className="px-6 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {submitting
                      ? "جاري الحفظ..."
                      : editingAchievement
                      ? "حفظ التعديلات"
                      : "اعتماد وتوثيق العمل المتميز"}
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
