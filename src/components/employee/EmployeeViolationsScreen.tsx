import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Search, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../../utils/syncBus";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface ViolationRecord {
  id: string;
  title?: string;
  type?: string;
  description?: string;
  location?: string;
  severity?: string;
  status?: string;
  date?: string;
  createdAt?: string;
  reportedBy?: string;
}

type FilterMode = "all" | "open" | "closed";

export const EmployeeViolationsScreen: React.FC = () => {
  const { user } = useAuth();
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedViolation, setSelectedViolation] = useState<ViolationRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // New violation form
  const [newTitle, setNewTitle] = useState("");
  const [newLocation, setNewLocation] = useState("مبنى فرع وزارة التجارة");
  const [newSeverity, setNewSeverity] = useState<"low" | "medium" | "high">("medium");
  const [newDescription, setNewDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const loadViolations = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await fetch("/api/violations", {
        headers: { "x-user-id": user.id, "x-user-role": user.role },
        cache: "no-store",
      });
      if (res.ok) {
        const d = await safeReadJson<any>(res, []);
        const list = Array.isArray(d) ? d : Array.isArray(d?.violations) ? d.violations : [];
        setViolations(list);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void loadViolations();
  }, [loadViolations]);

  useSyncRefresh(["violations"], () => {
    void loadViolations();
  });

  const normalizeStatus = (raw?: string): "open" | "in_progress" | "closed" => {
    const s = (raw || "").toLowerCase();
    if (s.includes("closed") || s.includes("resolved") || s.includes("مغلق") || s.includes("تم الإغلاق")) {
      return "closed";
    }
    if (s.includes("progress") || s.includes("review") || s.includes("قيد") || s.includes("معالجة")) {
      return "in_progress";
    }
    return "open";
  };

  const filtered = violations.filter((v) => {
    const st = normalizeStatus(v.status);
    if (filter === "open" && st === "closed") return false;
    if (filter === "closed" && st !== "closed") return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (v.title || v.type || "").toLowerCase().includes(q) ||
      (v.description || "").toLowerCase().includes(q) ||
      (v.location || "").toLowerCase().includes(q)
    );
  });

  const handleCreateViolation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !newTitle.trim()) return;
    setSubmitting(true);
    setFormMsg(null);
    try {
      const res = await fetch("/api/violations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          type: newTitle.trim(),
          location: newLocation.trim() || "مبنى فرع وزارة التجارة",
          severity: newSeverity,
          description: newDescription.trim() || newTitle.trim(),
          status: "open",
          reportedBy: user.name,
          date: new Date().toISOString().slice(0, 10),
        }),
      });
      if (res.ok) {
        setNewTitle("");
        setNewDescription("");
        setCreateOpen(false);
        syncBus.emitLocalAll(["violations", "notifications"]);
        await loadViolations();
      } else {
        const err = await safeReadJson<any>(res, {});
        setFormMsg(err.error || "تعذر تسجيل المخالفة.");
      }
    } catch {
      setFormMsg("تعذر الاتصال بالخادم.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-3.5 space-y-3 flex-1">
        {/* Search Input (Exact Match to Reference Image 2 Screen 5) */}
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث عن مخالفة..."
            className="w-full h-11 rounded-2xl bg-white border border-[#dceae6] shadow-xs pr-10 pl-4 text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0b5345]"
          />
          <Search className="w-4 h-4 text-[#0b5345] absolute right-3.5 top-3.5" />
        </div>

        {/* Filter Pills Row: الكل | مفتوحة | مغلقة */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "all", label: "الكل" },
              { id: "open", label: "مفتوحة" },
              { id: "closed", label: "مغلقة" },
            ] as Array<{ id: FilterMode; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-9 rounded-full text-xs font-black transition-all cursor-pointer ${
                  active
                    ? "bg-[#0b5345] text-white shadow-xs"
                    : "bg-white text-[#0a3c32] border border-[#dceae6] hover:border-[#0b5345]/40"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Violations List */}
        <div className="space-y-2.5">
          {loading ? (
            <div className="rounded-2xl bg-white border border-[#dceae6] py-10 text-center text-xs font-bold text-slate-400">
              جارٍ تحميل سجل المخالفات...
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#dceae6] py-10 px-4 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-[#167967] mx-auto" />
              <div className="text-xs font-black text-[#0a3c32]">لا توجد مخالفات في هذا التصنيف</div>
              <div className="text-[11px] text-slate-500">يمكنك إضافة مخالفة جديدة من الزر بالأسفل.</div>
            </div>
          ) : (
            filtered.map((v) => {
              const st = normalizeStatus(v.status);
              const dateText = (v.date || v.createdAt || "").slice(0, 10).replace(/-/g, "/");
              const iconBg =
                st === "open"
                  ? "bg-rose-50 text-rose-600"
                  : st === "in_progress"
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-[#127962]";
              const badgeCls =
                st === "open"
                  ? "bg-rose-100 text-rose-700"
                  : st === "in_progress"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-[#0b5345]";
              const badgeLabel =
                st === "open" ? "مفتوحة" : st === "in_progress" ? "قيد المعالجة" : "تم الإغلاق";

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedViolation(v)}
                  className="w-full rounded-2xl bg-white border border-[#dceae6] shadow-[0_2px_10px_rgba(11,83,69,0.05)] p-3.5 flex items-center justify-between gap-3 text-right hover:border-[#0b5345]/40 transition-all cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                      <AlertTriangle className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-[#0a3c32] truncate">
                        {v.title || v.type || "مخالفة سلامة ميدانية"}
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 mt-1">
                        {dateText || "اليوم"}
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${badgeCls}`}>
                    {badgeLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Primary CTA Button ("+ إضافة مخالفة") */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="w-full h-11 rounded-2xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مخالفة</span>
          </button>
        </div>
      </div>

      {/* Violation Details Modal */}
      {selectedViolation && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setSelectedViolation(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-[#dceae6] shadow-2xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-[#0b5345]">تفاصيل المخالفة</div>
              <button
                type="button"
                onClick={() => setSelectedViolation(null)}
                className="w-8 h-8 rounded-full bg-[#edf4f3] text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-black text-slate-900">
              {selectedViolation.title || selectedViolation.type}
            </div>
            {selectedViolation.description && (
              <p className="text-xs text-slate-600 leading-relaxed bg-[#f4f8f7] rounded-xl p-3">
                {selectedViolation.description}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-[#f4f8f7] p-2.5">
                <div className="text-slate-400">الموقع</div>
                <div className="font-bold text-slate-800 mt-0.5">{selectedViolation.location || "المبنى الرئيسي"}</div>
              </div>
              <div className="rounded-xl bg-[#f4f8f7] p-2.5">
                <div className="text-slate-400">التاريخ</div>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  {(selectedViolation.date || selectedViolation.createdAt || "").slice(0, 10)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedViolation(null)}
              className="w-full h-10 rounded-xl bg-[#0b5345] text-white text-xs font-black cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Create New Violation Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateViolation}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white border border-[#dceae6] shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-[#0b5345]">تسجيل مخالفة جديدة</div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="w-8 h-8 rounded-full bg-[#edf4f3] text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700">
                {formMsg}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">عنوان / نوع المخالفة</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مثال: عدم استخدام معدات الوقاية"
                className="w-full h-10 rounded-xl bg-[#f4f8f7] border border-[#dceae6] px-3 text-xs font-bold focus:outline-none focus:border-[#0b5345]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">الموقع</label>
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#f4f8f7] border border-[#dceae6] px-3 text-xs font-bold focus:outline-none focus:border-[#0b5345]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">مستوى الخطورة</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "low", label: "منخفضة" },
                    { id: "medium", label: "متوسطة" },
                    { id: "high", label: "عالية" },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setNewSeverity(lvl.id)}
                    className={`h-9 rounded-xl text-xs font-black cursor-pointer ${
                      newSeverity === lvl.id
                        ? "bg-[#0b5345] text-white"
                        : "bg-[#f4f8f7] text-slate-700 border border-[#dceae6]"
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">تفاصيل وملاحظات</label>
              <textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="اكتب وصفاً مختصراً للمخالفة..."
                className="w-full rounded-xl bg-[#f4f8f7] border border-[#dceae6] p-3 text-xs font-medium focus:outline-none focus:border-[#0b5345]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black cursor-pointer"
            >
              {submitting ? "جارٍ الحفظ..." : "اعتماد وحفظ المخالفة"}
            </button>
          </form>
        </div>
      )}

      <EmployeeBottomWave />
    </div>
  );
};
