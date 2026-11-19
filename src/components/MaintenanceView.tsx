import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  FolderKanban,
  History,
  Image as ImageIcon,
  Lock,
  MapPin,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react";
import {
  MaintenanceAttachment,
  MaintenancePriority,
  MaintenanceProjectExecutionStatus,
  MaintenanceSummaryPayload,
  MaintenanceTicket,
  MaintenanceTicketStatus,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../utils/syncBus";
import { EmployeeBottomWave } from "./employee/EmployeeBottomWave";

interface MaintenanceViewProps {
  onBack?: () => void;
  isEmployeeMobile?: boolean;
  isIsolatedOfficer?: boolean;
  embeddedInOwnerCenter?: boolean;
}

interface PendingUploadFile {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  kind: "image" | "file";
}

const STATUS_META: Record<
  MaintenanceTicketStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  new: {
    label: "بلاغ جديد",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-500/30",
    dotClass: "bg-sky-500",
  },
  in_progress: {
    label: "قيد المعالجة",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/30",
    dotClass: "bg-amber-500",
  },
  project: {
    label: "مشروع صيانة طويل المدة",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-500/30",
    dotClass: "bg-indigo-600",
  },
  completed_pending_approval: {
    label: "بانتظار اعتماد الإنجاز",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-500/30",
    dotClass: "bg-teal-500",
  },
  closed: {
    label: "تم الإنجاز والإغلاق",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/30",
    dotClass: "bg-emerald-600",
  },
};

const PRIORITY_META: Record<MaintenancePriority, { label: string; className: string }> = {
  low: { label: "منخفضة", className: "bg-slate-100 text-slate-700 border-slate-200" },
  medium: { label: "متوسطة", className: "bg-sky-50 text-sky-700 border-sky-200" },
  high: { label: "عالية", className: "bg-amber-50 text-amber-800 border-amber-200" },
  urgent: { label: "عاجلة", className: "bg-rose-50 text-rose-700 border-rose-200" },
};

const PROJECT_STATUS_LABELS: Record<MaintenanceProjectExecutionStatus, string> = {
  planned: "مخطط للتنفيذ",
  in_progress: "قيد التنفيذ",
  on_hold: "متوقف مؤقتاً",
  completed: "مكتمل 100%",
};

const TIMELINE_ACTION_LABELS: Record<string, string> = {
  created: "تقديم بلاغ جديد",
  status_updated: "تحديث الحالة",
  edited: "تعديل بيانات البلاغ",
  converted_to_project: "تحويل لمشروع صيانة",
  project_update_added: "تقرير متابعة مشروع",
  closed: "توثيق الإنجاز والإغلاق",
  approved: "اعتماد الإنجاز رسمياً",
  reopened: "إعادة فتح",
};

function readFilesAsAttachments(fileList: FileList | null): Promise<PendingUploadFile[]> {
  if (!fileList || fileList.length === 0) return Promise.resolve([]);
  const files = Array.from(fileList).slice(0, 8);
  return Promise.all(
    files.map(
      (file) =>
        new Promise<PendingUploadFile | null>((resolve) => {
          if (file.size > 6 * 1024 * 1024) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === "string" ? reader.result : "";
            if (!dataUrl) {
              resolve(null);
              return;
            }
            const mime = file.type || (dataUrl.startsWith("data:image/") ? "image/jpeg" : "application/octet-stream");
            resolve({
              id: `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name || "مرفق",
              mimeType: mime,
              dataUrl,
              kind: mime.startsWith("image/") ? "image" : "file",
            });
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        })
    )
  ).then((arr) => arr.filter((x): x is PendingUploadFile => Boolean(x)));
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  onBack,
  isEmployeeMobile = false,
  isIsolatedOfficer = false,
  embeddedInOwnerCenter = false,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState<MaintenanceSummaryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [filterTab, setFilterTab] = useState<"all" | "new" | "in_progress" | "project" | "closed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  // Create Ticket Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newPriority, setNewPriority] = useState<MaintenancePriority>("medium");
  const [newDescription, setNewDescription] = useState("");
  const [newAttachments, setNewAttachments] = useState<PendingUploadFile[]>([]);
  const [submittingNew, setSubmittingNew] = useState(false);

  // Action Modals State
  const [activeActionModal, setActiveActionModal] = useState<
    null | "update_status" | "convert_project" | "add_project_update" | "close_ticket"
  >(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Update status fields
  const [editStatus, setEditStatus] = useState<MaintenanceTicketStatus>("in_progress");
  const [editPriority, setEditPriority] = useState<MaintenancePriority>("medium");
  const [editNote, setEditNote] = useState("");
  const [editAttachments, setEditAttachments] = useState<PendingUploadFile[]>([]);

  // Convert to project fields
  const [projTitle, setProjTitle] = useState("");
  const [projStartDate, setProjStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [projEndDate, setProjEndDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [projStatus, setProjStatus] = useState<MaintenanceProjectExecutionStatus>("in_progress");
  const [projContractor, setProjContractor] = useState("");
  const [projProgress, setProjProgress] = useState<number>(15);

  // Add project update fields
  const [updTitle, setUpdTitle] = useState("");
  const [updReport, setUpdReport] = useState("");
  const [updProgress, setUpdProgress] = useState<number>(50);
  const [updStatus, setUpdStatus] = useState<MaintenanceProjectExecutionStatus>("in_progress");
  const [updEndDate, setUpdEndDate] = useState("");
  const [updAttachments, setUpdAttachments] = useState<PendingUploadFile[]>([]);

  // Close ticket fields
  const [closeReport, setCloseReport] = useState("");
  const [closePhotos, setClosePhotos] = useState<PendingUploadFile[]>([]);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const loadSummary = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/maintenance/summary", { cache: "no-store" });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "تعذر تحميل بيانات قسم الصيانة.");
        setError(msg);
        return;
      }
      const data = await safeReadJson<MaintenanceSummaryPayload | null>(res, null);
      if (data) {
        setSummary(data);
        if (!newCategory && data.config?.categories?.length) {
          setNewCategory(data.config.categories[0]);
        }
      }
    } catch {
      setError("تعذر الاتصال بالخادم لتحميل بيانات الصيانة.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [newCategory]);

  useEffect(() => {
    void loadSummary(false);
  }, [loadSummary]);

  useSyncRefresh(["maintenance", "notifications"], () => {
    void loadSummary(true);
  });

  const selectedTicket: MaintenanceTicket | null = useMemo(() => {
    if (!selectedTicketId || !summary?.tickets) return null;
    return summary.tickets.find((t) => t.id === selectedTicketId) || null;
  }, [selectedTicketId, summary?.tickets]);

  const filteredTickets = useMemo(() => {
    const list = summary?.tickets || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      if (filterTab === "new" && t.status !== "new") return false;
      if (filterTab === "in_progress" && t.status !== "in_progress") return false;
      if (filterTab === "project" && !(t.isProject || t.status === "project")) return false;
      if (filterTab === "closed" && t.status !== "closed") return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.reporterName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [summary?.tickets, filterTab, searchQuery]);

  const perms = summary?.effectivePermissions;
  const config = summary?.config;
  const canSubmit = Boolean(perms?.canSubmitTickets);
  const canEdit = Boolean(perms?.canEditTickets);
  const canConvert = Boolean(perms?.canConvertToProject);
  const canAddUpdates = Boolean(perms?.canAddProjectUpdates);
  const canClose = Boolean(perms?.canCloseTickets);
  const canApprove = Boolean(perms?.canApproveCompletion || user?.role === "owner");

  const handleSubmitNewTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newLocation.trim() || !newDescription.trim()) {
      showToast("error", "يرجى إدخال عنوان العطل والموقع ووصف المشكلة.");
      return;
    }
    setSubmittingNew(true);
    try {
      const res = await fetch("/api/maintenance/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory || config?.categories?.[0] || "أخرى",
          location: newLocation.trim(),
          priority: newPriority,
          description: newDescription.trim(),
          attachments: newAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر إرسال البلاغ."));
        return;
      }
      const data = await safeReadJson<any>(res, {});
      showToast("success", data.message || "تم تسجيل بلاغ الصيانة بنجاح.");
      setCreateOpen(false);
      setNewTitle("");
      setNewLocation("");
      setNewDescription("");
      setNewPriority("medium");
      setNewAttachments([]);
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
      if (data.ticket?.id) {
        setSelectedTicketId(data.ticket.id);
      }
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSubmittingNew(false);
    }
  };

  const openActionModalForTicket = (
    ticket: MaintenanceTicket,
    modal: "update_status" | "convert_project" | "add_project_update" | "close_ticket"
  ) => {
    if (modal === "update_status") {
      setEditStatus(ticket.status === "new" ? "in_progress" : ticket.status);
      setEditPriority(ticket.priority);
      setEditNote("");
      setEditAttachments([]);
    } else if (modal === "convert_project") {
      setProjTitle(ticket.project?.title || `مشروع صيانة: ${ticket.title}`);
      setProjStartDate(ticket.project?.startDate || new Date().toISOString().slice(0, 10));
      setProjEndDate(
        ticket.project?.endDate ||
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      );
      setProjStatus(ticket.project?.executionStatus || "in_progress");
      setProjContractor(ticket.project?.contractorOrTeam || "");
      setProjProgress(ticket.project?.progressPercent ?? 15);
    } else if (modal === "add_project_update") {
      setUpdTitle("");
      setUpdReport("");
      setUpdProgress(ticket.project?.progressPercent ?? 50);
      setUpdStatus(ticket.project?.executionStatus || "in_progress");
      setUpdEndDate(ticket.project?.endDate || "");
      setUpdAttachments([]);
    } else if (modal === "close_ticket") {
      setCloseReport("");
      setClosePhotos([]);
    }
    setActiveActionModal(modal);
  };

  const handleUpdateStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/maintenance/tickets/${selectedTicket.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          priority: editPriority,
          note: editNote.trim(),
          attachments: editAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر تحديث البلاغ."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      showToast("success", d.message || "تم تحديث حالة البلاغ.");
      setActiveActionModal(null);
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleConvertProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    if (!projStartDate || !projEndDate) {
      showToast("error", "يرجى تحديد تاريخ البداية وتاريخ النهاية المتوقع.");
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/maintenance/tickets/${selectedTicket.id}/convert-project`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: projTitle.trim() || `مشروع صيانة: ${selectedTicket.title}`,
          startDate: projStartDate,
          endDate: projEndDate,
          executionStatus: projStatus,
          contractorOrTeam: projContractor.trim(),
          progressPercent: projProgress,
        }),
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر تحويل البلاغ إلى مشروع."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      showToast("success", d.message || "تم تحويل البلاغ إلى مشروع صيانة طويل المدة.");
      setActiveActionModal(null);
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddProjectUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    if (!updReport.trim()) {
      showToast("error", "يرجى كتابة تقرير المتابعة والمرحلة المنجزة.");
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/maintenance/tickets/${selectedTicket.id}/project-updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: updTitle.trim() || "تحديث متابعة تنفيذ المشروع",
          reportText: updReport.trim(),
          progressPercent: updProgress,
          executionStatus: updStatus,
          endDate: updEndDate.trim() || undefined,
          attachments: updAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر إضافة تحديث المشروع."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      showToast("success", d.message || "تمت إضافة تقرير المتابعة والمرفقات بنجاح.");
      setActiveActionModal(null);
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleCloseTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    if (!closeReport.trim()) {
      showToast("error", "يرجى كتابة تقرير توثيق الإنجاز قبل إغلاق البلاغ.");
      return;
    }
    if (config?.requireClosingPhotos && closePhotos.filter((p) => p.kind === "image").length === 0) {
      showToast("error", "إرفاق صورة نهائية واحدة على الأقل إلزامي لتوثيق الإنجاز وإغلاق البلاغ.");
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/maintenance/tickets/${selectedTicket.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          completionReport: closeReport.trim(),
          finalPhotos: closePhotos.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر إغلاق البلاغ."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      showToast("success", d.message || "تم توثيق الإنجاز وإغلاق البلاغ بنجاح.");
      setActiveActionModal(null);
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleApproveTicket = async (ticket: MaintenanceTicket) => {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/maintenance/tickets/${ticket.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        showToast("error", await extractApiErrorMessage(res, "تعذر اعتماد إنجاز البلاغ."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      showToast("success", d.message || "تم اعتماد إنجاز البلاغ رسمياً.");
      syncBus.emitLocalAll(["maintenance", "notifications"]);
      await loadSummary(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setActionBusy(false);
    }
  };

  const renderAttachmentGallery = (attachments: MaintenanceAttachment[], emptyText?: string) => {
    if (!attachments || attachments.length === 0) {
      return emptyText ? (
        <div className="text-[11px] text-slate-400 italic">{emptyText}</div>
      ) : null;
    }
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {attachments.map((att) =>
          att.kind === "image" ? (
            <button
              key={att.id}
              type="button"
              onClick={() => setLightboxImage({ src: att.dataUrl, title: att.name })}
              className="group relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-[#184468] bg-slate-100 cursor-pointer"
            >
              <img
                src={att.dataUrl}
                alt={att.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
              <span className="absolute bottom-1 right-1 left-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[9.5px] truncate text-right">
                {att.name}
              </span>
            </button>
          ) : (
            <a
              key={att.id}
              href={att.dataUrl}
              download={att.name}
              className="rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] p-2.5 flex items-center gap-2 text-xs text-[#0891b2] hover:bg-cyan-50 transition-colors"
            >
              <Paperclip className="w-4 h-4 shrink-0" />
              <span className="truncate font-bold">{att.name}</span>
            </a>
          )
        )}
      </div>
    );
  };

  const isMinistryTheme = isEmployeeMobile && !isIsolatedOfficer && !embeddedInOwnerCenter;
  const accentBtnClass = isMinistryTheme
    ? "bg-[#0b5345] hover:bg-[#08453a] text-white"
    : "bg-[#0891b2] hover:bg-[#0284c7] text-white";

  if (loading) {
    return (
      <div dir="rtl" className="p-8 flex items-center justify-center">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] px-4 py-3 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-200">
          <div className="w-4 h-4 rounded-full border-2 border-[#0b5345] border-t-transparent animate-spin" />
          <span>جارٍ تحميل نظام إدارة الصيانة...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div dir="rtl" className="p-6 max-w-xl mx-auto">
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <div className="text-sm font-black text-rose-900">{error}</div>
          <button
            type="button"
            onClick={() => void loadSummary(false)}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (summary && !summary.canAccessSection) {
    return (
      <div dir="rtl" className="p-6 max-w-xl mx-auto mt-6">
        <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            قسم الصيانة غير متاح حالياً
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            تم إيقاف قسم الصيانة أو عدم نشره لهذا التطبيق حالياً من قِبل مركز المالك. يرجى مراجعة المالك لتفعيل القسم أو منح الصلاحية المناسبة.
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${accentBtnClass}`}
            >
              العودة
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`flex flex-col min-h-full ${
        isMinistryTheme
          ? "bg-[#edf4f3]"
          : embeddedInOwnerCenter
          ? ""
          : "p-4 sm:p-6 max-w-7xl mx-auto w-full"
      }`}
    >
      <div className={isMinistryTheme ? "p-3.5 space-y-3.5 flex-1" : "space-y-4 flex-1"}>
        {/* Toast Banner */}
        {toast && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 shadow-sm ${
              toast.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section Header */}
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isMinistryTheme
              ? "bg-white border-[#dceae6] shadow-[0_3px_10px_rgba(11,83,69,0.06)]"
              : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#184468]"
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {onBack && !isMinistryTheme && !isIsolatedOfficer && !embeddedInOwnerCenter && (
                <button
                  type="button"
                  onClick={onBack}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 text-slate-700 dark:text-slate-200 cursor-pointer"
                  aria-label="رجوع"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isMinistryTheme
                    ? "bg-[#e7f3f0] text-[#0b5345]"
                    : "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300"
                }`}
              >
                <Wrench className="w-5 h-5" />
              </span>
              <div>
                <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{config?.sectionTitle || "إدارة الصيانة"}</span>
                  {summary?.isOfficer && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      مسؤول الصيانة
                    </span>
                  )}
                  {summary?.isMaintenanceOnly && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-cyan-300 text-[10px] font-bold">
                      واجهة الصيانة المخصصة فقط
                    </span>
                  )}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  {config?.sectionDescription ||
                    "استقبال بلاغات الأعطال ومتابعة التنفيذ والمشاريع طويلة المدة وتوثيق الإنجاز بالصور."}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadSummary(true)}
              disabled={refreshing}
              className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#06182c] hover:bg-slate-100 border border-slate-200 dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
            {canSubmit && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors ${accentBtnClass}`}
              >
                <Plus className="w-4 h-4" />
                <span>تقديم بلاغ عطل جديد</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { label: "إجمالي البلاغات", value: summary.stats.total, tone: "text-slate-900 dark:text-white", border: "border-slate-200 dark:border-[#184468]" },
              { label: "بلاغات جديدة", value: summary.stats.newCount, tone: "text-sky-700 dark:text-sky-300", border: "border-sky-200 dark:border-sky-500/30" },
              { label: "قيد المعالجة", value: summary.stats.inProgressCount, tone: "text-amber-700 dark:text-amber-300", border: "border-amber-200 dark:border-amber-500/30" },
              { label: "مشاريع طويلة المدة", value: summary.stats.projectsCount, tone: "text-indigo-700 dark:text-indigo-300", border: "border-indigo-200 dark:border-indigo-500/30" },
              { label: "مغلقة وموثّقة", value: summary.stats.closedCount, tone: "text-emerald-700 dark:text-emerald-300", border: "border-emerald-200 dark:border-emerald-500/30" },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={`rounded-2xl bg-white dark:bg-[#081d33] border ${kpi.border} p-3 text-right`}
              >
                <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`text-xl font-black font-mono tabular-nums mt-1 ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Filter Bar + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: "all", label: "الكل" },
                { id: "new", label: "جديدة" },
                { id: "in_progress", label: "قيد المعالجة" },
                { id: "project", label: "المشاريع طويلة المدة" },
                { id: "closed", label: "المغلقة" },
              ] as const
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`h-8 px-3 rounded-xl text-[11px] font-black shrink-0 cursor-pointer transition-colors ${
                    active
                      ? isMinistryTheme
                        ? "bg-[#0b5345] text-white"
                        : "bg-[#0a2540] text-white dark:bg-[#0891b2]"
                      : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#184468]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالكود، الموقع، العطل..."
              className="w-full h-9 pr-8 pl-3 rounded-xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
            />
          </div>
        </div>

        {/* Main Content: Ticket Details OR List */}
        {selectedTicket ? (
          <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] overflow-hidden shadow-xs">
            {/* Detail Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#06182c]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTicketId(null)}
                    className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>عودة للقائمة</span>
                  </button>
                  <span className="font-mono text-xs font-black text-slate-700 dark:text-cyan-300 bg-slate-200/70 dark:bg-cyan-950/70 px-2 py-0.5 rounded-md">
                    {selectedTicket.code}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-md border text-[11px] font-black ${
                      STATUS_META[selectedTicket.status]?.badgeClass || ""
                    }`}
                  >
                    {STATUS_META[selectedTicket.status]?.label || selectedTicket.status}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                      PRIORITY_META[selectedTicket.priority]?.className || ""
                    }`}
                  >
                    الأولوية: {PRIORITY_META[selectedTicket.priority]?.label}
                  </span>
                </div>
                <h2 className="text-base font-black text-slate-900 dark:text-white pt-1">
                  {selectedTicket.title}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0891b2]" />
                    {selectedTicket.location}
                  </span>
                  <span className="flex items-center gap-1">
                    <Wrench className="w-3.5 h-3.5 text-[#0891b2]" />
                    {selectedTicket.category}
                  </span>
                  <span className="flex items-center gap-1">
                    <UserIcon className="w-3.5 h-3.5 text-[#0891b2]" />
                    المبلّغ: {selectedTicket.reporterName} ({selectedTicket.reporterEmployeeId})
                  </span>
                  <span className="flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(selectedTicket.createdAt).toLocaleString("ar-SA")}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-5">
              {/* Authorized Actions Toolbar (Hidden if Employee lacks permission) */}
              {selectedTicket.status !== "closed" && (canEdit || canConvert || canAddUpdates || canClose) ? (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 ml-1">
                    إجراءات المتابعة والتنفيذ:
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openActionModalForTicket(selectedTicket, "update_status")}
                      className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>تحديث الحالة / ملاحظة</span>
                    </button>
                  )}
                  {canConvert && (
                    <button
                      type="button"
                      onClick={() => openActionModalForTicket(selectedTicket, "convert_project")}
                      className="h-8 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>
                        {selectedTicket.isProject ? "تعديل بيانات المشروع" : "تحويل لمشروع طويل المدة"}
                      </span>
                    </button>
                  )}
                  {selectedTicket.isProject && canAddUpdates && (
                    <button
                      type="button"
                      onClick={() => openActionModalForTicket(selectedTicket, "add_project_update")}
                      className="h-8 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>إضافة تقرير وصور للمشروع</span>
                    </button>
                  )}
                  {canClose && (
                    <button
                      type="button"
                      onClick={() => openActionModalForTicket(selectedTicket, "close_ticket")}
                      className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>توثيق الإنجاز وإغلاق البلاغ</span>
                    </button>
                  )}
                </div>
              ) : selectedTicket.status !== "closed" && !canClose ? (
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-[11.5px] font-bold text-sky-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-sky-700" />
                  <span>
                    وضع المتابعة: يمكنك متابعة مراحل تنفيذ بلاغك لحظة بلحظة. إغلاق البلاغ مقتصر على مسؤول الصيانة المختص بعد توثيق الإنجاز بالصور.
                  </span>
                </div>
              ) : null}

              {/* Approve Closure CTA */}
              {selectedTicket.status === "closed" &&
                selectedTicket.closing &&
                !selectedTicket.closing.approvedAt &&
                canApprove && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-900">
                      تم إغلاق البلاغ وتوثيقه بواسطة ({selectedTicket.closing.closedByName}) وبانتظار الاعتماد الرسمي.
                    </div>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleApproveTicket(selectedTicket)}
                      className="h-8 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>اعتماد الإنجاز رسمياً</span>
                    </button>
                  </div>
                )}

              {/* Problem Description & Initial Photos */}
              <div className="space-y-2.5">
                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                  وصف المشكلة ومرفقات البلاغ
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5 whitespace-pre-wrap">
                  {selectedTicket.description}
                </p>
                {renderAttachmentGallery(
                  selectedTicket.reportAttachments,
                  "لا توجد صور أو مرفقات مضافة مع البلاغ."
                )}
              </div>

              {/* Long-Term Maintenance Project Section */}
              {selectedTicket.isProject && selectedTicket.project && (
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/40 dark:bg-indigo-950/25 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />
                      <div>
                        <div className="text-xs font-black text-indigo-950 dark:text-indigo-100">
                          {selectedTicket.project.title}
                        </div>
                        <div className="text-[11px] text-indigo-700 dark:text-indigo-300">
                          حالة التنفيذ: <strong>{PROJECT_STATUS_LABELS[selectedTicket.project.executionStatus]}</strong>
                          {selectedTicket.project.contractorOrTeam
                            ? ` · الجهة المنفذة: ${selectedTicket.project.contractorOrTeam}`
                            : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-indigo-900 dark:text-indigo-200">
                      <span className="flex items-center gap-1 bg-white dark:bg-[#081d33] px-2.5 py-1 rounded-lg border border-indigo-200">
                        <Calendar className="w-3.5 h-3.5" />
                        البداية: {selectedTicket.project.startDate}
                      </span>
                      <span className="flex items-center gap-1 bg-white dark:bg-[#081d33] px-2.5 py-1 rounded-lg border border-indigo-200">
                        <Calendar className="w-3.5 h-3.5" />
                        النهاية: {selectedTicket.project.endDate}
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-black text-indigo-900 dark:text-indigo-200">
                      <span>نسبة إنجاز المشروع</span>
                      <span className="font-mono tabular-nums">{selectedTicket.project.progressPercent}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-indigo-100 dark:bg-indigo-950 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-indigo-600 to-cyan-500 transition-all"
                        style={{ width: `${selectedTicket.project.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Project Continuous Reports & Photos */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-indigo-950 dark:text-indigo-100">
                        تقارير وصور متابعة تنفيذ المشروع ({selectedTicket.project.updates.length})
                      </span>
                      {canAddUpdates && selectedTicket.status !== "closed" && (
                        <button
                          type="button"
                          onClick={() => openActionModalForTicket(selectedTicket, "add_project_update")}
                          className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إضافة تقرير متابعة</span>
                        </button>
                      )}
                    </div>

                    {selectedTicket.project.updates.length === 0 ? (
                      <div className="rounded-xl bg-white/80 dark:bg-[#081d33] border border-indigo-200/70 p-3 text-center text-[11px] text-slate-500">
                        لم يتم إضافة تقارير متابعة للمشروع بعد.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedTicket.project.updates.map((upd) => (
                          <div
                            key={upd.id}
                            className="rounded-xl bg-white dark:bg-[#081d33] border border-indigo-200/80 dark:border-indigo-500/30 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-black text-slate-900 dark:text-white">
                                {upd.title}
                              </div>
                              <div className="flex items-center gap-2 text-[10.5px] font-bold">
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 font-mono">
                                  {upd.progressPercent}%
                                </span>
                                <span className="text-slate-500 font-mono tabular-nums">{upd.date}</span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                              {upd.reportText}
                            </p>
                            <div className="text-[10.5px] text-slate-500">
                              أعدّه: {upd.authorName} · حالة التنفيذ: {PROJECT_STATUS_LABELS[upd.statusSnapshot]}
                            </div>
                            {upd.attachments.length > 0 && renderAttachmentGallery(upd.attachments)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Completion & Closing Report Section */}
              {selectedTicket.closing && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                      <FileCheck2 className="w-5 h-5" />
                      <span className="text-xs font-black">تقرير توثيق الإنجاز وإغلاق البلاغ</span>
                    </div>
                    {selectedTicket.closing.approvedAt ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-700 text-white text-[10.5px] font-black">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        معتمد بواسطة {selectedTicket.closing.approvedByName}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                        مغلق — بانتظار الاعتماد
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-950 dark:text-emerald-100 bg-white/90 dark:bg-[#081d33] border border-emerald-200/80 rounded-xl p-3 leading-relaxed whitespace-pre-wrap">
                    {selectedTicket.closing.completionReport}
                  </p>
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center gap-3">
                    <span>تم الإغلاق بواسطة: <strong>{selectedTicket.closing.closedByName}</strong></span>
                    <span className="font-mono tabular-nums">
                      التاريخ: {new Date(selectedTicket.closing.closedAt).toLocaleString("ar-SA")}
                    </span>
                  </div>
                  {renderAttachmentGallery(
                    selectedTicket.closing.finalPhotos,
                    "لا توجد صور نهائية مرفقة."
                  )}
                </div>
              )}

              {/* Complete Immutable Stage History (Timeline) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#184468]">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-100">
                  <History className="w-4 h-4 text-[#0891b2]" />
                  <span>سجل جميع مراحل البلاغ والمشروع ({selectedTicket.timeline.length})</span>
                </div>
                <div className="space-y-2">
                  {[...selectedTicket.timeline].reverse().map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200/80 dark:border-[#184468] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-[11px] font-black text-slate-900 dark:text-white">
                          <span className="w-2 h-2 rounded-full bg-[#0891b2]" />
                          <span>{TIMELINE_ACTION_LABELS[log.action] || log.action}</span>
                          <span className="text-slate-500 font-semibold">· {log.actorName}</span>
                          {log.attachmentsCount && log.attachmentsCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[10px]">
                              {log.attachmentsCount} مرفق
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 pr-4">{log.note}</p>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono tabular-nums shrink-0 pr-4 sm:pr-0">
                        {new Date(log.timestamp).toLocaleString("ar-SA")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] p-10 text-center space-y-3">
            <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-sm font-black text-slate-700 dark:text-slate-200">
              لا توجد بلاغات صيانة مطابقة حالياً
            </div>
            <p className="text-xs text-slate-500">
              {canSubmit
                ? "يمكنك تقديم بلاغ عطل جديد مع إرفاق الصور وتحديد الموقع وسيتم إشعار مسؤول الصيانة فوراً."
                : "ستظهر هنا جميع البلاغات والمشاريع فور إرسالها."}
            </p>
            {canSubmit && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${accentBtnClass}`}
              >
                <Plus className="w-4 h-4" />
                <span>تقديم أول بلاغ صيانة</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredTickets.map((ticket) => {
              const st = STATUS_META[ticket.status] || STATUS_META.new;
              const pr = PRIORITY_META[ticket.priority] || PRIORITY_META.medium;
              const thumb = ticket.reportAttachments.find((a) => a.kind === "image");
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className="text-right rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] hover:border-[#0891b2] p-4 space-y-2.5 shadow-xs transition-all cursor-pointer flex flex-col justify-between"
                >
                  <div className="space-y-2 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-black text-slate-700 dark:text-cyan-300 bg-slate-100 dark:bg-[#06182c] px-2 py-0.5 rounded-md">
                          {ticket.code}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10.5px] font-black ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${pr.className}`}>
                        {pr.label}
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0 space-y-1">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white line-clamp-1">
                          {ticket.title}
                        </h3>
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {ticket.description}
                        </p>
                      </div>
                      {thumb && (
                        <img
                          src={thumb.dataUrl}
                          alt={thumb.name}
                          className="w-16 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      )}
                    </div>

                    {ticket.isProject && ticket.project && (
                      <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10.5px] font-black text-indigo-900 dark:text-indigo-200">
                          <span className="flex items-center gap-1">
                            <FolderKanban className="w-3.5 h-3.5" />
                            مشروع ({ticket.project.startDate} ← {ticket.project.endDate})
                          </span>
                          <span className="font-mono">{ticket.project.progressPercent}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-indigo-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${ticket.project.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="w-full pt-2 border-t border-slate-100 dark:border-[#184468] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-[#0891b2] shrink-0" />
                      {ticket.location} · {ticket.category}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {new Date(ticket.updatedAt || ticket.createdAt).toLocaleDateString("ar-SA")}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isMinistryTheme && <EmployeeBottomWave />}

      {/* ================================================================= */}
      {/* MODAL 1: SUBMIT NEW FAULT REPORT                                  */}
      {/* ================================================================= */}
      {createOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleSubmitNewTicket}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] shadow-2xl overflow-hidden my-auto"
          >
            <div className="px-4 py-3.5 bg-[#0b5345] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <Wrench className="w-4 h-4" />
                <span>تقديم بلاغ عطل صيانة جديد</span>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[78vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1">
                  عنوان العطل *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: عطل في جهاز التكييف المركزي أو تسرب مياه"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1">
                    تصنيف العطل
                  </label>
                  <select
                    value={newCategory || config?.categories?.[0] || "أخرى"}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                  >
                    {(config?.categories || ["كهرباء", "تكييف", "سباكة", "مباني وأبواب", "سلامة وإطفاء", "أخرى"]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1">
                    درجة الأولوية
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as MaintenancePriority)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="low">منخفضة</option>
                    <option value="medium">متوسطة</option>
                    <option value="high">عالية</option>
                    <option value="urgent">عاجلة</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1">
                  موقع العطل بدقة *
                </label>
                <input
                  type="text"
                  required
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="مثال: الدور الثاني - الممر الشرقي - غرفة الكهرباء"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1">
                  وصف المشكلة *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="اشرح تفاصيل العطل وأي ملاحظات تساعد مسؤول الصيانة..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Photo / File Upload */}
              <div className="space-y-2">
                <label className="block text-xs font-black text-slate-700 dark:text-slate-200">
                  إرفاق صور العطل (اختياري)
                </label>
                <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-slate-300 dark:border-[#184468] hover:border-[#0b5345] bg-slate-50 dark:bg-[#06182c] text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <Camera className="w-4 h-4 text-[#0b5345]" />
                  <span>التقاط صورة أو اختيار صور من الجهاز</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    multiple
                    className="hidden"
                    onChange={async (ev) => {
                      const items = await readFilesAsAttachments(ev.target.files);
                      if (items.length > 0) setNewAttachments((prev) => [...prev, ...items].slice(0, 8));
                      ev.target.value = "";
                    }}
                  />
                </label>
                {newAttachments.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {newAttachments.map((att) => (
                      <div key={att.id} className="relative rounded-xl overflow-hidden border border-slate-200">
                        {att.kind === "image" ? (
                          <img src={att.dataUrl} alt={att.name} className="w-full h-20 object-cover" />
                        ) : (
                          <div className="h-20 flex flex-col items-center justify-center p-2 bg-slate-50 text-[10px]">
                            <FileText className="w-5 h-5 text-slate-500" />
                            <span className="truncate w-full text-center">{att.name}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setNewAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3.5 border-t border-slate-200 dark:border-[#184468] flex items-center justify-end gap-2 bg-slate-50 dark:bg-[#06182c]">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-9 px-4 rounded-xl bg-white dark:bg-[#081d33] border border-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submittingNew}
                className={`h-9 px-4 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${accentBtnClass}`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingNew ? "جارٍ الإرسال..." : "إرسال بلاغ الصيانة"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: UPDATE STATUS / ADD PROGRESS NOTE                        */}
      {/* ================================================================= */}
      {activeActionModal === "update_status" && selectedTicket && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setActiveActionModal(null)}
        >
          <form
            onSubmit={handleUpdateStatusSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-amber-600 text-white flex items-center justify-between">
              <span className="text-sm font-black">تحديث حالة البلاغ ({selectedTicket.code})</span>
              <button type="button" onClick={() => setActiveActionModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">الحالة الجديدة</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as MaintenanceTicketStatus)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  >
                    <option value="new">بلاغ جديد</option>
                    <option value="in_progress">قيد المعالجة</option>
                    <option value="project">مشروع صيانة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الأولوية</label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as MaintenancePriority)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  >
                    <option value="low">منخفضة</option>
                    <option value="medium">متوسطة</option>
                    <option value="high">عالية</option>
                    <option value="urgent">عاجلة</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ملاحظة المتابعة (تُسجَّل في السجل)</label>
                <textarea
                  rows={3}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="اكتب ما تم فحصه أو الإجراء الجاري تنفيذه..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <label className="flex items-center justify-center gap-2 h-10 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 cursor-pointer">
                <ImageIcon className="w-4 h-4" />
                <span>إرفاق صور متابعة ({editAttachments.length})</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  multiple
                  className="hidden"
                  onChange={async (ev) => {
                    const items = await readFilesAsAttachments(ev.target.files);
                    if (items.length > 0) setEditAttachments((p) => [...p, ...items].slice(0, 6));
                    ev.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveActionModal(null)}
                className="h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
              >
                {actionBusy ? "جارٍ الحفظ..." : "حفظ التحديث"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: CONVERT TO LONG-TERM MAINTENANCE PROJECT                 */}
      {/* ================================================================= */}
      {activeActionModal === "convert_project" && selectedTicket && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setActiveActionModal(null)}
        >
          <form
            onSubmit={handleConvertProjectSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-indigo-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <FolderKanban className="w-4 h-4" />
                <span>تحويل إلى مشروع صيانة طويل المدة</span>
              </div>
              <button type="button" onClick={() => setActiveActionModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">اسم مشروع الصيانة *</label>
                <input
                  type="text"
                  required
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">تاريخ البداية *</label>
                  <input
                    type="date"
                    required
                    value={projStartDate}
                    onChange={(e) => setProjStartDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">تاريخ النهاية المتوقع *</label>
                  <input
                    type="date"
                    required
                    value={projEndDate}
                    onChange={(e) => setProjEndDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">حالة التنفيذ</label>
                  <select
                    value={projStatus}
                    onChange={(e) => setProjStatus(e.target.value as MaintenanceProjectExecutionStatus)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  >
                    <option value="planned">مخطط للتنفيذ</option>
                    <option value="in_progress">قيد التنفيذ</option>
                    <option value="on_hold">متوقف مؤقتاً</option>
                    <option value="completed">مكتمل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الجهة المنفذة / المقاول</label>
                  <input
                    type="text"
                    value={projContractor}
                    onChange={(e) => setProjContractor(e.target.value)}
                    placeholder="اختياري (شركة الصيانة أو الفريق الفني)"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>نسبة الإنجاز الأولية</span>
                  <span className="font-mono text-indigo-700">{projProgress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={projProgress}
                  onChange={(e) => setProjProgress(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveActionModal(null)}
                className="h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="h-9 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black cursor-pointer"
              >
                {actionBusy ? "جارٍ التحويل..." : "حفظ واعتماد المشروع"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: ADD CONTINUOUS PROJECT PROGRESS REPORT & PHOTOS          */}
      {/* ================================================================= */}
      {activeActionModal === "add_project_update" && selectedTicket && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setActiveActionModal(null)}
        >
          <form
            onSubmit={handleAddProjectUpdateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#0891b2] text-white flex items-center justify-between">
              <span className="text-sm font-black">إضافة تقرير وصور متابعة للمشروع</span>
              <button type="button" onClick={() => setActiveActionModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold mb-1">عنوان المرحلة / التحديث</label>
                <input
                  type="text"
                  value={updTitle}
                  onChange={(e) => setUpdTitle(e.target.value)}
                  placeholder="مثال: إنجاز أعمال التمديدات الكهربائية للمرحلة الثانية"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">تقرير المتابعة والعمل المنجز *</label>
                <textarea
                  required
                  rows={3}
                  value={updReport}
                  onChange={(e) => setUpdReport(e.target.value)}
                  placeholder="تفاصيل الأعمال المنجزة في هذه المرحلة والملاحظات الفنية..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">حالة تنفيذ المشروع</label>
                  <select
                    value={updStatus}
                    onChange={(e) => setUpdStatus(e.target.value as MaintenanceProjectExecutionStatus)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  >
                    <option value="planned">مخطط للتنفيذ</option>
                    <option value="in_progress">قيد التنفيذ</option>
                    <option value="on_hold">متوقف مؤقتاً</option>
                    <option value="completed">مكتمل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">تحديث تاريخ النهاية (اختياري)</label>
                  <input
                    type="date"
                    value={updEndDate}
                    onChange={(e) => setUpdEndDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>نسبة الإنجاز المحدّثة</span>
                  <span className="font-mono text-[#0891b2]">{updProgress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={updProgress}
                  onChange={(e) => setUpdProgress(Number(e.target.value))}
                  className="w-full accent-[#0891b2]"
                />
              </div>
              <div className="space-y-2">
                <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-cyan-300 text-xs font-bold text-[#0891b2] cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>إرفاق صور وتقارير متابعة المشروع ({updAttachments.length})</span>
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx"
                    multiple
                    className="hidden"
                    onChange={async (ev) => {
                      const items = await readFilesAsAttachments(ev.target.files);
                      if (items.length > 0) setUpdAttachments((p) => [...p, ...items].slice(0, 8));
                      ev.target.value = "";
                    }}
                  />
                </label>
                {updAttachments.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {updAttachments.map((att) => (
                      <div key={att.id} className="relative rounded-xl overflow-hidden border border-slate-200">
                        {att.kind === "image" ? (
                          <img src={att.dataUrl} alt={att.name} className="w-full h-16 object-cover" />
                        ) : (
                          <div className="h-16 flex items-center justify-center p-1 text-[10px] truncate">{att.name}</div>
                        )}
                        <button
                          type="button"
                          onClick={() => setUpdAttachments((p) => p.filter((x) => x.id !== att.id))}
                          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveActionModal(null)}
                className="h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer"
              >
                {actionBusy ? "جارٍ الحفظ..." : "إضافة التقرير للمشروع"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 5: CLOSE TICKET WITH COMPLETION REPORT & MANDATORY PHOTOS   */}
      {/* ================================================================= */}
      {activeActionModal === "close_ticket" && selectedTicket && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setActiveActionModal(null)}
        >
          <form
            onSubmit={handleCloseTicketSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <CheckCircle2 className="w-4 h-4" />
                <span>توثيق الإنجاز وإغلاق البلاغ ({selectedTicket.code})</span>
              </div>
              <button type="button" onClick={() => setActiveActionModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] font-bold text-emerald-900">
                عند إغلاق البلاغ سيصل إشعار فوري إلى المالك وإلى الموظف صاحب البلاغ ({selectedTicket.reporterName}) متضمناً تقرير الإنجاز والصور النهائية.
              </div>
              <div>
                <label className="block text-xs font-black mb-1">تقرير الإنجاز النهائي *</label>
                <textarea
                  required
                  rows={4}
                  value={closeReport}
                  onChange={(e) => setCloseReport(e.target.value)}
                  placeholder="اشرح الأعمال المنفذة وتأكيد إصلاح العطل بالكامل..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-black">
                  صور توثيق الإنجاز النهائية {config?.requireClosingPhotos ? "(إلزامي صورة واحدة على الأقل *)" : "(اختياري)"}
                </label>
                <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 text-xs font-bold text-emerald-800 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>التقاط أو إرفاق صور الإنجاز ({closePhotos.length})</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={async (ev) => {
                      const items = await readFilesAsAttachments(ev.target.files);
                      if (items.length > 0) setClosePhotos((p) => [...p, ...items].slice(0, 8));
                      ev.target.value = "";
                    }}
                  />
                </label>
                {closePhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {closePhotos.map((att) => (
                      <div key={att.id} className="relative rounded-xl overflow-hidden border border-emerald-200">
                        <img src={att.dataUrl} alt={att.name} className="w-full h-20 object-cover" />
                        <button
                          type="button"
                          onClick={() => setClosePhotos((p) => p.filter((x) => x.id !== att.id))}
                          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveActionModal(null)}
                className="h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? "جارٍ التوثيق..." : "اعتماد الإغلاق وإرسال الإشعارات"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox Image Viewer */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="max-w-3xl w-full flex items-center justify-between text-white mb-2">
            <span className="text-xs font-bold truncate">{lightboxImage.title}</span>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.title}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
