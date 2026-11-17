import React, { useState, useEffect } from "react";
import {
  FileText,
  Plus,
  Search,
  Bell,
  CheckCircle,
  Eye,
  Trash2,
  Edit3,
  Pin,
  Calendar,
  Clock,
  User,
  Shield,
  AlertTriangle,
  Smartphone,
  ChevronDown,
  X,
  Send,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useWebPush } from "../hooks/useWebPush";
import { OfficialCircular, CircularPriority } from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface OfficialCircularsViewProps {
  onBack?: () => void;
}

export const OfficialCircularsView: React.FC<OfficialCircularsViewProps> = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const {
    isSupported,
    isSubscribed,
    permission,
    loading: pushLoading,
    statusMessage: pushStatusMessage,
    subscribeToPush,
    sendTestPush,
    clearStatusMessage,
  } = useWebPush();

  const [circulars, setCirculars] = useState<OfficialCircular[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [selectedCircular, setSelectedCircular] = useState<OfficialCircular | null>(null);

  // Modal States
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [editingCircular, setEditingCircular] = useState<OfficialCircular | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [readersModalCircular, setReadersModalCircular] = useState<OfficialCircular | null>(null);

  // Form Fields
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formPriority, setFormPriority] = useState<CircularPriority>("عاجل وهام");
  const [formTargetAudience, setFormTargetAudience] = useState("جميع موظفي الأمن والسلامة");
  const [formIsPinned, setFormIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Fetch circulars
  const fetchCirculars = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/circulars", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const nextList: OfficialCircular[] = data.circulars || [];
        setCirculars(nextList);
        setSelectedCircular((prev) => (prev ? nextList.find((c) => c.id === prev.id) || null : null));
      }
    } catch (err) {
      console.error("Failed to load circulars:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchCirculars(false);
  }, []);

  useSyncRefresh(
    ["circulars"],
    () => {
      fetchCirculars(true);
    },
    true
  );

  // Filter circulars
  const filteredCirculars = circulars.filter((c) => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPriority = priorityFilter === "all" || c.priority === priorityFilter;
    return matchesSearch && matchesPriority;
  });

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingCircular(null);
    setFormTitle("");
    setFormContent("");
    setFormPriority("عاجل وهام");
    setFormTargetAudience("جميع موظفي الأمن والسلامة");
    setFormIsPinned(false);
    setFormError(null);
    setShowCreateModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (c: OfficialCircular) => {
    setEditingCircular(c);
    setFormTitle(c.title);
    setFormContent(c.content);
    setFormPriority(c.priority);
    setFormTargetAudience(c.targetAudience);
    setFormIsPinned(c.isPinned);
    setFormError(null);
    setShowCreateModal(true);
  };

  // Submit Circular (Create or Edit)
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) {
      setFormError("يرجى كتابة عنوان التعميم ونص المحتوى الرسمي.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);

      const url = editingCircular ? `/api/circulars/${editingCircular.id}` : "/api/circulars";
      const method = editingCircular ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          title: formTitle,
          content: formContent,
          priority: formPriority,
          targetAudience: formTargetAudience,
          isPinned: formIsPinned,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "فشل حفظ التعميم الرسمي.");
      }

      setShowCreateModal(false);
      fetchCirculars();
    } catch (err: any) {
      setFormError(err.message || "حدث خطأ غير متوقع.");
    } finally {
      setSubmitting(false);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/circulars/${deletingId}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
      });
      if (res.ok) {
        setCirculars((prev) => prev.filter((c) => c.id !== deletingId));
        if (selectedCircular?.id === deletingId) setSelectedCircular(null);
      }
    } catch (err) {
      console.error("Delete failed:", err);
    } finally {
      setDeletingId(null);
    }
  };

  // Mark Circular as Read by employee
  const handleMarkAsRead = async (c: OfficialCircular) => {
    if (!user) return;
    try {
      const res = await fetch(`/api/circulars/${c.id}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          userName: user.name,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCirculars((prev) =>
          prev.map((item) => (item.id === c.id ? data.circular : item))
        );
        if (selectedCircular?.id === c.id) {
          setSelectedCircular(data.circular);
        }
      }
    } catch (err) {
      console.error("Mark as read error:", err);
    }
  };

  return (
    <div className="p-3.5 sm:p-6 max-w-6xl mx-auto w-full space-y-5 pb-24 text-slate-900 dark:text-slate-100 bg-[#eef5fa] dark:bg-[#051424] transition-colors" dir="rtl">
      {/* Top Push Notifications Banner */}
      <div className="brand-header-bg rounded-2xl p-4 border-b-2 border-cyan-400/50 shadow-sm text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-white font-bold text-sm">
                  إشعارات الجوال الفورية (Push Notifications)
                </h3>
                {isSubscribed ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-bold">
                    مفعلة وتعمل حتى عند إغلاق التطبيق ✓
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 font-bold">
                    بحاجة للتفعيل على هذا الجهاز
                  </span>
                )}
              </div>
              <p className="text-cyan-200/90 text-xs mt-0.5">
                وصول إشعارات استلام وتسليم الموقع (للمدير فقط) وإشعارات التعاميم الرسمية (لكافة الموظفين) على شاشة الجوال مباشرة.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            {!isSubscribed ? (
              <button
                onClick={subscribeToPush}
                disabled={pushLoading}
                className="w-full md:w-auto px-4 h-10 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl text-xs transition shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Bell className="w-4 h-4" />
                <span>{pushLoading ? "جارٍ التفعيل..." : "تفعيل إشعارات الجوال الآن"}</span>
              </button>
            ) : (
              <button
                onClick={sendTestPush}
                disabled={pushLoading}
                className="w-full md:w-auto px-4 h-10 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 text-cyan-300" />
                <span>{pushLoading ? "جارٍ الإرسال..." : "إرسال إشعار تجريبي"}</span>
              </button>
            )}
          </div>
        </div>

        {pushStatusMessage && (
          <div className="mt-3 p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs text-white flex items-center justify-between">
            <span>{pushStatusMessage}</span>
            <button onClick={clearStatusMessage} className="text-cyan-200 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Header & Search Card */}
      <div className="bg-white dark:bg-[#081d33] rounded-2xl p-4 sm:p-5 border border-[#cadce9] dark:border-cyan-500/25 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white">التعاميم الرسمية</h1>
                <span className="px-2.5 py-0.5 text-[11px] bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-full font-mono font-bold">
                  {circulars.length} تعميم
                </span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                التعليمات والتوجيهات الإدارية المعتمدة — {branding.organizationName}
                {branding.departmentName ? ` (${branding.departmentName})` : ""}
              </p>
            </div>
          </div>

          {isManager && (
            <button
              onClick={handleOpenCreate}
              className="w-full sm:w-auto px-4 h-11 brand-primary-btn font-bold rounded-xl text-xs shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 text-cyan-100" />
              <span>إصدار تعميم رسمي جديد</span>
            </button>
          )}
        </div>

        {/* Search and Filters */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#163d61] flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في نصوص وأرقام التعاميم..."
              className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl pr-9 pl-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {["all", "عاجل وهام", "هام", "عادي", "سري وعاجل"].map((p) => (
              <button
                key={p}
                onClick={() => setPriorityFilter(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  priorityFilter === p
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:text-[#0891b2] dark:hover:text-cyan-300 border border-[#cadce9] dark:border-[#184468]"
                }`}
              >
                {p === "all" ? "كافة الأولويات" : p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Circulars List */}
      {loading ? (
        <div className="bg-white dark:bg-[#081d33] rounded-2xl p-12 text-center border border-[#cadce9] dark:border-cyan-500/25 text-slate-500 dark:text-slate-400 text-xs">
          جارٍ تحميل التعاميم الرسمية...
        </div>
      ) : filteredCirculars.length === 0 ? (
        <div className="bg-white dark:bg-[#081d33] rounded-2xl p-12 text-center border border-dashed border-[#cadce9] dark:border-cyan-500/30">
          <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <p className="text-slate-700 dark:text-slate-200 text-sm font-bold">لا توجد تعاميم تطابق معايير البحث.</p>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
            {isManager ? "يمكنك إصدار تعميم رسمي جديد باستخدام الزر في الأعلى." : "لم يتم نشر تعاميم جديدة مؤخراً."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredCirculars.map((c) => {
            const hasRead = Boolean(c.readBy?.some((r) => r.userId === user?.id));
            const readersCount = c.readBy?.length || 0;

            return (
              <div
                key={c.id}
                className={`bg-white dark:bg-[#081d33] rounded-2xl p-4 sm:p-5 border shadow-xs transition-all ${
                  c.isPinned
                    ? "border-cyan-400 dark:border-cyan-400/70 ring-1 ring-cyan-400/30"
                    : "border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2] dark:hover:border-cyan-400/60"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {c.isPinned && (
                        <span className="flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 rounded-full text-[10px] font-bold">
                          <Pin className="w-3 h-3" />
                          <span>مثبّت</span>
                        </span>
                      )}

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          c.priority === "عاجل وهام" || c.priority === "سري وعاجل"
                            ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                            : "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                        }`}
                      >
                        {c.priority}
                      </span>

                      <span className="px-2 py-0.5 bg-[#f7fbfe] dark:bg-[#0b2540] text-[#0891b2] dark:text-cyan-300 border border-[#cadce9] dark:border-[#184468] rounded-full text-[10px] font-mono font-bold">
                        {c.code}
                      </span>

                      <span className="text-slate-500 dark:text-slate-400 text-[11px] flex items-center gap-1 mr-auto md:mr-0 tabular-nums">
                        <Calendar className="w-3 h-3 text-[#0891b2] dark:text-cyan-300" />
                        <span>{c.date}</span>
                        <Clock className="w-3 h-3 text-[#0891b2] dark:text-cyan-300 mr-2" />
                        <span>{c.time}</span>
                      </span>
                    </div>

                    <h3
                      className="text-base font-black text-slate-900 dark:text-white hover:text-[#0891b2] dark:hover:text-cyan-300 transition-colors cursor-pointer"
                      onClick={() => setSelectedCircular(c)}
                    >
                      {c.title}
                    </h3>

                    <p className="text-slate-600 dark:text-slate-300 text-xs mt-1.5 leading-relaxed whitespace-pre-line line-clamp-3">
                      {c.content}
                    </p>

                    <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-[#163d61] flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                        <span className="text-slate-700 dark:text-slate-200 font-bold">{c.issuedBy}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300" />
                        <span>الموجّه لهم: {c.targetAudience}</span>
                      </div>

                      {isManager ? (
                        <button
                          onClick={() => setReadersModalCircular(c)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 border border-cyan-200 dark:border-cyan-500/30 rounded-lg text-[#0891b2] dark:text-cyan-300 cursor-pointer transition font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>اطلع عليه: {readersCount} موظف</span>
                        </button>
                      ) : hasRead ? (
                        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>تم الاطلاع والاعتماد</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMarkAsRead(c)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-lg cursor-pointer transition text-[11px] shadow-xs"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>تأكيد الاطلاع والاعتماد</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isManager && (
                    <div className="flex items-center gap-1.5 self-end md:self-start shrink-0">
                      <button
                        onClick={() => setSelectedCircular(c)}
                        title="عرض التعميم"
                        className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] text-[#0891b2] dark:text-cyan-300 border border-[#cadce9] dark:border-[#184468] transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleOpenEdit(c)}
                        title="تعديل التعميم"
                        className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 transition cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeletingId(c.id)}
                        title="حذف التعميم"
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: View Full Circular Details */}
      {selectedCircular && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-3xl max-w-2xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="text-center pb-4 border-b border-slate-100 dark:border-[#163d61]">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 mb-2">
                <FileText className="w-6 h-6" />
              </div>
              <p className="brand-accent-text text-xs font-bold">
                {branding.organizationName}
                {branding.departmentName ? ` • ${branding.departmentName}` : ""}
              </p>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">{selectedCircular.title}</h2>
              <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                <span>رقم التعميم: {selectedCircular.code}</span>
                <span>•</span>
                <span>{selectedCircular.date}</span>
                <span>•</span>
                <span className="text-amber-700 dark:text-amber-300 font-bold">{selectedCircular.priority}</span>
              </div>
            </div>

            <div className="py-5 space-y-4">
              <div className="p-4 rounded-2xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] leading-relaxed text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line">
                {selectedCircular.content}
              </div>

              <div className="p-3 bg-cyan-50/70 dark:bg-cyan-500/10 rounded-xl border border-cyan-200 dark:border-cyan-500/30 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                <div>
                  <span className="text-[#0891b2] dark:text-cyan-300 font-bold">جهة الإصدار:</span> {selectedCircular.issuedBy}
                </div>
                <div>
                  <span className="text-[#0891b2] dark:text-cyan-300 font-bold">المستهدفون:</span> {selectedCircular.targetAudience}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-[#163d61] flex items-center justify-between gap-2">
              {!isManager && (
                <div>
                  {selectedCircular.readBy?.some((r) => r.userId === user?.id) ? (
                    <span className="text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4" />
                      <span>تم تسجيل اطلاعك واعتمادك</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => handleMarkAsRead(selectedCircular)}
                      className="px-4 py-2 bg-[#0891b2] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer hover:bg-[#0284c7]"
                    >
                      تأكيد الاطلاع والاعتماد
                    </button>
                  )}
                </div>
              )}

              {isManager && (
                <button
                  onClick={() => {
                    setReadersModalCircular(selectedCircular);
                    setSelectedCircular(null);
                  }}
                  className="px-3.5 py-2 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 rounded-xl text-xs font-bold hover:bg-cyan-100 dark:hover:bg-cyan-500/25 cursor-pointer flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>قائمة المطلعين ({selectedCircular.readBy?.length || 0})</span>
                </button>
              )}

              <button
                onClick={() => setSelectedCircular(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer mr-auto"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Readers Log */}
      {readersModalCircular && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl relative">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black text-white">سجل اطلاع واعتماد الموظفين</h3>
              </div>
              <button onClick={() => setReadersModalCircular(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              <p className="text-slate-600 dark:text-slate-300 text-xs">
                التعميم: <span className="text-[#0891b2] dark:text-cyan-300 font-bold">{readersModalCircular.title}</span>
              </p>

              <div className="mt-4 max-h-60 overflow-y-auto space-y-2">
                {!readersModalCircular.readBy || readersModalCircular.readBy.length === 0 ? (
                  <p className="text-slate-400 text-xs text-center py-6">
                    لم يسجل أي موظف الاطلاع والاعتماد حتى الآن.
                  </p>
                ) : (
                  readersModalCircular.readBy.map((r, i) => (
                    <div
                      key={i}
                      className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61] flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                        <span className="text-slate-900 dark:text-white font-bold">{r.userName}</span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">
                        {new Date(r.readAt).toLocaleString("ar-SA")}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#163d61] text-left">
                <button
                  onClick={() => setReadersModalCircular(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-[#123960] rounded-xl text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create or Edit Circular */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-3xl max-w-xl w-full shadow-2xl relative max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black text-white">
                  {editingCircular ? "تعديل التعميم الرسمي" : "إصدار تعميم رسمي جديد"}
                </h3>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/40 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-bold">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">عنوان التعميم الرسمي *</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: الالتزام بضوابط الزي والجاهزية الأمنية..."
                  className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">درجة الأولوية</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as CircularPriority)}
                    className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="عاجل وهام">عاجل وهام</option>
                    <option value="سري وعاجل">سري وعاجل</option>
                    <option value="هام">هام</option>
                    <option value="عادي">عادي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">الموجّه لهم</label>
                  <input
                    type="text"
                    value={formTargetAudience}
                    onChange={(e) => setFormTargetAudience(e.target.value)}
                    placeholder="جميع موظفي الأمن والسلامة"
                    className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  نص التعميم والتعليمات الرسمية *
                </label>
                <textarea
                  rows={5}
                  required
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="اكتب التعليمات والبنود بوضوح..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 leading-relaxed"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="pinCheck"
                  checked={formIsPinned}
                  onChange={(e) => setFormIsPinned(e.target.checked)}
                  className="rounded border-slate-300 text-[#0891b2] w-4 h-4"
                />
                <label htmlFor="pinCheck" className="text-xs text-slate-700 dark:text-slate-200 font-semibold cursor-pointer">
                  تثبيت التعميم في أعلى القائمة
                </label>
              </div>

              <div className="p-3 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-xl text-[11px] text-[#0a2540] dark:text-cyan-200 font-medium">
                بمجرد الضغط على إصدار، سيصل إشعار فوري (Push Notification) لكافة الموظفين على أجهزتهم المحمولة.
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-[#163d61] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "جارٍ الإصدار..." : editingCircular ? "حفظ التعديلات" : "إصدار وإرسال الإشعار"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deletingId && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/40 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white text-center">هل أنت متأكد من حذف هذا التعميم؟</h3>
            <p className="text-slate-600 dark:text-slate-300 text-xs text-center mt-1">
              سيتم إزالة التعميم نهائياً من المنظومة ولن يتمكن الموظفون من الاطلاع عليه.
            </p>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
