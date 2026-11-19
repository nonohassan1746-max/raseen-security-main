import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  Database,
  Download,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Upload,
  Users,
  Video,
  Wrench,
  X,
} from "lucide-react";
import {
  DynamicAttachmentItem,
  DynamicAttachmentKind,
  DynamicFieldDefinition,
  DynamicModuleDefinition,
  DynamicModuleIcon,
  DynamicModuleRecord,
  DynamicRequestStatus,
  DynamicRequestTemplate,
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

const REQUEST_STATUS_META: Record<
  DynamicRequestStatus,
  { label: string; colorClass: string }
> = {
  new: {
    label: "جديد",
    colorClass: "text-sky-700 dark:text-sky-300",
  },
  in_progress: {
    label: "قيد التنفيذ",
    colorClass: "text-amber-700 dark:text-amber-300",
  },
  approved: {
    label: "معتمد",
    colorClass: "text-emerald-700 dark:text-emerald-300",
  },
  completed: {
    label: "مكتمل",
    colorClass: "text-teal-700 dark:text-teal-300",
  },
  rejected: {
    label: "مرفوض",
    colorClass: "text-rose-700 dark:text-rose-300",
  },
};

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
    case "Camera":
      return Camera;
    case "Wrench":
      return Wrench;
    case "Briefcase":
      return Briefcase;
    case "Paperclip":
      return Paperclip;
    case "Video":
      return Video;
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

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 ك.ب";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

function getAcceptForKinds(kinds: DynamicAttachmentKind[]): string {
  const accepts: string[] = [];
  if (kinds.includes("image")) accepts.push("image/*");
  if (kinds.includes("video")) accepts.push("video/*");
  if (kinds.includes("file")) {
    accepts.push(".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip");
  }
  return accepts.join(",");
}

export const DynamicModuleView: React.FC<DynamicModuleViewProps> = ({ module, onBack }) => {
  const { user } = useAuth();
  const [liveModule, setLiveModule] = useState<DynamicModuleDefinition>(module);
  const [records, setRecords] = useState<DynamicModuleRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DynamicModuleRecord | null>(null);
  const [activeRequestTypeId, setActiveRequestTypeId] = useState<string>("");
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [formAttachments, setFormAttachments] = useState<DynamicAttachmentItem[]>([]);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Attachments Viewer Modal
  const [viewerRecord, setViewerRecord] = useState<DynamicModuleRecord | null>(null);

  // Status Change Modal
  const [statusTarget, setStatusTarget] = useState<DynamicModuleRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<DynamicRequestStatus>("in_progress");
  const [statusNote, setStatusNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<DynamicModuleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);

  const generalUploadInputRef = useRef<HTMLInputElement | null>(null);
  const generalCameraInputRef = useRef<HTMLInputElement | null>(null);
  const generalVideoCameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLiveModule(module);
  }, [module]);

  const callerRole: DynamicRole =
    user?.role === "owner" ? "owner" : user?.role === "manager" ? "manager" : "employee";
  const isPrimaryMgr = isPrimaryManagerUser(user);
  const roleBlockedByPrimary =
    callerRole === "manager" && Boolean(liveModule.permissions.primaryManagerOnly) && !isPrimaryMgr;

  const isRolePermittedForReq = useCallback(
    (
      action: "view" | "create" | "edit" | "delete" | "status",
      reqTemplate?: DynamicRequestTemplate | null
    ): boolean => {
      if (roleBlockedByPrimary) return false;
      const base = liveModule.permissions;
      const ov = reqTemplate?.permissions;
      const visible =
        ov?.visibleToRoles && ov.visibleToRoles.length > 0 ? ov.visibleToRoles : base.visibleToRoles;
      if (!visible.includes(callerRole)) return false;
      if (action === "view") return true;
      const list =
        action === "create"
          ? ov?.allowCreateRoles ?? base.allowCreateRoles
          : action === "edit"
          ? ov?.allowEditRoles ?? base.allowEditRoles
          : action === "delete"
          ? ov?.allowDeleteRoles ?? base.allowDeleteRoles
          : ov?.allowStatusChangeRoles ?? base.allowStatusChangeRoles ?? ["owner", "manager"];
      return (list || []).includes(callerRole);
    },
    [callerRole, liveModule.permissions, roleBlockedByPrimary]
  );

  const enabledRequestTypes = useMemo(
    () =>
      (liveModule.requestTypes || [])
        .filter((rt) => rt.enabled && isRolePermittedForReq("view", rt))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [liveModule.requestTypes, isRolePermittedForReq]
  );

  const creatableRequestTypes = useMemo(
    () => enabledRequestTypes.filter((rt) => isRolePermittedForReq("create", rt)),
    [enabledRequestTypes, isRolePermittedForReq]
  );

  const canCreateGeneral =
    (liveModule.fields || []).length > 0 && isRolePermittedForReq("create", null);
  const canCreateAny = creatableRequestTypes.length > 0 || canCreateGeneral;

  const activeRequestTemplate = useMemo(
    () => enabledRequestTypes.find((rt) => rt.id === activeRequestTypeId) || null,
    [enabledRequestTypes, activeRequestTypeId]
  );

  const activeFormFields = useMemo(() => {
    const raw = activeRequestTemplate ? activeRequestTemplate.fields : liveModule.fields || [];
    return [...raw].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [activeRequestTemplate, liveModule.fields]);

  const activeAllowAttachments = activeRequestTemplate
    ? activeRequestTemplate.allowAttachments
    : liveModule.allowAttachments !== false;
  const activeAllowedAttachmentKinds: DynamicAttachmentKind[] = activeRequestTemplate
    ? activeRequestTemplate.allowedAttachmentKinds || ["image", "video", "file"]
    : liveModule.allowedAttachmentKinds || ["image", "video", "file"];
  const activeMaxAttachments = activeRequestTemplate
    ? activeRequestTemplate.maxAttachments || 10
    : liveModule.maxAttachments || 10;

  const canModifyRecord = (
    rec: DynamicModuleRecord,
    mode: "edit" | "delete" | "status"
  ): boolean => {
    const rt = rec.requestTypeId
      ? (liveModule.requestTypes || []).find((t) => t.id === rec.requestTypeId) || null
      : null;
    if (!isRolePermittedForReq(mode, rt)) return false;
    if (mode !== "status" && callerRole === "employee" && liveModule.permissions.employeeScope === "own_records") {
      return rec.createdByUserId === user?.id;
    }
    return true;
  };

  const hasEmployeeField = useMemo(() => {
    const inMain = (liveModule.fields || []).some((f) => f.type === "employee_select");
    const inReqs = (liveModule.requestTypes || []).some((rt) =>
      (rt.fields || []).some((f) => f.type === "employee_select")
    );
    return inMain || inReqs;
  }, [liveModule.fields, liveModule.requestTypes]);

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
        if (data.module) setLiveModule(data.module);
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
    setSelectedTypeFilter("all");
    setSelectedStatusFilter("all");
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

  const displayFieldsForFilter = useMemo(() => {
    if (selectedTypeFilter !== "all") {
      const req = enabledRequestTypes.find((t) => t.id === selectedTypeFilter);
      if (req) {
        return [...(req.fields || [])]
          .filter((f) => f.showInTable !== false)
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      }
    }
    // Union of main table fields + primary fields of enabled request types (limit 4 columns cleanly)
    const map = new Map<string, DynamicFieldDefinition>();
    for (const f of liveModule.fields || []) {
      if (f.showInTable !== false && !map.has(f.key)) map.set(f.key, f);
    }
    if (map.size === 0 && enabledRequestTypes.length > 0) {
      for (const f of enabledRequestTypes[0].fields || []) {
        if (f.showInTable !== false && !map.has(f.key)) map.set(f.key, f);
      }
    }
    return Array.from(map.values()).slice(0, 5);
  }, [selectedTypeFilter, enabledRequestTypes, liveModule.fields]);

  const hasAnyStatusWorkflow = useMemo(
    () =>
      Boolean(liveModule.enableStatusWorkflow) ||
      enabledRequestTypes.some((rt) => Boolean(rt.enableStatusWorkflow)) ||
      records.some((r) => Boolean(r.status)),
    [liveModule.enableStatusWorkflow, enabledRequestTypes, records]
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (selectedTypeFilter !== "all" && rec.requestTypeId !== selectedTypeFilter) {
        return false;
      }
      if (selectedStatusFilter !== "all" && rec.status !== selectedStatusFilter) {
        return false;
      }
      if (!q) return true;
      if (rec.code.toLowerCase().includes(q)) return true;
      if (rec.createdByName.toLowerCase().includes(q)) return true;
      if ((rec.requestTypeTitle || "").toLowerCase().includes(q)) return true;
      if (rec.status && REQUEST_STATUS_META[rec.status]?.label.includes(q)) return true;
      if ((rec.attachments || []).some((a) => a.originalName.toLowerCase().includes(q))) {
        return true;
      }
      return Object.values(rec.values || {}).some((val) => {
        if (val === null || val === undefined) return false;
        if (Array.isArray(val)) {
          return val.some((att: any) =>
            String(att?.originalName || "").toLowerCase().includes(q)
          );
        }
        return String(val).toLowerCase().includes(q);
      });
    });
  }, [records, search, selectedTypeFilter, selectedStatusFilter]);

  const buildInitialFormValues = (
    fieldsList: DynamicFieldDefinition[],
    rec?: DynamicModuleRecord | null
  ) => {
    const init: Record<string, any> = {};
    for (const f of fieldsList) {
      if (rec && rec.values && rec.values[f.key] !== undefined) {
        init[f.key] = rec.values[f.key];
      } else if (f.type === "image" || f.type === "video" || f.type === "file" || f.type === "media") {
        init[f.key] = [];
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

  const openCreateModal = (reqTemplateId?: string) => {
    const targetReq = reqTemplateId
      ? creatableRequestTypes.find((r) => r.id === reqTemplateId) || null
      : creatableRequestTypes[0] && !canCreateGeneral
      ? creatableRequestTypes[0]
      : null;

    const targetId = targetReq ? targetReq.id : "";
    const fieldsList = targetReq ? targetReq.fields : liveModule.fields || [];
    setEditingRecord(null);
    setActiveRequestTypeId(targetId);
    setFormValues(buildInitialFormValues(fieldsList, null));
    setFormAttachments([]);
    setFeedback(null);
    setModalOpen(true);
  };

  const handleSwitchRequestTypeInModal = (nextReqId: string) => {
    setActiveRequestTypeId(nextReqId);
    const req = creatableRequestTypes.find((r) => r.id === nextReqId) || null;
    const fieldsList = req ? req.fields : liveModule.fields || [];
    setFormValues(buildInitialFormValues(fieldsList, null));
  };

  const openEditModal = (rec: DynamicModuleRecord) => {
    const targetReq = rec.requestTypeId
      ? (liveModule.requestTypes || []).find((t) => t.id === rec.requestTypeId) || null
      : null;
    const fieldsList = targetReq ? targetReq.fields : liveModule.fields || [];
    setEditingRecord(rec);
    setActiveRequestTypeId(targetReq ? targetReq.id : "");
    setFormValues(buildInitialFormValues(fieldsList, rec));
    setFormAttachments(Array.isArray(rec.attachments) ? rec.attachments : []);
    setFeedback(null);
    setModalOpen(true);
  };

  const uploadMediaFiles = async (
    files: FileList | null,
    targetFieldKey: string | null,
    allowedKinds: DynamicAttachmentKind[]
  ) => {
    if (!files || files.length === 0) return;
    const uploadScopeKey = targetFieldKey || "__general__";
    setUploadingKey(uploadScopeKey);
    setFeedback(null);

    try {
      const uploadedItems: DynamicAttachmentItem[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 50 * 1024 * 1024) {
          setFeedback({
            type: "error",
            text: `الملف "${file.name}" يتجاوز الحد الأقصى المسموح (50 ميجابايت).`,
          });
          continue;
        }
        const headers: Record<string, string> = {
          "Content-Type": file.type || "application/octet-stream",
          "x-file-name": encodeURIComponent(file.name),
          "x-module-id": liveModule.id,
        };
        if (activeRequestTypeId) headers["x-request-type-id"] = activeRequestTypeId;

        const res = await fetch("/api/dynamic-modules/upload", {
          method: "POST",
          headers,
          body: file,
        });
        const data = await safeReadJson<any>(res, {});
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: extractApiErrorMessage(res, data, `تعذر رفع الملف "${file.name}".`),
          });
          continue;
        }
        if (data.attachment) {
          if (!allowedKinds.includes(data.attachment.kind)) {
            setFeedback({
              type: "error",
              text: `نوع الملف "${file.name}" غير مفعّل ضمن أنواع المرفقات المسموحة هنا.`,
            });
            continue;
          }
          uploadedItems.push(data.attachment);
        }
      }

      if (uploadedItems.length > 0) {
        if (targetFieldKey) {
          setFormValues((prev) => {
            const existing = Array.isArray(prev[targetFieldKey]) ? prev[targetFieldKey] : [];
            return { ...prev, [targetFieldKey]: [...existing, ...uploadedItems].slice(0, 20) };
          });
        } else {
          setFormAttachments((prev) => [...prev, ...uploadedItems].slice(0, activeMaxAttachments));
        }
      }
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء رفع المرفقات إلى الخادم." });
    } finally {
      setUploadingKey(null);
    }
  };

  const handleToggleSectionTask = async (taskId: string, nextCompleted: boolean) => {
    setTogglingTaskId(taskId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(liveModule.id)}/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completed: nextCompleted }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: extractApiErrorMessage(res, data, "تعذر تحديث حالة المهمة."),
        });
        return;
      }
      if (data.module) {
        setLiveModule(data.module);
      }
      setFeedback({
        type: "success",
        text: data.message || (nextCompleted ? "تم إكمال المهمة." : "تم إعادة فتح المهمة."),
      });
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم لتحديث المهمة." });
    } finally {
      setTogglingTaskId(null);
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    for (const field of activeFormFields) {
      if (!field.required) continue;
      const val = formValues[field.key];
      const isMedia =
        field.type === "image" ||
        field.type === "video" ||
        field.type === "file" ||
        field.type === "media";
      if (isMedia) {
        if (!Array.isArray(val) || val.length === 0) {
          setFeedback({
            type: "error",
            text: `الحقل الإلزامي "${field.label}" يتطلب إرفاق ملف واحد على الأقل.`,
          });
          return;
        }
      } else if (field.type !== "boolean") {
        if (val === undefined || val === null || String(val).trim() === "") {
          setFeedback({
            type: "error",
            text: `الحقل "${field.label}" إلزامي ولا يمكن تركه فارغاً.`,
          });
          return;
        }
      }
    }

    setSaving(true);
    try {
      const endpoint = editingRecord
        ? `/api/dynamic-modules/${encodeURIComponent(liveModule.id)}/records/${encodeURIComponent(
            editingRecord.id
          )}`
        : `/api/dynamic-modules/${encodeURIComponent(liveModule.id)}/records`;
      const method = editingRecord ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestTypeId: activeRequestTypeId || null,
          values: formValues,
          attachments: activeAllowAttachments ? formAttachments : [],
        }),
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

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    setUpdatingStatus(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(liveModule.id)}/records/${encodeURIComponent(
          statusTarget.id
        )}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus, statusNote }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: extractApiErrorMessage(res, data, "تعذر تحديث حالة الطلب."),
        });
        return;
      }
      setStatusTarget(null);
      setStatusNote("");
      setFeedback({ type: "success", text: data.message || "تم تحديث حالة الطلب." });
      await fetchRecords(true);
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم." });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(liveModule.id)}/records/${encodeURIComponent(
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

  const getAllRecordAttachments = (rec: DynamicModuleRecord): DynamicAttachmentItem[] => {
    const all: DynamicAttachmentItem[] = [...(rec.attachments || [])];
    for (const val of Object.values(rec.values || {})) {
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === "object" && (item as any).fileName) {
            all.push(item as DynamicAttachmentItem);
          }
        }
      }
    }
    return all;
  };

  const getRecordFieldsForDisplay = (rec: DynamicModuleRecord): DynamicFieldDefinition[] => {
    if (rec.requestTypeId) {
      const rt = (liveModule.requestTypes || []).find((t) => t.id === rec.requestTypeId);
      if (rt) return [...(rt.fields || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return [...(liveModule.fields || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  };

  const formatCellDisplay = (
    field: DynamicFieldDefinition | undefined,
    raw: any
  ): string => {
    if (raw === null || raw === undefined || raw === "") return "—";
    if (Array.isArray(raw)) {
      return raw.length > 0 ? `${raw.length} مرفق` : "—";
    }
    if (field?.type === "boolean") return raw ? "نعم" : "لا";
    return String(raw);
  };

  const handleExportCsv = () => {
    const fieldsForCsv = displayFieldsForFilter;
    const header = [
      "الرمز",
      "النوع",
      "الحالة",
      ...fieldsForCsv.map((f) => f.label),
      "المرفقات",
      "أنشئ بواسطة",
      "التاريخ",
    ];
    const rows = filteredRecords.map((rec) => [
      rec.code,
      rec.requestTypeTitle || liveModule.title,
      rec.status ? REQUEST_STATUS_META[rec.status]?.label || rec.status : "—",
      ...fieldsForCsv.map((f) =>
        formatCellDisplay(f, rec.values?.[f.key]).replace(/"/g, '""')
      ),
      String(getAllRecordAttachments(rec).length),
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
    a.download = `raseen-${liveModule.slug || liveModule.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderAttachmentPreviewThumb = (
    att: DynamicAttachmentItem,
    onRemove?: () => void
  ) => {
    const mediaUrl = att.signedUrl || att.url;
    return (
      <div
        key={att.id}
        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {att.kind === "image" ? (
            <img
              src={mediaUrl}
              alt={att.originalName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#184468] shrink-0"
            />
          ) : att.kind === "video" ? (
            <div className="w-10 h-10 rounded-lg bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
              <Video className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#06182c] text-[#0891b2] flex items-center justify-center shrink-0">
              <FileIcon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
              {att.originalName}
            </div>
            <div className="text-[10px] text-slate-500 font-mono tabular-nums">
              {formatFileSize(att.sizeBytes)}
            </div>
          </div>
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 shrink-0 cursor-pointer"
            title="إزالة"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div dir="rtl" className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <header className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#0a2540] text-cyan-300 border border-cyan-500/35 flex items-center justify-center shrink-0">
            {renderDynamicModuleIcon(liveModule.icon, "w-5 h-5")}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
              <span>قسم ديناميكي متزامن</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{records.length} سجل / طلب</span>
              {enabledRequestTypes.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {enabledRequestTypes.length} نماذج طلبات
                  </span>
                </>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white">
              {liveModule.title}
            </h1>
            {liveModule.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {liveModule.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fetchRecords(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0891b2] ${refreshing ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>تصدير CSV</span>
            </button>
          )}
          {creatableRequestTypes.map((rt) => (
            <button
              key={rt.id}
              type="button"
              onClick={() => openCreateModal(rt.id)}
              className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {renderDynamicModuleIcon(rt.icon, "w-3.5 h-3.5")}
              <span>+ {rt.title}</span>
            </button>
          ))}
          {canCreateGeneral && (
            <button
              type="button"
              onClick={() => openCreateModal("")}
              className="h-9 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-cyan-300" />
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

      {/* Section Instructions & Operational Tasks Panel */}
      {(Boolean(liveModule.instructions?.trim()) || (liveModule.tasks || []).length > 0) && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3 text-xs">
          {liveModule.instructions?.trim() && (
            <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-cyan-200/80 dark:border-cyan-500/30 space-y-1.5">
              <div className="font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#0891b2]" />
                <span>تعليمات وإرشادات القسم</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                {liveModule.instructions}
              </p>
            </div>
          )}

          {(liveModule.tasks || []).length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4 text-[#0891b2]" />
                  <span>المهام التشغيلية داخل القسم ({(liveModule.tasks || []).length})</span>
                </div>
                <span className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                  منجز {(liveModule.tasks || []).filter((t) => t.completed).length} /{" "}
                  {(liveModule.tasks || []).length}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[...(liveModule.tasks || [])]
                  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                  .map((task) => {
                    const lockedForEmployee =
                      task.assignedToRole === "manager" && callerRole === "employee";
                    const priorityLabel =
                      task.priority === "urgent"
                        ? "عاجل"
                        : task.priority === "high"
                        ? "مهم"
                        : "عادي";
                    const priorityCls =
                      task.priority === "urgent"
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                        : task.priority === "high"
                        ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                        : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#184468]";
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border transition-colors flex items-start gap-2.5 ${
                          task.completed
                            ? "bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/30"
                            : "bg-[#f7fbfe] dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={task.completed}
                          disabled={lockedForEmployee || togglingTaskId === task.id}
                          onChange={() => handleToggleSectionTask(task.id, !task.completed)}
                          className="w-4 h-4 mt-0.5 accent-[#0891b2] cursor-pointer disabled:opacity-50 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`font-bold ${
                                task.completed
                                  ? "line-through text-slate-500 dark:text-slate-400"
                                  : "text-[#0a2540] dark:text-white"
                              }`}
                            >
                              {task.title}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${priorityCls}`}>
                              {priorityLabel}
                            </span>
                          </div>
                          {task.description && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {task.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                            <span>
                              المستهدف:{" "}
                              {task.assignedToRole === "manager"
                                ? "المدراء فقط"
                                : task.assignedToRole === "employee"
                                ? "الموظفون"
                                : "الجميع"}
                            </span>
                            {task.dueDateLabel && (
                              <>
                                <span>·</span>
                                <span>الموعد: {task.dueDateLabel}</span>
                              </>
                            )}
                            {task.completed && task.completedByName && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                  أنجزها {task.completedByName}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search, Request Filter Tabs & Records Container */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
        {enabledRequestTypes.length > 0 && (
          <div className="px-4 pt-3.5 pb-2 border-b border-[#cadce9]/70 dark:border-[#184468] flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTypeFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                selectedTypeFilter === "all"
                  ? "bg-[#0a2540] text-white"
                  : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              الكل ({records.length})
            </button>
            {enabledRequestTypes.map((rt) => {
              const count = records.filter((r) => r.requestTypeId === rt.id).length;
              return (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setSelectedTypeFilter(rt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    selectedTypeFilter === rt.id
                      ? "bg-[#0891b2] text-white"
                      : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {renderDynamicModuleIcon(rt.icon, "w-3.5 h-3.5")}
                  <span>{rt.title}</span>
                  <span className="font-mono tabular-nums opacity-85">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في الطلبات، الرمز، المرفقات، أو المدخل..."
                className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            </div>

            {hasAnyStatusWorkflow && (
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="all">جميع الحالات</option>
                <option value="new">جديد</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="approved">معتمد</option>
                <option value="completed">مكتمل</option>
                <option value="rejected">مرفوض</option>
              </select>
            )}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            عرض {filteredRecords.length} من أصل {records.length}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">جاري تحميل السجلات والطلبات...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
            <p>لا توجد سجلات أو طلبات مطابقة في هذا القسم حتى الآن.</p>
            {canCreateAny && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {creatableRequestTypes.map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => openCreateModal(rt.id)}
                    className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إرسال {rt.title}</span>
                  </button>
                ))}
                {canCreateGeneral && (
                  <button
                    type="button"
                    onClick={() => openCreateModal("")}
                    className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-300" />
                    <span>إضافة أول سجل</span>
                  </button>
                )}
              </div>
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
                    {enabledRequestTypes.length > 0 && (
                      <th className="py-2.5 px-3 font-bold">النوع</th>
                    )}
                    {displayFieldsForFilter.map((field) => (
                      <th key={field.id} className="py-2.5 px-3 font-bold">
                        {field.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-bold">المرفقات</th>
                    {hasAnyStatusWorkflow && <th className="py-2.5 px-3 font-bold">الحالة</th>}
                    <th className="py-2.5 px-3 font-bold">بواسطة</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ</th>
                    <th className="py-2.5 px-3 font-bold text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredRecords.map((rec) => {
                    const allowEdit = canModifyRecord(rec, "edit");
                    const allowDelete = canModifyRecord(rec, "delete");
                    const allowStatus = Boolean(rec.status) && canModifyRecord(rec, "status");
                    const allAtts = getAllRecordAttachments(rec);

                    return (
                      <tr key={rec.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap tabular-nums">
                          {rec.code}
                        </td>
                        {enabledRequestTypes.length > 0 && (
                          <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-800 dark:text-slate-100">
                            {rec.requestTypeTitle || "سجل عام"}
                          </td>
                        )}
                        {displayFieldsForFilter.map((field) => {
                          const raw = rec.values?.[field.key];
                          if (Array.isArray(raw)) {
                            return (
                              <td key={field.id} className="py-2.5 px-3">
                                {raw.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setViewerRecord(rec)}
                                    className="inline-flex items-center gap-1 text-[#0891b2] dark:text-cyan-300 font-bold hover:underline cursor-pointer"
                                  >
                                    <Paperclip className="w-3.5 h-3.5" />
                                    <span className="tabular-nums">{raw.length} ملف</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            );
                          }
                          return (
                            <td key={field.id} className="py-2.5 px-3 text-slate-800 dark:text-slate-100">
                              {formatCellDisplay(field, raw)}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {allAtts.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setViewerRecord(rec)}
                              className="inline-flex items-center gap-1.5 text-[#0891b2] dark:text-cyan-300 font-bold hover:underline cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="tabular-nums">{allAtts.length} مرفق</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        {hasAnyStatusWorkflow && (
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {rec.status ? (
                              <div className="space-y-0.5">
                                <div
                                  className={`font-bold ${
                                    REQUEST_STATUS_META[rec.status]?.colorClass || ""
                                  }`}
                                >
                                  {REQUEST_STATUS_META[rec.status]?.label || rec.status}
                                </div>
                                {rec.statusNote && (
                                  <div className="text-[10.5px] text-slate-500 truncate max-w-[140px]">
                                    {rec.statusNote}
                                  </div>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {rec.createdByName}
                        </td>
                        <td
                          className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400"
                          dir="ltr"
                        >
                          {rec.createdAt.slice(0, 16).replace("T", " ")}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-center">
                          <div className="inline-flex items-center gap-1">
                            {allAtts.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setViewerRecord(rec)}
                                title="عرض المرفقات"
                                className="p-1.5 rounded-lg hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {allowStatus && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusTarget(rec);
                                  setNextStatus(rec.status || "approved");
                                  setStatusNote(rec.statusNote || "");
                                }}
                                title="اعتماد / تحديث الحالة"
                                className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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
                const allowStatus = Boolean(rec.status) && canModifyRecord(rec, "status");
                const allAtts = getAllRecordAttachments(rec);
                const recFields = getRecordFieldsForDisplay(rec);

                return (
                  <div key={rec.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="font-mono text-[#0891b2] dark:text-cyan-300 tabular-nums">
                          {rec.code}
                        </span>
                        {rec.requestTypeTitle && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-900 dark:text-white">
                              {rec.requestTypeTitle}
                            </span>
                          </>
                        )}
                      </div>
                      {rec.status && (
                        <span
                          className={`font-bold ${REQUEST_STATUS_META[rec.status]?.colorClass || ""}`}
                        >
                          {REQUEST_STATUS_META[rec.status]?.label || rec.status}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 bg-[#f7fbfe] dark:bg-[#06182c] p-3 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                      {recFields.map((field) => (
                        <div key={field.id} className="flex items-start justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400 font-semibold">
                            {field.label}:
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white text-left">
                            {formatCellDisplay(field, rec.values?.[field.key])}
                          </span>
                        </div>
                      ))}
                      {allAtts.length > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-[#184468]">
                          <span className="text-slate-500 dark:text-slate-400 font-semibold">
                            المرفقات:
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewerRecord(rec)}
                            className="font-bold text-[#0891b2] dark:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>عرض {allAtts.length} مرفق</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {rec.createdByName} · {rec.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {allowStatus && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusTarget(rec);
                              setNextStatus(rec.status || "approved");
                              setStatusNote(rec.statusNote || "");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
                          >
                            اعتماد / حالة
                          </button>
                        )}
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

      {/* Add / Edit Record & Request Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !saving && !uploadingKey && setModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between shrink-0">
              <div className="font-black flex items-center gap-2 text-sm">
                {renderDynamicModuleIcon(
                  activeRequestTemplate?.icon || liveModule.icon,
                  "w-4 h-4 text-cyan-300"
                )}
                <span>
                  {editingRecord
                    ? `تعديل [${editingRecord.code}]`
                    : activeRequestTemplate
                    ? `${activeRequestTemplate.title} — ${liveModule.title}`
                    : `إضافة سجل جديد — ${liveModule.title}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => !saving && !uploadingKey && setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="p-4 space-y-3.5 overflow-y-auto">
              {/* Switch request type when creating and multiple exist */}
              {!editingRecord && creatableRequestTypes.length > 0 && (creatableRequestTypes.length > 1 || canCreateGeneral) && (
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-1.5">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">
                    اختر نوع الطلب / النموذج:
                  </label>
                  <select
                    value={activeRequestTypeId}
                    onChange={(e) => handleSwitchRequestTypeInModal(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white font-bold"
                  >
                    {creatableRequestTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.title}
                      </option>
                    ))}
                    {canCreateGeneral && <option value="">سجل عام للقسم</option>}
                  </select>
                </div>
              )}

              {activeRequestTemplate?.description && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#06182c] px-3 py-2 rounded-xl border border-[#cadce9]/70 dark:border-[#184468]">
                  {activeRequestTemplate.description}
                </div>
              )}

              {activeFormFields.map((field) => {
                const val = formValues[field.key];
                const isMediaField =
                  field.type === "image" ||
                  field.type === "video" ||
                  field.type === "file" ||
                  field.type === "media";

                if (isMediaField) {
                  const fieldKinds: DynamicAttachmentKind[] =
                    field.type === "image"
                      ? ["image"]
                      : field.type === "video"
                      ? ["video"]
                      : field.type === "file"
                      ? ["file"]
                      : ["image", "video", "file"];
                  const currentList: DynamicAttachmentItem[] = Array.isArray(val) ? val : [];
                  return (
                    <div
                      key={field.id}
                      className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-slate-800 dark:text-white">
                          {field.label}
                          {field.required && <span className="text-rose-500 mr-1">*</span>}
                        </label>
                        <span className="text-[10.5px] text-slate-500 tabular-nums">
                          {currentList.length} مرفق
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingKey === field.key
                              ? "جاري الرفع..."
                              : field.type === "image"
                              ? "من المعرض / الجهاز (صورة)"
                              : field.type === "video"
                              ? "من المعرض / الجهاز (فيديو)"
                              : field.type === "file"
                              ? "إرفاق ملف / مستند"
                              : "من المعرض / الجهاز (صور، فيديو، ملفات)"}
                          </span>
                          <input
                            type="file"
                            multiple
                            accept={getAcceptForKinds(fieldKinds)}
                            onChange={(e) => {
                              void uploadMediaFiles(e.target.files, field.key, fieldKinds);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                        </label>

                        {(field.type === "image" || field.type === "media") && (
                          <label className="px-3 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            <Camera className="w-3.5 h-3.5 text-cyan-300" />
                            <span>التقاط صورة بالكاميرا</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => {
                                void uploadMediaFiles(e.target.files, field.key, ["image"]);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                        )}

                        {(field.type === "video" || field.type === "media") && (
                          <label className="px-3 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            <Video className="w-3.5 h-3.5 text-cyan-300" />
                            <span>تسجيل فيديو بالكاميرا</span>
                            <input
                              type="file"
                              accept="video/*"
                              capture="environment"
                              onChange={(e) => {
                                void uploadMediaFiles(e.target.files, field.key, ["video"]);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>

                      {currentList.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {currentList.map((att) =>
                            renderAttachmentPreviewThumb(att, () =>
                              setFormValues((prev) => ({
                                ...prev,
                                [field.key]: (Array.isArray(prev[field.key]) ? prev[field.key] : []).filter(
                                  (item: DynamicAttachmentItem) => item.id !== att.id
                                ),
                              }))
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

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

              {/* General Attachments Tray */}
              {activeAllowAttachments && (
                <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span>المرفقات (صور / فيديو / ملفات)</span>
                    </span>
                    <span className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                      {formAttachments.length} / {activeMaxAttachments}
                    </span>
                  </div>

                  <input
                    ref={generalUploadInputRef}
                    type="file"
                    multiple
                    accept={getAcceptForKinds(activeAllowedAttachmentKinds)}
                    onChange={(e) => {
                      void uploadMediaFiles(e.target.files, null, activeAllowedAttachmentKinds);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <input
                    ref={generalCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      void uploadMediaFiles(e.target.files, null, activeAllowedAttachmentKinds);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <input
                    ref={generalVideoCameraInputRef}
                    type="file"
                    accept="video/*"
                    capture="environment"
                    onChange={(e) => {
                      void uploadMediaFiles(e.target.files, null, activeAllowedAttachmentKinds);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        Boolean(uploadingKey) || formAttachments.length >= activeMaxAttachments
                      }
                      onClick={() => generalUploadInputRef.current?.click()}
                      className="h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] font-bold text-[#0a2540] dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span>
                        {uploadingKey === "__general__"
                          ? "جاري رفع الملفات..."
                          : "من المعرض / الجهاز (صور، فيديو، ملفات)"}
                      </span>
                    </button>

                    {activeAllowedAttachmentKinds.includes("image") && (
                      <button
                        type="button"
                        disabled={
                          Boolean(uploadingKey) || formAttachments.length >= activeMaxAttachments
                        }
                        onClick={() => generalCameraInputRef.current?.click()}
                        className="h-9 px-3 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5 text-cyan-300" />
                        <span>كاميرا (صورة)</span>
                      </button>
                    )}

                    {activeAllowedAttachmentKinds.includes("video") && (
                      <button
                        type="button"
                        disabled={
                          Boolean(uploadingKey) || formAttachments.length >= activeMaxAttachments
                        }
                        onClick={() => generalVideoCameraInputRef.current?.click()}
                        className="h-9 px-3 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Video className="w-3.5 h-3.5 text-cyan-300" />
                        <span>كاميرا (فيديو)</span>
                      </button>
                    )}
                  </div>

                  {formAttachments.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {formAttachments.map((att) =>
                        renderAttachmentPreviewThumb(att, () =>
                          setFormAttachments((prev) => prev.filter((item) => item.id !== att.id))
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                <button
                  type="button"
                  disabled={saving || Boolean(uploadingKey)}
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(uploadingKey)}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? "جاري الحفظ..."
                    : uploadingKey
                    ? "انتظر اكتمال الرفع..."
                    : editingRecord
                    ? "حفظ التعديلات"
                    : "إرسال وحفظ البيانات والمرفقات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attachments Viewer Modal (Images, Video Player, Document Download) */}
      {viewerRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setViewerRecord(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between shrink-0">
              <div className="font-black flex items-center gap-2 text-sm">
                <Paperclip className="w-4 h-4 text-cyan-300" />
                <span>
                  مرفقات {viewerRecord.requestTypeTitle || liveModule.title} [{viewerRecord.code}]
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewerRecord(null)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {(() => {
                const items = getAllRecordAttachments(viewerRecord);
                if (items.length === 0) {
                  return <div className="p-6 text-center text-slate-500">لا توجد مرفقات.</div>;
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {items.map((att) => {
                      const srcUrl = att.signedUrl || att.url;
                      return (
                        <div
                          key={att.id}
                          className="rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] overflow-hidden flex flex-col justify-between"
                        >
                          {att.kind === "image" ? (
                            <div className="bg-black/90 flex items-center justify-center max-h-72 overflow-hidden">
                              <img
                                src={srcUrl}
                                alt={att.originalName}
                                referrerPolicy="no-referrer"
                                className="max-h-72 w-auto object-contain"
                              />
                            </div>
                          ) : att.kind === "video" ? (
                            <div className="bg-black flex items-center justify-center">
                              <video
                                controls
                                playsInline
                                preload="metadata"
                                src={srcUrl}
                                className="w-full max-h-72"
                              />
                            </div>
                          ) : (
                            <div className="p-6 flex flex-col items-center justify-center gap-2 text-[#0891b2] dark:text-cyan-300">
                              <FileIcon className="w-10 h-10" />
                              <span className="font-bold text-slate-800 dark:text-white text-center break-all">
                                {att.originalName}
                              </span>
                            </div>
                          )}

                          <div className="p-3 border-t border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {att.originalName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                                {formatFileSize(att.sizeBytes)}
                              </div>
                            </div>
                            <a
                              href={srcUrl}
                              download={att.originalName}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              {att.kind === "file" ? (
                                <>
                                  <Download className="w-3.5 h-3.5" />
                                  <span>تنزيل</span>
                                </>
                              ) : (
                                <>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>فتح</span>
                                </>
                              )}
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Status Update Modal */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !updatingStatus && setStatusTarget(null)}
        >
          <form
            onSubmit={handleUpdateStatus}
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-black text-sm text-[#0a2540] dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0891b2]" />
              <span>تحديث حالة الطلب [{statusTarget.code}]</span>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                الحالة الجديدة
              </label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as DynamicRequestStatus)}
                className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white font-bold"
              >
                <option value="new">جديد</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="approved">معتمد</option>
                <option value="completed">مكتمل</option>
                <option value="rejected">مرفوض</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                ملاحظة / توجيه التنفيذ (اختياري)
              </label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="اكتب ملاحظة للمرسل حول التنفيذ أو سبب الحالة..."
                className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setStatusTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={updatingStatus}
                className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {updatingStatus ? "جاري الحفظ..." : "اعتماد الحالة"}
              </button>
            </div>
          </form>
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
              <span>تأكيد حذف [{deleteTarget.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف هذا السجل ومرفقاته نهائياً من قسم <strong>"{liveModule.title}"</strong>؟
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
