import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Code2,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  FileText,
  FolderPlus,
  GitBranch,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  Monitor,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  Wand2,
  Wrench,
  X,
} from "lucide-react";
import {
  AppVersionChannel,
  AppVersionRecord,
  AppVersionStatus,
  AutoBackupConfig,
  DatabaseBackupRecord,
  DynamicAttachmentKind,
  DynamicFieldDefinition,
  DynamicFieldType,
  DynamicModuleDefinition,
  DynamicModuleIcon,
  DynamicModulePermissions,
  DynamicModuleRecord,
  DynamicRequestCategory,
  DynamicRequestStatus,
  DynamicRequestTemplate,
  DynamicRole,
  DynamicSectionTask,
  DynamicSidebarPlacement,
  OwnerChangeCategory,
  OwnerChangeLogEntry,
  OwnerDashboardOverview,
  OwnerSecurityLogRecord,
  OwnerUnifiedActivityItem,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { OwnerRecoveryCodeManager } from "./OwnerRecoveryCodeManager";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../utils/syncBus";
import { OwnerAppDesignStudio } from "./OwnerAppDesignStudio";
import { OwnerEmployeeChatPanel } from "./OwnerEmployeeChatPanel";
import { OwnerMaintenancePanel } from "./OwnerMaintenancePanel";
import { OwnerDrillsAiPanel } from "./OwnerDrillsAiPanel";
import { OwnerAttendancePolicyPanel } from "./OwnerAttendancePolicyPanel";
import { OwnerAddonsCenterPanel } from "./OwnerAddonsCenterPanel";
import { OwnerDevCenterPanel } from "./OwnerDevCenterPanel";
import { OwnerMasterDataCenterPanel } from "./OwnerMasterDataCenterPanel";
import { OwnerOrganizationsHub } from "./OwnerOrganizationsHub";
import { RaseenUltimateDesignStudio } from "./RaseenUltimateDesignStudio";

type OwnerSubTab =
  | "overview"
  | "master_data_center"
  | "ultimate_studio"
  | "organizations"
  | "builder"
  | "addons_center"
  | "dev_center"
  | "apps_management"
  | "employee_chat_mgmt"
  | "maintenance_mgmt"
  | "drills_ai_mgmt"
  | "attendance_policy"
  | "changelogs"
  | "versions"
  | "backups"
  | "activities"
  | "security";

const DYNAMIC_FIELD_TYPE_LABELS: Record<DynamicFieldType, string> = {
  text: "نص قصير",
  textarea: "ملاحظات / نص مفصل",
  number: "رقم",
  date: "تاريخ",
  time: "وقت",
  select: "قائمة خيارات محددة",
  boolean: "نعم / لا (خيار ثنائي)",
  employee_select: "اختيار موظف من النظام",
  image: "صورة (كاميرا / معرض)",
  video: "فيديو (كاميرا / معرض)",
  file: "ملف / مستند",
  media: "مرفق متعدد (صورة / فيديو / ملف)",
};

const DYNAMIC_FIELD_PRESET_LIBRARY: {
  id: string;
  label: string;
  key: string;
  type: DynamicFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
}[] = [
  {
    id: "preset_subject",
    label: "العنوان / الموضوع",
    key: "subject_title",
    type: "text",
    required: true,
    placeholder: "اكتب العنوان المختصر...",
  },
  {
    id: "preset_location",
    label: "الموقع / الجهة",
    key: "location_site",
    type: "text",
    required: true,
    placeholder: "مثال: البوابة الرئيسية / الدور الأول",
  },
  {
    id: "preset_notes",
    label: "ملاحظات تفصيلية",
    key: "detailed_notes",
    type: "textarea",
    required: false,
    placeholder: "اكتب الملاحظات والتفاصيل...",
  },
  {
    id: "preset_number",
    label: "العدد / الكمية",
    key: "quantity_count",
    type: "number",
    required: false,
    placeholder: "0",
  },
  {
    id: "preset_date",
    label: "التاريخ",
    key: "record_date",
    type: "date",
    required: true,
  },
  {
    id: "preset_time",
    label: "الوقت",
    key: "record_time",
    type: "time",
    required: false,
  },
  {
    id: "preset_priority",
    label: "درجة الأهمية / الأولوية",
    key: "priority_level",
    type: "select",
    required: true,
    options: ["عادي", "متوسط", "مهم", "عاجل", "طارئ"],
  },
  {
    id: "preset_violation_level",
    label: "درجة المخالفة / التقييم",
    key: "severity_grade",
    type: "select",
    required: true,
    options: ["مطابق", "ملاحظة بسيطة", "مخالفة متوسطة", "مخالفة جسيمة"],
  },
  {
    id: "preset_boolean",
    label: "هل تم التحقق / المطابقة؟",
    key: "is_verified",
    type: "boolean",
    required: false,
  },
  {
    id: "preset_employee",
    label: "الموظف المعني",
    key: "target_employee",
    type: "employee_select",
    required: false,
  },
  {
    id: "preset_photo",
    label: "صورة بالكاميرا أو المعرض",
    key: "photo_evidence",
    type: "image",
    required: false,
  },
  {
    id: "preset_video",
    label: "فيديو توثيقي (كاميرا أو معرض)",
    key: "video_evidence",
    type: "video",
    required: false,
  },
  {
    id: "preset_file",
    label: "مستند / ملف مرفق",
    key: "document_file",
    type: "file",
    required: false,
  },
];

const DYNAMIC_PLACEMENT_LABELS: Record<DynamicSidebarPlacement, string> = {
  custom: "أقسام النظام المخصصة (مجموعة مستقلة)",
  operations: "التشغيل والحضور",
  safety: "الأمن والسلامة",
  leadership: "القيادة والإدارة",
  intelligence: "التطوير والذكاء",
};

const DYNAMIC_ICON_OPTIONS: { value: DynamicModuleIcon; label: string }[] = [
  { value: "Layers", label: "طبقات / مخصص" },
  { value: "ClipboardList", label: "قائمة فحص وطلبات" },
  { value: "AlertTriangle", label: "مخالفات وبلاغات وتنبيهات" },
  { value: "Camera", label: "تصوير وتوثيق" },
  { value: "Video", label: "فيديو وبث ميداني" },
  { value: "Wrench", label: "طلبات خدمة وصيانة" },
  { value: "Briefcase", label: "مهام وأعمال" },
  { value: "Paperclip", label: "مرفقات وملفات" },
  { value: "FileText", label: "تقارير ونماذج" },
  { value: "Shield", label: "أمن وحماية" },
  { value: "CheckSquare", label: "مهام واعتماد" },
  { value: "Database", label: "بيانات وأرشيف" },
  { value: "Users", label: "شؤون الأفراد" },
  { value: "Clock", label: "أوقات ومناوبات" },
  { value: "FolderPlus", label: "مجلد إضافة" },
];

const DYNAMIC_ROLE_LABELS: Record<DynamicRole, string> = {
  owner: "المالك",
  manager: "المدراء والمشرفون",
  employee: "الموظفون",
};

const DYNAMIC_REQUEST_CATEGORY_LABELS: Record<DynamicRequestCategory, string> = {
  violation: "نموذج مخالفة",
  incident_report: "نموذج بلاغ",
  photo_request: "طلب تصوير وتوثيق",
  service_request: "طلب خدمة",
  task: "مهمة عمل",
  report: "نموذج تقرير",
  custom: "نموذج مخصص",
};

const OWNER_RECORD_STATUS_LABELS: Record<DynamicRequestStatus, string> = {
  new: "جديد",
  in_progress: "قيد التنفيذ",
  approved: "معتمد",
  completed: "مكتمل",
  rejected: "مرفوض",
};

const DYNAMIC_ATTACHMENT_KIND_LABELS: Record<DynamicAttachmentKind, string> = {
  image: "الصور (كاميرا / معرض)",
  video: "الفيديوهات (كاميرا / معرض)",
  file: "الملفات والمستندات (PDF/Word/Excel)",
};

const DEFAULT_ATTACHMENT_KINDS: DynamicAttachmentKind[] = ["image", "video", "file"];

function createEmptyField(order: number): DynamicFieldDefinition {
  return {
    id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key: `field_${order + 1}`,
    label: "",
    type: "text",
    required: false,
    placeholder: "",
    options: [],
    showInTable: true,
    order,
  };
}

function createFieldFromPreset(presetId: string, order: number): DynamicFieldDefinition {
  const found = DYNAMIC_FIELD_PRESET_LIBRARY.find((p) => p.id === presetId);
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (!found) return createEmptyField(order);
  return {
    id: `fld-${uid}`,
    key: `${found.key}_${order + 1}`,
    label: found.label,
    type: found.type,
    required: found.required,
    placeholder: found.placeholder || "",
    options: found.options ? [...found.options] : [],
    showInTable: true,
    order,
  };
}

function createEmptySectionTask(order: number): DynamicSectionTask {
  return {
    id: `dyntask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "",
    description: "",
    priority: "normal",
    assignedToRole: "all",
    dueDateLabel: "",
    completed: false,
    completedByName: null,
    completedAt: null,
    order,
  };
}

function createRequestTemplatePreset(
  order: number,
  category: DynamicRequestCategory = "custom"
): DynamicRequestTemplate {
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (category === "violation") {
    return {
      id: `req-${uid}`,
      key: `violation_${order + 1}`,
      title: "نموذج رصد مخالفة",
      category: "violation",
      description: "توثيق المخالفات الميدانية والإدارية مع الموقع ودرجة المخالفة والصور.",
      icon: "AlertTriangle",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 10,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "violation_title",
          label: "نوع / مسمى المخالفة",
          type: "text",
          required: true,
          placeholder: "مثال: مخالفة إجراءات السلامة أو الزي الرسمي",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "violation_grade",
          label: "درجة المخالفة",
          type: "select",
          required: true,
          placeholder: "",
          options: ["مخالفة بسيطة", "مخالفة متوسطة", "مخالفة جسيمة"],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "violation_date",
          label: "تاريخ الرصد",
          type: "date",
          required: true,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "violation_employee",
          label: "الموظف المعني (اختياري)",
          type: "employee_select",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 3,
        },
        {
          id: `fld-${uid}-5`,
          key: "violation_photo",
          label: "صورة توثيق المخالفة",
          type: "image",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 4,
        },
        {
          id: `fld-${uid}-6`,
          key: "violation_notes",
          label: "ملاحظات المخالفة والإجراء الفوري",
          type: "textarea",
          required: true,
          placeholder: "تفاصيل المخالفة وما تم اتخاذه...",
          options: [],
          showInTable: false,
          order: 5,
        },
      ],
    };
  }

  if (category === "incident_report") {
    return {
      id: `req-${uid}`,
      key: `incident_report_${order + 1}`,
      title: "نموذج بلاغ ميداني",
      category: "incident_report",
      description: "رفع بلاغ عاجل أو ملاحظة ميدانية مع تحديد الأولوية وإرفاق الصور أو الفيديو.",
      icon: "Shield",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 10,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "incident_subject",
          label: "عنوان البلاغ",
          type: "text",
          required: true,
          placeholder: "مثال: بلاغ تعطل بوابة أو طارئ ميداني",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "incident_urgency",
          label: "درجة الأهمية",
          type: "select",
          required: true,
          placeholder: "",
          options: ["عادي", "مهم", "عاجل", "طارئ"],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "incident_location",
          label: "الموقع",
          type: "text",
          required: true,
          placeholder: "تحديد الموقع بدقة...",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "incident_media",
          label: "صور أو فيديو البلاغ",
          type: "media",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 3,
        },
        {
          id: `fld-${uid}-5`,
          key: "incident_details",
          label: "تفاصيل البلاغ والملاحظات",
          type: "textarea",
          required: true,
          placeholder: "اشرح البلاغ بالتفصيل...",
          options: [],
          showInTable: false,
          order: 4,
        },
      ],
    };
  }

  if (category === "photo_request") {
    return {
      id: `req-${uid}`,
      key: `photo_request_${order + 1}`,
      title: "طلب تصوير وتوثيق",
      category: "photo_request",
      description: "توثيق موقع أو حالة ميدانية بالصور والفيديو والملاحظات.",
      icon: "Camera",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 12,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "location_name",
          label: "موقع التصوير / البوابة",
          type: "text",
          required: true,
          placeholder: "مثال: المدخل الرئيسي - الدور الأرضي",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "captured_photo",
          label: "الصورة المطلوبة",
          type: "image",
          required: true,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "captured_video",
          label: "فيديو توثيقي (اختياري)",
          type: "video",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "details",
          label: "ملاحظات التوثيق",
          type: "textarea",
          required: false,
          placeholder: "تفاصيل إضافية حول الحالة أو الموقع...",
          options: [],
          showInTable: false,
          order: 3,
        },
      ],
    };
  }

  if (category === "service_request") {
    return {
      id: `req-${uid}`,
      key: `service_request_${order + 1}`,
      title: "طلب خدمة",
      category: "service_request",
      description: "رفع طلب خدمة أو صيانة أو دعم مع إرفاق الصور والملفات الداعمة.",
      icon: "Wrench",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 10,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "service_title",
          label: "موضوع طلب الخدمة",
          type: "text",
          required: true,
          placeholder: "مثال: صيانة كاميرا البوابة الشمالية",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "priority",
          label: "الأولوية",
          type: "select",
          required: true,
          placeholder: "",
          options: ["عادي", "متوسط", "عاجل", "طارئ"],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "service_details",
          label: "وصف الخدمة المطلوبة",
          type: "textarea",
          required: true,
          placeholder: "اذكر التفاصيل والجهة المعنية...",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "support_file",
          label: "مرفق أو مستند داعم",
          type: "file",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 3,
        },
      ],
    };
  }

  if (category === "task") {
    return {
      id: `req-${uid}`,
      key: `task_${order + 1}`,
      title: "مهمة عمل",
      category: "task",
      description: "تكليف ومتابعة تنفيذ مهمة محددة مع توثيق الإنجاز.",
      icon: "Briefcase",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 10,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "task_title",
          label: "عنوان المهمة",
          type: "text",
          required: true,
          placeholder: "مثال: جولة تفقدية شاملة",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "assigned_employee",
          label: "الموظف المكلف",
          type: "employee_select",
          required: true,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "due_date",
          label: "تاريخ التنفيذ المستهدف",
          type: "date",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "task_notes",
          label: "تفاصيل المهمة",
          type: "textarea",
          required: false,
          placeholder: "",
          options: [],
          showInTable: false,
          order: 3,
        },
      ],
    };
  }

  if (category === "report") {
    return {
      id: `req-${uid}`,
      key: `report_${order + 1}`,
      title: "نموذج تقرير دوري",
      category: "report",
      description: "رفع التقارير التشغيلية والملاحظات والمرفقات الرسمية.",
      icon: "FileText",
      enabled: true,
      allowAttachments: true,
      allowedAttachmentKinds: ["image", "video", "file"],
      maxAttachments: 10,
      enableStatusWorkflow: true,
      order,
      fields: [
        {
          id: `fld-${uid}-1`,
          key: "report_title",
          label: "عنوان التقرير",
          type: "text",
          required: true,
          placeholder: "مثال: التقرير اليومي للموقع",
          options: [],
          showInTable: true,
          order: 0,
        },
        {
          id: `fld-${uid}-2`,
          key: "report_date",
          label: "تاريخ التقرير",
          type: "date",
          required: true,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 1,
        },
        {
          id: `fld-${uid}-3`,
          key: "report_summary",
          label: "ملخص وملاحظات التقرير",
          type: "textarea",
          required: true,
          placeholder: "اكتب تفاصيل التقرير والنتائج...",
          options: [],
          showInTable: true,
          order: 2,
        },
        {
          id: `fld-${uid}-4`,
          key: "report_file",
          label: "مرفق / مستند التقرير",
          type: "file",
          required: false,
          placeholder: "",
          options: [],
          showInTable: true,
          order: 3,
        },
      ],
    };
  }

  return {
    id: `req-${uid}`,
    key: `request_${order + 1}`,
    title: "",
    category,
    description: "",
    icon: "FileText",
    enabled: true,
    allowAttachments: true,
    allowedAttachmentKinds: ["image", "video", "file"],
    maxAttachments: 10,
    enableStatusWorkflow: true,
    order,
    fields: [createEmptyField(0)],
  };
}

const CATEGORY_LABELS: Record<OwnerChangeCategory, string> = {
  feature: "إضافة ميزة جديدة",
  enhancement: "تحسين وظيفي",
  bugfix: "إصلاح خطأ برمجي",
  security: "تحديث أمني",
  database: "قاعدة البيانات",
  ui: "واجهة المستخدم",
  api: "واجهات البرمجة API",
};

const CHANNEL_LABELS: Record<AppVersionChannel, string> = {
  production: "تشغيلي معتمد (Production)",
  staging: "اختباري (Staging)",
  hotfix: "تصحيح عاجل (Hotfix)",
  beta: "تجريبي (Beta)",
};

const VERSION_STATUS_LABELS: Record<AppVersionStatus, string> = {
  active: "نشط حالياً",
  archived: "مؤرشف",
  planned: "مجدول",
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function getSeverityBadgeClasses(sev: "info" | "success" | "warning" | "critical"): string {
  switch (sev) {
    case "success":
      return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30";
    case "warning":
      return "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30";
    case "critical":
      return "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30";
    default:
      return "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30";
  }
}

export const OwnerCenterView: React.FC = () => {
  const { user, syncOwnerSession } = useAuth();
  const { ultimateRuntime, refreshUltimateRuntime, refreshBranding, refreshUnifiedOrganizations } = useSettings();
  const [activeSubTab, setActiveSubTab] = useState<OwnerSubTab>("overview");
  const [studioSelectedOrgId, setStudioSelectedOrgId] = useState<string>("raseen-default");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const [overview, setOverview] = useState<OwnerDashboardOverview | null>(null);
  const [changelogs, setChangelogs] = useState<OwnerChangeLogEntry[]>([]);
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [backups, setBackups] = useState<DatabaseBackupRecord[]>([]);
  const [dynamicModules, setDynamicModules] = useState<DynamicModuleDefinition[]>([]);
  const [activities, setActivities] = useState<OwnerUnifiedActivityItem[]>([]);
  const [securityLogs, setSecurityLogs] = useState<OwnerSecurityLogRecord[]>([]);

  // Feedback
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Post-Temporary-Recovery Official Password Reset Banner State
  const [recoveryNewPassword, setRecoveryNewPassword] = useState("");
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState("");
  const [showRecoveryPasswords, setShowRecoveryPasswords] = useState(false);
  const [savingRecoveryPassword, setSavingRecoveryPassword] = useState(false);

  // Automated Daily Backup Config State
  const [autoBackupCfg, setAutoBackupCfg] = useState<AutoBackupConfig>({
    enabled: true,
    intervalHours: 24,
    preferredTime: "03:00",
    retentionCount: 14,
    lastRunDate: null,
    lastRunAt: null,
    lastBackupCode: null,
    nextDueAt: null,
  });
  const [savingAutoBackup, setSavingAutoBackup] = useState(false);
  const [runningDailyNow, setRunningDailyNow] = useState(false);

  // Instant Rollback & Live Publish State
  const [publishingVersionId, setPublishingVersionId] = useState<string | null>(null);
  const [confirmRollbackTarget, setConfirmRollbackTarget] = useState<{
    id: string;
    version: string;
    title: string;
    isPreviousShortcut?: boolean;
  } | null>(null);
  const [rollbackIncludeDb, setRollbackIncludeDb] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);

  // No-Code Dynamic App Builder State
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [modTitle, setModTitle] = useState("");
  const [modDescription, setModDescription] = useState("");
  const [modInstructions, setModInstructions] = useState("");
  const [modTasks, setModTasks] = useState<DynamicSectionTask[]>([]);
  const [modIcon, setModIcon] = useState<DynamicModuleIcon>("Layers");
  const [modPlacement, setModPlacement] = useState<DynamicSidebarPlacement>("custom");
  const [modOrder, setModOrder] = useState<number>(0);
  const [modEnabled, setModEnabled] = useState<boolean>(true);
  const [modPublished, setModPublished] = useState<boolean>(true);
  const [modHiddenFromMenu, setModHiddenFromMenu] = useState<boolean>(false);
  const [modAllowAttachments, setModAllowAttachments] = useState<boolean>(true);
  const [modAllowedKinds, setModAllowedKinds] = useState<DynamicAttachmentKind[]>([
    "image",
    "video",
    "file",
  ]);
  const [modMaxAttachments, setModMaxAttachments] = useState<number>(10);
  const [modEnableWorkflow, setModEnableWorkflow] = useState<boolean>(true);
  const [modPermissions, setModPermissions] = useState<DynamicModulePermissions>({
    visibleToRoles: ["owner", "manager", "employee"],
    primaryManagerOnly: false,
    allowCreateRoles: ["owner", "manager", "employee"],
    allowEditRoles: ["owner", "manager"],
    allowDeleteRoles: ["owner"],
    allowStatusChangeRoles: ["owner", "manager"],
    employeeScope: "all_records",
  });
  const [modFields, setModFields] = useState<DynamicFieldDefinition[]>([createEmptyField(0)]);
  const [modRequestTypes, setModRequestTypes] = useState<DynamicRequestTemplate[]>([]);
  const [expandedRequestIds, setExpandedRequestIds] = useState<Record<string, boolean>>({});
  const [savingModule, setSavingModule] = useState(false);
  const [reorderingModules, setReorderingModules] = useState(false);
  const [selectedDirectPreset, setSelectedDirectPreset] = useState("");
  const [selectedReqPresetMap, setSelectedReqPresetMap] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewDraftModule, setPreviewDraftModule] = useState<DynamicModuleDefinition | null>(null);
  const [previewActiveReqId, setPreviewActiveReqId] = useState("");
  const [recordsModalModule, setRecordsModalModule] = useState<DynamicModuleDefinition | null>(null);
  const [recordsModalItems, setRecordsModalItems] = useState<DynamicModuleRecord[]>([]);
  const [recordsModalLoading, setRecordsModalLoading] = useState(false);
  const [updatingModalRecordId, setUpdatingModalRecordId] = useState<string | null>(null);
  const [confirmDeleteModule, setConfirmDeleteModule] = useState<DynamicModuleDefinition | null>(null);
  const [deletingModule, setDeletingModule] = useState(false);

  // Changelog Modal & Filter State
  const [changelogSearch, setChangelogSearch] = useState("");
  const [changelogCategoryFilter, setChangelogCategoryFilter] = useState<string>("all");
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [editingChangelog, setEditingChangelog] = useState<OwnerChangeLogEntry | null>(null);
  const [chgTitle, setChgTitle] = useState("");
  const [chgCategory, setChgCategory] = useState<OwnerChangeCategory>("feature");
  const [chgDescription, setChgDescription] = useState("");
  const [chgModules, setChgModules] = useState("");
  const [chgVersionTag, setChgVersionTag] = useState("");
  const [chgExecutor, setChgExecutor] = useState(user?.name || "مالك المنظومة");
  const [savingChangelog, setSavingChangelog] = useState(false);

  // Version Modal State
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [verNumber, setVerNumber] = useState("");
  const [verTitle, setVerTitle] = useState("");
  const [verChannel, setVerChannel] = useState<AppVersionChannel>("production");
  const [verStatus, setVerStatus] = useState<AppVersionStatus>("active");
  const [verNotes, setVerNotes] = useState("");
  const [verExecutor, setVerExecutor] = useState(user?.name || "مالك المنظومة");
  const [savingVersion, setSavingVersion] = useState(false);

  // Backup Create & Restore Confirmation State
  const [backupLabel, setBackupLabel] = useState("");
  const [backupNote, setBackupNote] = useState("");
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmRestoreBackup, setConfirmRestoreBackup] = useState<DatabaseBackupRecord | null>(null);
  const [confirmDeleteBackup, setConfirmDeleteBackup] = useState<DatabaseBackupRecord | null>(null);
  const [confirmUploadRestore, setConfirmUploadRestore] = useState<{
    fileName: string;
    snapshot: any;
    usersCount: number;
    attendanceCount: number;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Unified Activities Filters
  const [actSearch, setActSearch] = useState("");
  const [actCategory, setActCategory] = useState("all");
  const [actSeverity, setActSeverity] = useState("all");
  const [actFromDate, setActFromDate] = useState("");
  const [actToDate, setActToDate] = useState("");

  // Owner Security & Profile State
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [ownerPhone, setOwnerPhone] = useState(user?.phone || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);

  useEffect(() => {
    if (user) {
      setOwnerName(user.name || "");
      setOwnerPhone(user.phone || "");
      setChgExecutor((prev) => prev || user.name || "مالك المنظومة");
      setVerExecutor((prev) => prev || user.name || "مالك المنظومة");
    }
  }, [user]);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  }, []);

  const loadAllOwnerData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const [dashRes, chgRes, verRes, bkpRes, dynRes, actRes, secRes] = await Promise.all([
        fetch("/api/owner/dashboard", { cache: "no-store" }),
        fetch("/api/owner/changelogs", { cache: "no-store" }),
        fetch("/api/owner/versions", { cache: "no-store" }),
        fetch("/api/owner/backups", { cache: "no-store" }),
        fetch("/api/owner/dynamic-modules", { cache: "no-store" }),
        fetch("/api/owner/activities?limit=350", { cache: "no-store" }),
        fetch("/api/owner/security", { cache: "no-store" }),
      ]);

      if (dashRes.ok) {
        const d = await safeReadJson<any>(dashRes, {});
        setOverview(d);
        if (d.autoBackupConfig) {
          setAutoBackupCfg(d.autoBackupConfig);
        }
      }
      if (chgRes.ok) {
        const c = await safeReadJson<any>(chgRes, {});
        setChangelogs(Array.isArray(c.changelogs) ? c.changelogs : []);
      }
      if (verRes.ok) {
        const v = await safeReadJson<any>(verRes, {});
        setVersions(Array.isArray(v.versions) ? v.versions : []);
      }
      if (bkpRes.ok) {
        const b = await safeReadJson<any>(bkpRes, {});
        setBackups(Array.isArray(b.backups) ? b.backups : []);
        if (b.autoBackupConfig) {
          setAutoBackupCfg(b.autoBackupConfig);
        }
      }
      if (dynRes.ok) {
        const dyn = await safeReadJson<any>(dynRes, {});
        setDynamicModules(Array.isArray(dyn.modules) ? dyn.modules : []);
      }
      if (actRes.ok) {
        const a = await safeReadJson<any>(actRes, {});
        setActivities(Array.isArray(a.activities) ? a.activities : []);
      }
      if (secRes.ok) {
        const s = await safeReadJson<any>(secRes, {});
        setSecurityLogs(Array.isArray(s.securityLogs) ? s.securityLogs : []);
      }
    } catch {
      showToast("error", "تعذر تحميل بيانات مركز المالك من الخادم.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAllOwnerData(false);
  }, [loadAllOwnerData]);

  useSyncRefresh(
    ["dynamic_modules", "settings", "*"],
    () => {
      void loadAllOwnerData(true);
    },
    true
  );

  // Filtered Changelogs
  const filteredChangelogs = useMemo(() => {
    const q = changelogSearch.trim().toLowerCase();
    return changelogs.filter((c) => {
      if (changelogCategoryFilter !== "all" && c.category !== changelogCategoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.executedByName.toLowerCase().includes(q) ||
        (c.versionTag || "").toLowerCase().includes(q) ||
        c.affectedModules.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [changelogs, changelogSearch, changelogCategoryFilter]);

  // Filtered Unified Activities
  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (actCategory !== "all" && a.sourceCategory !== actCategory) return false;
      if (actSeverity !== "all" && a.severity !== actSeverity) return false;
      if (actFromDate && a.date < actFromDate) return false;
      if (actToDate && a.date > actToDate) return false;
      if (!q) return true;
      return (
        a.summary.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.sourceLabel.toLowerCase().includes(q) ||
        a.actionType.toLowerCase().includes(q)
      );
    });
  }, [activities, actSearch, actCategory, actSeverity, actFromDate, actToDate]);

  // Changelog Handlers
  const openAddChangelog = () => {
    setEditingChangelog(null);
    setChgTitle("");
    setChgCategory("feature");
    setChgDescription("");
    setChgModules("");
    setChgVersionTag(overview?.activeVersion?.version || "v1.0.0");
    setChgExecutor(user?.name || "مالك المنظومة");
    setIsChangelogModalOpen(true);
  };

  const openEditChangelog = (entry: OwnerChangeLogEntry) => {
    setEditingChangelog(entry);
    setChgTitle(entry.title);
    setChgCategory(entry.category);
    setChgDescription(entry.description);
    setChgModules(entry.affectedModules.join(", "));
    setChgVersionTag(entry.versionTag || "");
    setChgExecutor(entry.executedByName);
    setIsChangelogModalOpen(true);
  };

  const handleSaveChangelog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingChangelog(true);
    setFeedback(null);
    try {
      const endpoint = editingChangelog
        ? `/api/owner/changelogs/${encodeURIComponent(editingChangelog.id)}`
        : "/api/owner/changelogs";
      const method = editingChangelog ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: chgTitle,
          category: chgCategory,
          description: chgDescription,
          affectedModules: chgModules,
          versionTag: chgVersionTag || null,
          executedByName: chgExecutor,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حفظ التعديل البرمجي.");
        return;
      }
      setIsChangelogModalOpen(false);
      showToast("success", data.message || "تم حفظ التعديل البرمجي بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
    } finally {
      setSavingChangelog(false);
    }
  };

  const handleDeleteChangelog = async (id: string) => {
    try {
      const res = await fetch(`/api/owner/changelogs/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حذف السجل.");
        return;
      }
      showToast("success", data.message || "تم حذف السجل.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  // Version Handlers
  const openNewVersionModal = () => {
    setVerNumber("");
    setVerTitle("");
    setVerChannel("production");
    setVerStatus("active");
    setVerNotes("");
    setVerExecutor(user?.name || "مالك المنظومة");
    setIsVersionModalOpen(true);
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVersion(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: verNumber,
          title: verTitle,
          channel: verChannel,
          status: verStatus,
          releaseNotes: verNotes,
          releasedByName: verExecutor,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر إصدار النسخة.");
        return;
      }
      setIsVersionModalOpen(false);
      showToast("success", data.message || "تم إصدار النسخة الجديدة بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
    } finally {
      setSavingVersion(false);
    }
  };

  const handleChangeVersionStatus = async (id: string, status: AppVersionStatus) => {
    try {
      const res = await fetch(`/api/owner/versions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تحديث حالة الإصدار."));
        return;
      }
      showToast("success", data.message || "تم تحديث حالة الإصدار.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handlePublishVersionLive = async (verId: string) => {
    setPublishingVersionId(verId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/owner/versions/${encodeURIComponent(verId)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applySnapshot: true }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر نشر الإصدار على نفس الرابط."));
        return;
      }
      showToast(
        "success",
        data.message || "تم نشر وتحديث التطبيق لجميع المستخدمين مع بقاء الرابط ثابتاً."
      );
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setPublishingVersionId(null);
    }
  };

  const handleConfirmRollback = async () => {
    if (!confirmRollbackTarget) return;
    setRollingBack(true);
    setFeedback(null);
    try {
      const endpoint = confirmRollbackTarget.isPreviousShortcut
        ? "/api/owner/versions/rollback-previous"
        : `/api/owner/versions/${encodeURIComponent(confirmRollbackTarget.id)}/rollback`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restoreDatabaseBackup: rollbackIncludeDb }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تنفيذ الاستعادة الفورية."));
        return;
      }
      setConfirmRollbackTarget(null);
      setRollbackIncludeDb(false);
      showToast("success", data.message || "تمت الاستعادة الفورية للإصدار بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الاستعادة الفورية.");
    } finally {
      setRollingBack(false);
    }
  };

  // Auto-Backup Handlers
  const handleSaveAutoBackupSchedule = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingAutoBackup(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: autoBackupCfg.enabled,
          retentionCount: autoBackupCfg.retentionCount,
          intervalHours: autoBackupCfg.intervalHours,
          preferredTime: autoBackupCfg.preferredTime,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حفظ جدولة النسخ اليومي."));
        return;
      }
      if (data.autoBackupConfig) setAutoBackupCfg(data.autoBackupConfig);
      showToast("success", data.message || "تم حفظ إعدادات النسخ الاحتياطي التلقائي اليومي.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingAutoBackup(false);
    }
  };

  const handleRunDailyBackupNow = async () => {
    setRunningDailyNow(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/run-daily-now", { method: "POST" });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تنفيذ النسخ اليومي الآن."));
        return;
      }
      if (data.autoBackupConfig) setAutoBackupCfg(data.autoBackupConfig);
      showToast("success", data.message || "تم تنفيذ وحفظ النسخة الاحتياطية اليومية.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setRunningDailyNow(false);
    }
  };

  // No-Code Dynamic App Builder Handlers
  const resetBuilderForm = () => {
    setEditingModuleId(null);
    setModTitle("");
    setModDescription("");
    setModInstructions("");
    setModTasks([]);
    setModIcon("Layers");
    setModPlacement("custom");
    setModOrder(dynamicModules.length);
    setModEnabled(true);
    setModPublished(true);
    setModHiddenFromMenu(false);
    setModAllowAttachments(true);
    setModAllowedKinds(["image", "video", "file"]);
    setModMaxAttachments(10);
    setModEnableWorkflow(true);
    setModPermissions({
      visibleToRoles: ["owner", "manager", "employee"],
      primaryManagerOnly: false,
      allowCreateRoles: ["owner", "manager", "employee"],
      allowEditRoles: ["owner", "manager"],
      allowDeleteRoles: ["owner"],
      allowStatusChangeRoles: ["owner", "manager"],
      employeeScope: "all_records",
    });
    setModFields([createEmptyField(0)]);
    setModRequestTypes([]);
    setExpandedRequestIds({});
    setSelectedDirectPreset("");
    setSelectedReqPresetMap({});
  };

  const loadModuleIntoBuilder = (mod: DynamicModuleDefinition) => {
    setEditingModuleId(mod.id);
    setModTitle(mod.title);
    setModDescription(mod.description || "");
    setModInstructions(mod.instructions || "");
    setModTasks(
      (mod.tasks || []).map((t, idx) => ({ ...t, order: idx }))
    );
    setModIcon(mod.icon || "Layers");
    setModPlacement(mod.sidebarPlacement || "custom");
    setModOrder(mod.order ?? 0);
    setModEnabled(Boolean(mod.enabled));
    setModPublished(mod.published !== false);
    setModHiddenFromMenu(Boolean(mod.hiddenFromMenu));
    setModAllowAttachments(mod.allowAttachments !== false);
    setModAllowedKinds(
      mod.allowedAttachmentKinds && mod.allowedAttachmentKinds.length > 0
        ? [...mod.allowedAttachmentKinds]
        : [...DEFAULT_ATTACHMENT_KINDS]
    );
    setModMaxAttachments(mod.maxAttachments || 10);
    setModEnableWorkflow(Boolean(mod.enableStatusWorkflow));
    setModPermissions({
      visibleToRoles: [...(mod.permissions?.visibleToRoles || ["owner"])],
      primaryManagerOnly: Boolean(mod.permissions?.primaryManagerOnly),
      allowCreateRoles: [...(mod.permissions?.allowCreateRoles || ["owner"])],
      allowEditRoles: [...(mod.permissions?.allowEditRoles || ["owner"])],
      allowDeleteRoles: [...(mod.permissions?.allowDeleteRoles || ["owner"])],
      allowStatusChangeRoles: [
        ...(mod.permissions?.allowStatusChangeRoles || ["owner", "manager"]),
      ],
      employeeScope: mod.permissions?.employeeScope || "all_records",
    });
    setModFields(
      (mod.fields || []).map((f, idx) => ({ ...f, order: idx, options: [...(f.options || [])] }))
    );
    const loadedReqs = (mod.requestTypes || []).map((req, idx) => ({
      ...req,
      order: idx,
      allowedAttachmentKinds:
        req.allowedAttachmentKinds && req.allowedAttachmentKinds.length > 0
          ? [...req.allowedAttachmentKinds]
          : [...DEFAULT_ATTACHMENT_KINDS],
      fields: (req.fields || []).map((f, fIdx) => ({
        ...f,
        order: fIdx,
        options: [...(f.options || [])],
      })),
    }));
    setModRequestTypes(loadedReqs);
    setExpandedRequestIds(loadedReqs.length > 0 ? { [loadedReqs[0].id]: true } : {});
  };

  const togglePermissionRole = (
    permKey:
      | "visibleToRoles"
      | "allowCreateRoles"
      | "allowEditRoles"
      | "allowDeleteRoles"
      | "allowStatusChangeRoles",
    role: DynamicRole
  ) => {
    setModPermissions((prev) => {
      const current = new Set(prev[permKey] || []);
      if (current.has(role)) {
        current.delete(role);
      } else {
        current.add(role);
      }
      const next: DynamicModulePermissions = {
        ...prev,
        [permKey]: Array.from(current) as DynamicRole[],
      };
      // If unchecking visibleToRoles, also remove from create/edit/delete/status
      if (permKey === "visibleToRoles" && !current.has(role)) {
        next.allowCreateRoles = next.allowCreateRoles.filter((r) => r !== role);
        next.allowEditRoles = next.allowEditRoles.filter((r) => r !== role);
        next.allowDeleteRoles = next.allowDeleteRoles.filter((r) => r !== role);
        next.allowStatusChangeRoles = (next.allowStatusChangeRoles || []).filter(
          (r) => r !== role
        );
      }
      // If granting any action, automatically make visible
      if (permKey !== "visibleToRoles" && current.has(role)) {
        const vis = new Set(next.visibleToRoles || []);
        vis.add(role);
        next.visibleToRoles = Array.from(vis) as DynamicRole[];
      }
      return next;
    });
  };

  const applyPermissionPreset = (preset: "owner_only" | "primary_mgr" | "managers" | "all") => {
    if (preset === "owner_only") {
      setModPermissions({
        visibleToRoles: ["owner"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner"],
        allowEditRoles: ["owner"],
        allowDeleteRoles: ["owner"],
        allowStatusChangeRoles: ["owner"],
        employeeScope: "all_records",
      });
    } else if (preset === "primary_mgr") {
      setModPermissions({
        visibleToRoles: ["owner", "manager"],
        primaryManagerOnly: true,
        allowCreateRoles: ["owner", "manager"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner"],
        allowStatusChangeRoles: ["owner", "manager"],
        employeeScope: "all_records",
      });
    } else if (preset === "managers") {
      setModPermissions({
        visibleToRoles: ["owner", "manager"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner", "manager"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner", "manager"],
        allowStatusChangeRoles: ["owner", "manager"],
        employeeScope: "all_records",
      });
    } else {
      setModPermissions({
        visibleToRoles: ["owner", "manager", "employee"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner", "manager", "employee"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner"],
        allowStatusChangeRoles: ["owner", "manager"],
        employeeScope: "all_records",
      });
    }
  };

  const toggleModAttachmentKind = (kind: DynamicAttachmentKind) => {
    setModAllowedKinds((prev) => {
      const exists = prev.includes(kind);
      const next = exists ? prev.filter((k) => k !== kind) : [...prev, kind];
      return next.length > 0 ? next : [kind];
    });
  };

  const addRequestTemplate = (category: DynamicRequestCategory = "custom") => {
    const newReq = createRequestTemplatePreset(modRequestTypes.length, category);
    setModRequestTypes((prev) => [...prev, newReq]);
    setExpandedRequestIds((prev) => ({ ...prev, [newReq.id]: true }));
    if (modFields.length === 1 && !modFields[0].label.trim()) {
      setModFields([]);
    }
  };

  const applySectionQuickPreset = (
    preset: "operations_requests" | "violations_reports" | "field_photography" | "custom_log"
  ) => {
    setEditingModuleId(null);
    if (preset === "operations_requests") {
      setModTitle("الطلبات والخدمات الميدانية");
      setModDescription("قسم متكامل لرفع طلبات التصوير والخدمات والمهام مع إرفاق الصور والفيديو والملفات.");
      setModInstructions("يرجى إرفاق صورة أو فيديو واضح من الكاميرا أو المعرض عند تقديم الطلب، ومراجعة المهام التشغيلية أدناه.");
      setModTasks([
        {
          ...createEmptySectionTask(0),
          title: "مراجعة الطلبات الجديدة والبت فيها يومياً",
          priority: "high",
          assignedToRole: "manager",
        },
        {
          ...createEmptySectionTask(1),
          title: "توثيق حالة التنفيذ بالصور قبل إغلاق الطلب",
          priority: "normal",
          assignedToRole: "all",
        },
      ]);
      setModIcon("ClipboardList");
      setModPlacement("custom");
      setModEnabled(true);
      setModPublished(true);
      setModHiddenFromMenu(false);
      setModAllowAttachments(true);
      setModAllowedKinds(["image", "video", "file"]);
      setModMaxAttachments(12);
      setModEnableWorkflow(true);
      applyPermissionPreset("all");
      const r1 = createRequestTemplatePreset(0, "photo_request");
      const r2 = createRequestTemplatePreset(1, "service_request");
      const r3 = createRequestTemplatePreset(2, "task");
      setModFields([]);
      setModRequestTypes([r1, r2, r3]);
      setExpandedRequestIds({ [r1.id]: true });
    } else if (preset === "violations_reports") {
      setModTitle("رصد المخالفات والبلاغات والتقارير");
      setModDescription("قسم ديناميكي لرصد المخالفات الميدانية ورفع البلاغات والتقارير الدورية مع الصور والفيديو.");
      setModInstructions("تأكد من تحديد موقع الرصد وإرفاق صورة توثيقية واضحة للمخالفة أو البلاغ.");
      setModTasks([
        {
          ...createEmptySectionTask(0),
          title: "اعتماد أو معالجة البلاغات العاجلة خلال نفس الوردية",
          priority: "urgent",
          assignedToRole: "manager",
        },
      ]);
      setModIcon("AlertTriangle");
      setModPlacement("safety");
      setModEnabled(true);
      setModPublished(true);
      setModHiddenFromMenu(false);
      setModAllowAttachments(true);
      setModAllowedKinds(["image", "video", "file"]);
      setModMaxAttachments(12);
      setModEnableWorkflow(true);
      applyPermissionPreset("all");
      const r1 = createRequestTemplatePreset(0, "violation");
      const r2 = createRequestTemplatePreset(1, "incident_report");
      const r3 = createRequestTemplatePreset(2, "report");
      setModFields([]);
      setModRequestTypes([r1, r2, r3]);
      setExpandedRequestIds({ [r1.id]: true });
    } else if (preset === "field_photography") {
      setModTitle("التصوير والتوثيق الميداني");
      setModDescription("رفع طلبات وتقارير التصوير الميداني بالصور والفيديو المباشر.");
      setModInstructions("");
      setModTasks([]);
      setModIcon("Camera");
      setModPlacement("safety");
      setModEnabled(true);
      setModPublished(true);
      setModHiddenFromMenu(false);
      setModAllowAttachments(true);
      setModAllowedKinds(["image", "video", "file"]);
      setModMaxAttachments(12);
      setModEnableWorkflow(true);
      applyPermissionPreset("all");
      const r1 = createRequestTemplatePreset(0, "photo_request");
      setModFields([]);
      setModRequestTypes([r1]);
      setExpandedRequestIds({ [r1.id]: true });
    } else {
      setModTitle("سجل مخصص بالمرفقات");
      setModDescription("نموذج مباشر لإدخال السجلات وإرفاق الصور والملفات.");
      setModInstructions("");
      setModTasks([]);
      setModIcon("Layers");
      setModPlacement("custom");
      setModEnabled(true);
      setModPublished(true);
      setModHiddenFromMenu(false);
      setModAllowAttachments(true);
      setModAllowedKinds(["image", "video", "file"]);
      setModMaxAttachments(10);
      setModEnableWorkflow(true);
      applyPermissionPreset("all");
      setModRequestTypes([]);
      setModFields([
        { ...createEmptyField(0), label: "العنوان / الموضوع", required: true },
        { ...createEmptyField(1), key: "media_file", label: "صورة أو مرفق", type: "media" },
        { ...createEmptyField(2), key: "notes", label: "ملاحظات", type: "textarea", showInTable: false },
      ]);
      setExpandedRequestIds({});
    }
  };

  const updateRequestTemplate = (
    reqId: string,
    updater: (req: DynamicRequestTemplate) => DynamicRequestTemplate
  ) => {
    setModRequestTypes((prev) => prev.map((r) => (r.id === reqId ? updater(r) : r)));
  };

  const toggleRequestPermissionRole = (
    reqId: string,
    permKey:
      | "visibleToRoles"
      | "allowCreateRoles"
      | "allowEditRoles"
      | "allowDeleteRoles"
      | "allowStatusChangeRoles",
    role: DynamicRole
  ) => {
    updateRequestTemplate(reqId, (req) => {
      const basePerms: DynamicModulePermissions = {
        visibleToRoles: req.permissions?.visibleToRoles || [...modPermissions.visibleToRoles],
        allowCreateRoles: req.permissions?.allowCreateRoles || [...modPermissions.allowCreateRoles],
        allowEditRoles: req.permissions?.allowEditRoles || [...modPermissions.allowEditRoles],
        allowDeleteRoles: req.permissions?.allowDeleteRoles || [...modPermissions.allowDeleteRoles],
        allowStatusChangeRoles: req.permissions?.allowStatusChangeRoles || [
          ...(modPermissions.allowStatusChangeRoles || ["owner", "manager"]),
        ],
        primaryManagerOnly:
          req.permissions?.primaryManagerOnly ?? modPermissions.primaryManagerOnly,
        employeeScope: req.permissions?.employeeScope ?? modPermissions.employeeScope,
      };
      const cur = new Set(basePerms[permKey] || []);
      if (cur.has(role)) cur.delete(role);
      else cur.add(role);
      basePerms[permKey] = Array.from(cur) as DynamicRole[];
      if (permKey === "visibleToRoles" && !cur.has(role)) {
        basePerms.allowCreateRoles = basePerms.allowCreateRoles.filter((r) => r !== role);
        basePerms.allowEditRoles = basePerms.allowEditRoles.filter((r) => r !== role);
        basePerms.allowDeleteRoles = basePerms.allowDeleteRoles.filter((r) => r !== role);
        basePerms.allowStatusChangeRoles = (basePerms.allowStatusChangeRoles || []).filter(
          (r) => r !== role
        );
      }
      if (permKey !== "visibleToRoles" && cur.has(role)) {
        const vis = new Set(basePerms.visibleToRoles || []);
        vis.add(role);
        basePerms.visibleToRoles = Array.from(vis) as DynamicRole[];
      }
      return { ...req, permissions: basePerms };
    });
  };

  const submitDynamicModulePayload = async (publishFlag: boolean) => {
    setSavingModule(true);
    setFeedback(null);
    try {
      const cleanDirectFields = modFields
        .filter((f) => f.label.trim().length > 0)
        .map((f, idx) => ({ ...f, order: idx }));

      const cleanRequests = modRequestTypes.map((req, idx) => ({
        ...req,
        order: idx,
        fields: (req.fields || [])
          .filter((f) => f.label.trim().length > 0)
          .map((f, fIdx) => ({ ...f, order: fIdx })),
      }));

      const cleanTasks = modTasks
        .filter((t) => t.title.trim().length > 0)
        .map((t, idx) => ({ ...t, order: idx }));

      if (cleanDirectFields.length === 0 && cleanRequests.length === 0) {
        showToast("error", "أضف حقلاً واحداً على الأقل أو أنشئ نموذج طلب/مخالفة/بلاغ داخل القسم.");
        setSavingModule(false);
        return;
      }

      const endpoint = editingModuleId
        ? `/api/owner/dynamic-modules/${encodeURIComponent(editingModuleId)}`
        : "/api/owner/dynamic-modules";
      const method = editingModuleId ? "PUT" : "POST";

      const payload = {
        title: modTitle,
        description: modDescription,
        instructions: modInstructions,
        tasks: cleanTasks,
        icon: modIcon,
        sidebarPlacement: modPlacement,
        order: modOrder,
        enabled: modEnabled,
        published: publishFlag,
        hiddenFromMenu: modHiddenFromMenu,
        allowAttachments: modAllowAttachments,
        allowedAttachmentKinds: modAllowedKinds,
        maxAttachments: modMaxAttachments,
        enableStatusWorkflow: modEnableWorkflow,
        permissions: modPermissions,
        fields: cleanDirectFields,
        requestTypes: cleanRequests,
      };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حفظ القسم الديناميكي."));
        return;
      }

      showToast(
        "success",
        publishFlag
          ? data.message || "تم اعتماد ونشر القسم ومزامنته للمستخدمين المصرح لهم على نفس الرابط."
          : `تم حفظ القسم "${modTitle}" كمسودة للمعاينة قبل النشر.`
      );
      resetBuilderForm();
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء حفظ القسم.");
    } finally {
      setSavingModule(false);
    }
  };

  const handleSaveDynamicModule = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitDynamicModulePayload(true);
  };

  const openBuilderPreviewModal = (savedMod?: DynamicModuleDefinition) => {
    const targetMod: DynamicModuleDefinition = savedMod || {
      id: editingModuleId || "preview-draft",
      slug: "preview",
      title: modTitle.trim() || "معاينة قسم جديد",
      description: modDescription.trim(),
      instructions: modInstructions.trim(),
      tasks: modTasks.filter((t) => t.title.trim().length > 0),
      icon: modIcon,
      sidebarPlacement: modPlacement,
      enabled: modEnabled,
      published: modPublished,
      hiddenFromMenu: modHiddenFromMenu,
      order: modOrder,
      fields: modFields.filter((f) => f.label.trim().length > 0),
      allowAttachments: modAllowAttachments,
      allowedAttachmentKinds: modAllowedKinds,
      maxAttachments: modMaxAttachments,
      enableStatusWorkflow: modEnableWorkflow,
      requestTypes: modRequestTypes,
      permissions: modPermissions,
      createdAt: new Date().toISOString(),
      createdBy: user?.name || "المالك",
    };
    setPreviewDraftModule(targetMod);
    setPreviewActiveReqId(targetMod.requestTypes?.[0]?.id || "");
    setPreviewOpen(true);
  };

  const handleMoveModuleOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= dynamicModules.length || reorderingModules) return;
    setReorderingModules(true);
    try {
      const reordered = [...dynamicModules];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIdx, 0, moved);
      const res = await fetch("/api/owner/dynamic-modules/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleIds: reordered.map((m) => m.id) }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر إعادة ترتيب الأقسام."));
        return;
      }
      showToast("success", data.message || "تم تحديث ترتيب الأقسام ومزامنته فوراً.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الترتيب.");
    } finally {
      setReorderingModules(false);
    }
  };

  const handleToggleModuleHidden = async (mod: DynamicModuleDefinition) => {
    try {
      const nextHidden = !mod.hiddenFromMenu;
      const res = await fetch(`/api/owner/dynamic-modules/${encodeURIComponent(mod.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...mod, hiddenFromMenu: nextHidden }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تغيير إظهار القسم."));
        return;
      }
      showToast(
        "success",
        nextHidden
          ? `تم إخفاء القسم "${mod.title}" من القائمة الجانبية مع بقاء بياناته محفوظة.`
          : `تم إظهار القسم "${mod.title}" في القائمة الجانبية للمصرح لهم.`
      );
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handlePublishDraftModule = async (mod: DynamicModuleDefinition, nextPublished = true) => {
    try {
      const res = await fetch(
        `/api/owner/dynamic-modules/${encodeURIComponent(mod.id)}/publish`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ published: nextPublished }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تغيير حالة النشر."));
        return;
      }
      showToast("success", data.message || "تم تحديث حالة نشر القسم.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const openOwnerRecordsModal = async (mod: DynamicModuleDefinition) => {
    setRecordsModalModule(mod);
    setRecordsModalItems([]);
    setRecordsModalLoading(true);
    try {
      const res = await fetch(`/api/owner/dynamic-modules/${encodeURIComponent(mod.id)}/records`, {
        cache: "no-store",
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر جلب سجلات القسم."));
        return;
      }
      setRecordsModalItems(Array.isArray(data.records) ? data.records : []);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setRecordsModalLoading(false);
    }
  };

  const handleOwnerQuickRecordStatus = async (
    moduleId: string,
    recordId: string,
    nextStatus: DynamicRequestStatus
  ) => {
    setUpdatingModalRecordId(recordId);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(moduleId)}/records/${encodeURIComponent(
          recordId
        )}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تحديث الحالة."));
        return;
      }
      if (data.record) {
        setRecordsModalItems((prev) => prev.map((r) => (r.id === recordId ? data.record : r)));
      }
      showToast("success", `تم تحديث حالة السجل إلى "${OWNER_RECORD_STATUS_LABELS[nextStatus]}".`);
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setUpdatingModalRecordId(null);
    }
  };

  const handleOwnerDeleteModalRecord = async (moduleId: string, recordId: string) => {
    setUpdatingModalRecordId(recordId);
    try {
      const res = await fetch(
        `/api/dynamic-modules/${encodeURIComponent(moduleId)}/records/${encodeURIComponent(
          recordId
        )}`,
        { method: "DELETE" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حذف السجل."));
        return;
      }
      setRecordsModalItems((prev) => prev.filter((r) => r.id !== recordId));
      showToast("success", data.message || "تم حذف السجل.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setUpdatingModalRecordId(null);
    }
  };

  const handleToggleModuleEnabled = async (mod: DynamicModuleDefinition) => {
    try {
      const res = await fetch(`/api/owner/dynamic-modules/${encodeURIComponent(mod.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...mod, enabled: !mod.enabled }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تغيير حالة القسم."));
        return;
      }
      showToast("success", `تم ${!mod.enabled ? "تفعيل" : "إيقاف"} القسم "${mod.title}" ومزامنته فوراً.`);
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleConfirmDeleteModule = async () => {
    if (!confirmDeleteModule) return;
    setDeletingModule(true);
    try {
      const res = await fetch(
        `/api/owner/dynamic-modules/${encodeURIComponent(confirmDeleteModule.id)}`,
        { method: "DELETE" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حذف القسم."));
        return;
      }
      if (editingModuleId === confirmDeleteModule.id) {
        resetBuilderForm();
      }
      setConfirmDeleteModule(null);
      showToast("success", data.message || "تم حذف القسم المخصص وسجلاته.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setDeletingModule(false);
    }
  };

  // Backup Handlers
  const handleCreateBackup = async (customLabel?: string) => {
    setCreatingBackup(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: customLabel || backupLabel || undefined,
          note: backupNote || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر إنشاء النسخة الاحتياطية.");
        return;
      }
      setBackupLabel("");
      setBackupNote("");
      showToast("success", data.message || "تم إنشاء النسخة الاحتياطية بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء النسخ الاحتياطي.");
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async (bkp: DatabaseBackupRecord) => {
    try {
      const res = await fetch(`/api/owner/backups/${encodeURIComponent(bkp.id)}/download`);
      if (!res.ok) {
        showToast("error", "تعذر تنزيل ملف النسخة الاحتياطية.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `raseen-${bkp.code}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("success", `تم تنزيل النسخة الاحتياطية [${bkp.code}].`);
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء تنزيل الملف.");
    }
  };

  const handleConfirmRestoreServerBackup = async () => {
    if (!confirmRestoreBackup) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/owner/backups/${encodeURIComponent(confirmRestoreBackup.id)}/restore`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "فشلت عملية الاستعادة.");
        return;
      }
      setConfirmRestoreBackup(null);
      showToast("success", data.message || "تمت استعادة النسخة الاحتياطية بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الاستعادة.");
    } finally {
      setRestoring(false);
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.users) || !parsed.settings) {
        showToast("error", "الملف المختار لا يطابق بنية قاعدة بيانات رَصِين المعتمدة.");
        return;
      }
      setConfirmUploadRestore({
        fileName: file.name,
        snapshot: parsed,
        usersCount: parsed.users.filter((u: any) => u.role !== "owner").length,
        attendanceCount: Array.isArray(parsed.attendance) ? parsed.attendance.length : 0,
      });
    } catch {
      showToast("error", "تعذر قراءة الملف. يرجى اختيار ملف JSON صالح للنسخة الاحتياطية.");
    }
  };

  const handleExecuteUploadRestore = async () => {
    if (!confirmUploadRestore) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/import-restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: confirmUploadRestore.fileName,
          snapshot: confirmUploadRestore.snapshot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر استيراد النسخة الاحتياطية.");
        return;
      }
      setConfirmUploadRestore(null);
      showToast("success", data.message || "تمت استعادة قاعدة البيانات من الملف بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء رفع النسخة الاحتياطية.");
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDeleteBackup = async () => {
    if (!confirmDeleteBackup) return;
    try {
      const res = await fetch(
        `/api/owner/backups/${encodeURIComponent(confirmDeleteBackup.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حذف النسخة الاحتياطية.");
        return;
      }
      setConfirmDeleteBackup(null);
      showToast("success", data.message || "تم حذف النسخة الاحتياطية.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  // Export Unified Activities CSV
  const handleExportActivitiesCsv = () => {
    const header = ["التاريخ", "الوقت", "القسم", "نوع الحدث", "المنفذ", "الدور", "الخطورة", "التفاصيل"];
    const rows = filteredActivities.map((a) => [
      a.date,
      a.time,
      a.sourceLabel,
      a.actionType,
      a.actorName,
      a.actorRole,
      a.severity,
      a.summary.replace(/"/g, '""'),
    ]);
    const csv =
      "\uFEFF" +
      [header.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `raseen-owner-activities-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // Update Owner Security & Profile
  const handleSaveOwnerSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword && newPassword !== confirmNewPassword) {
      showToast("error", "كلمة المرور الجديدة وتأكيدها غير متطابقتين.");
      return;
    }
    setSavingSecurity(true);
    try {
      const res = await fetch("/api/owner/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ownerName,
          phone: ownerPhone,
          email: null,
          currentPassword: newPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حفظ إعدادات حساب المالك.");
        return;
      }
      if (data.user) {
        syncOwnerSession(data.user, data.ownerToken);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      showToast("success", data.message || "تم تحديث بيانات وأمان المالك بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingSecurity(false);
    }
  };

  // Complete Official Password Recovery (after One-Time Temporary Code Login)
  const handleCompletePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (recoveryNewPassword.length < 8) {
      showToast("error", "كلمة المرور الرسمية الجديدة يجب ألا تقل عن 8 خانات.");
      return;
    }
    if (recoveryNewPassword !== recoveryConfirmPassword) {
      showToast("error", "كلمة المرور الرسمية وتأكيدها غير متطابقتين.");
      return;
    }
    setSavingRecoveryPassword(true);
    try {
      const res = await fetch("/api/owner/complete-password-recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword: recoveryNewPassword,
          confirmPassword: recoveryConfirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حفظ كلمة المرور الرسمية الجديدة.");
        return;
      }
      if (data.user) {
        syncOwnerSession(data.user, data.ownerToken);
      }
      setRecoveryNewPassword("");
      setRecoveryConfirmPassword("");
      showToast(
        "success",
        data.message ||
          "تم حفظ كلمة المرور الرسمية الجديدة وإلغاء الرمز المؤقت نهائياً. أصبح الدخول بكلمة المرور الجديدة فقط."
      );
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingRecoveryPassword(false);
    }
  };

  const getSecurityActionLabel = (actionType: OwnerSecurityLogRecord["actionType"]): string => {
    switch (actionType) {
      case "owner_recovery_code_issued":
        return "إصدار رمز استعادة مؤقت";
      case "owner_recovery_code_revoked":
        return "إلغاء رمز الدخول المؤقت";
      case "owner_recovery_login":
        return "دخول مؤقت للمالك (لمرة واحدة)";
      case "owner_recovery_login_failed":
        return "فشل دخول برمز مؤقت";
      case "owner_password_recovered":
        return "تعيين كلمة مرور رسمية وإلغاء المؤقت";
      case "owner_login":
        return "دخول رسمي للمالك";
      case "owner_login_failed":
        return "فشل دخول للمالك";
      case "unauthorized_owner_api_attempt":
        return "محاولة وصول غير مصرح بها";
      case "owner_password_rotated":
        return "تحديث كلمة مرور المالك";
      case "owner_profile_updated":
        return "تحديث بيانات المالك";
      default:
        return actionType;
    }
  };

  const navTabs: { id: OwnerSubTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: "overview", label: "لوحة المالك", icon: ShieldCheck },
    { id: "master_data_center", label: "مركز البيانات المركزي (12)", icon: Database, badge: 12 },
    { id: "ultimate_studio", label: "استديو رَصِين الشامل AI", icon: Wand2 },
    { id: "organizations", label: "الجهات والشركات", icon: Building2 },
    { id: "builder", label: "منشئ الأقسام والخانات الديناميكي", icon: FolderPlus, badge: dynamicModules.length },
    { id: "addons_center", label: "الإضافات والوحدات (9)", icon: Layers, badge: 9 },
    { id: "dev_center", label: "مركز الهندسة والبرمجة (16)", icon: Code2, badge: 16 },
    { id: "apps_management", label: "إدارة التطبيقات", icon: Palette },
    { id: "employee_chat_mgmt", label: "إدارة شات الموظفين", icon: MessageSquare },
    { id: "maintenance_mgmt", label: "إدارة الصيانة", icon: Wrench },
    { id: "drills_ai_mgmt", label: "محلل الفرضيات RASEEN AI", icon: Sparkles },
    { id: "attendance_policy", label: "سياسة التأخير والغياب", icon: CalendarClock },
    { id: "versions", label: "التحديث والاستعادة", icon: GitBranch, badge: versions.length },
    { id: "backups", label: "النسخ الاحتياطي التلقائي", icon: Database, badge: backups.length },
    { id: "changelogs", label: "التعديلات البرمجية", icon: Code2, badge: changelogs.length },
    { id: "activities", label: "السجل الشامل للأنشطة", icon: Activity, badge: activities.length },
    { id: "security", label: "حماية وأمان المالك", icon: KeyRound },
  ];

  const ownerThemeDesign = ultimateRuntime?.ownerInterfaceDesign;

  return (
    <div dir="rtl" className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Top Executive Bar */}
      <header
        className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={
          ownerThemeDesign?.accentColor
            ? { borderTopWidth: "3px", borderTopColor: ownerThemeDesign.accentColor }
            : undefined
        }
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0a2540] text-white border border-cyan-500/40">
              <Lock className="w-3 h-3 text-cyan-300" />
              <span>مركز المالك الحصري</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
              <Globe className="w-3 h-3" />
              <span>رابط ثابت وموحد لجميع المستخدمين</span>
            </span>
            <span className="font-mono tabular-nums">
              {overview?.activeVersion?.version || "v1.0.0"}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white tracking-tight">
            {ownerThemeDesign?.customHeaderTitle?.trim() ||
              "مركز المالك — التحديث الفوري، النسخ التلقائي، واستديو التصميم الشامل"}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            تحديث ونشر مباشر دون تغيير الرابط، استعادة فورية للإصدار السابق، نسخ احتياطي يومي آلي، واستديو ذكي لتصميم وتطوير جميع واجهات التطبيق.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadAllOwnerData(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0891b2] ${refreshing ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>

          {overview?.previousRollbackCandidate && (
            <button
              type="button"
              onClick={() => {
                setRollbackIncludeDb(false);
                setConfirmRollbackTarget({
                  id: overview.previousRollbackCandidate!.id,
                  version: overview.previousRollbackCandidate!.version,
                  title: overview.previousRollbackCandidate!.title,
                  isPreviousShortcut: true,
                });
              }}
              className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة فورية ({overview.previousRollbackCandidate.version})</span>
            </button>
          )}

          {overview?.activeVersion && (
            <button
              type="button"
              onClick={() => handlePublishVersionLive(overview.activeVersion!.id)}
              disabled={publishingVersionId === overview.activeVersion.id}
              className="h-9 px-3.5 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              <Rocket className="w-3.5 h-3.5 text-cyan-300" />
              <span>
                {publishingVersionId === overview.activeVersion.id
                  ? "جاري البث..."
                  : "تحديث دون تغيير الرابط"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSubTab("ultimate_studio")}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === "ultimate_studio"
                ? "bg-gradient-to-l from-cyan-500 to-teal-500 text-slate-950 shadow-sm"
                : "bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-900 dark:text-cyan-200 border border-cyan-400/50"
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>استديو التصميم الشامل AI</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("organizations")}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === "organizations"
                ? "bg-amber-500 text-slate-950 border border-amber-300"
                : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-400/50"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>إدارة الجهات والشركات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("builder")}
            className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>منشئ الخانات</span>
          </button>
        </div>
      </header>

      {/* Mandatory Post-Recovery Official Password Update Notice (Shown ONLY after Temporary Code Login) */}
      {user?.requiresOwnerPasswordReset && (
        <section
          aria-label="تحديث كلمة المرور الرسمية بعد الدخول المؤقت"
          className="bg-gradient-to-l from-[#0a2540] via-[#0b2b4a] to-[#06182c] border-2 border-amber-400/75 rounded-2xl p-4 sm:p-5 text-white shadow-lg space-y-3.5"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-amber-200">
                  تم الدخول بكلمة المرور المؤقتة — يرجى تعيين كلمة المرور الرسمية الجديدة الآن
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10.5px] font-bold">
                  جلسة استعادة مؤقتة
                </span>
              </div>
              <p className="text-xs text-cyan-100/90 leading-relaxed">
                لإكمال استعادة حساب المالك الرئيسي وحماية المركز بشكل دائم، قم بتعيين كلمة المرور الرسمية الجديدة وحفظها أدناه. فور الحفظ سيتم <strong>إلغاء كلمة المرور المؤقتة نهائياً</strong> وتوثيق الاستعادة في سجل الأمان، ليصبح الدخول مستقبلاً بكلمة المرور الرسمية الجديدة فقط.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCompletePasswordRecovery}
            className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-amber-200 mb-1">
                كلمة المرور الرسمية الجديدة (8 خانات على الأقل)
              </label>
              <div className="relative">
                <input
                  type={showRecoveryPasswords ? "text" : "password"}
                  dir="ltr"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={recoveryNewPassword}
                  onChange={(e) => setRecoveryNewPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور الرسمية الجديدة"
                  className="w-full h-10 px-3.5 pl-10 rounded-xl bg-[#041222] border border-cyan-400/45 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 text-right"
                />
                <button
                  type="button"
                  onClick={() => setShowRecoveryPasswords((prev) => !prev)}
                  aria-label={showRecoveryPasswords ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  className="absolute left-2.5 top-2.5 text-amber-300/80 hover:text-amber-200 cursor-pointer"
                >
                  {showRecoveryPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-amber-200 mb-1">
                تأكيد كلمة المرور الرسمية الجديدة
              </label>
              <div className="relative">
                <input
                  type={showRecoveryPasswords ? "text" : "password"}
                  dir="ltr"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={recoveryConfirmPassword}
                  onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور الرسمية"
                  className="w-full h-10 px-3.5 pl-10 rounded-xl bg-[#041222] border border-cyan-400/45 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 text-right"
                />
                <button
                  type="button"
                  onClick={() => setShowRecoveryPasswords((prev) => !prev)}
                  aria-label={showRecoveryPasswords ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  className="absolute left-2.5 top-2.5 text-amber-300/80 hover:text-amber-200 cursor-pointer"
                >
                  {showRecoveryPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingRecoveryPassword}
              className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingRecoveryPassword
                  ? "جارٍ الحفظ وإلغاء المؤقت..."
                  : "حفظ كلمة المرور الرسمية وإلغاء المؤقت"}
              </span>
            </button>
          </form>
        </section>
      )}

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

      {/* Horizontal Sub-Navigation */}
      <nav className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-[#0a2540] text-white border border-cyan-400/40"
                  : "text-slate-700 dark:text-slate-300 hover:bg-[#e4f3fa] dark:hover:bg-[#0e3254]"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-300"}`} />
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                    active
                      ? "bg-cyan-500/25 text-cyan-200"
                      : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Loading Skeleton */}
      {loading && !overview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] animate-pulse"
            />
          ))}
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* TAB 1: OWNER DASHBOARD OVERVIEW                                   */}
      {/* ================================================================= */}
      {activeSubTab === "overview" && overview && (
        <div className="space-y-5">
          {/* Primary Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>الإصدار النشط</span>
                <GitBranch className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.activeVersion?.version || "v1.0.0"}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {overview.activeVersion?.channel || "production"}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>التعديلات البرمجية</span>
                <Code2 className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalChangelogs}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تحديث وإضافة موثقة
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>النسخ الاحتياطية</span>
                <Database className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalBackups}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 truncate">
                DB: {formatBytes(overview.databaseFileSizeBytes)}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>حسابات المنظومة</span>
                <Users className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalEmployees + overview.counts.totalManagers}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                {overview.counts.totalManagers} مدير • {overview.counts.totalEmployees} موظف
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>سجل الأنشطة الشامل</span>
                <Activity className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalUnifiedActivities}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                حدث وتغيير مرصود
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>تنبيهات الحماية</span>
                <ShieldAlert
                  className={`w-4 h-4 ${
                    overview.counts.unauthorizedAttemptsCount > 0
                      ? "text-rose-600"
                      : "text-emerald-600"
                  }`}
                />
              </div>
              <div
                className={`mt-2 text-lg font-black font-mono tabular-nums ${
                  overview.counts.unauthorizedAttemptsCount > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-700 dark:text-emerald-400"
                }`}
              >
                {overview.counts.unauthorizedAttemptsCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                محاولات مرفوضة / فاشلة
              </div>
            </div>
          </div>

          {/* Operational Snapshot + Latest Backup */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#0891b2]" />
                  <span>أحدث الأنشطة والتغييرات عبر المنظومة</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("activities")}
                  className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  عرض السجل الكامل ←
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#143554] max-h-96 overflow-y-auto">
                {overview.recentActivities.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">لا توجد أنشطة مسجلة بعد.</div>
                ) : (
                  overview.recentActivities.slice(0, 10).map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getSeverityBadgeClasses(
                              item.severity
                            )}`}
                          >
                            {item.sourceLabel}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.actorName}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            ({item.actorRole})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                      <span
                        className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
                        dir="ltr"
                      >
                        {item.date} {item.time}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Latest Changelogs Summary */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-[#0891b2]" />
                    <span>آخر التعديلات البرمجية</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("changelogs")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    الكل
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {overview.recentChangelogs.slice(0, 4).map((chg) => (
                    <div key={chg.id} className="p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                          {chg.code}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400" dir="ltr">
                          {chg.date} · {chg.time}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {chg.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        المنفذ: {chg.executedByName}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Latest Backup & Auto-Daily Status */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#0891b2]" />
                    <span>النسخ الاحتياطي التلقائي اليومي</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("backups")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    إدارة الجدولة
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] bg-[#f7fbfe] dark:bg-[#06182c] px-2.5 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">الحالة التلقائية:</span>
                  <span
                    className={`font-bold ${
                      autoBackupCfg.enabled
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {autoBackupCfg.enabled
                      ? `مفعّل يومياً (${autoBackupCfg.retentionCount} نسخة محفوظة)`
                      : "متوقف"}
                  </span>
                </div>
                {overview.latestBackup ? (
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {overview.latestBackup.label}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{overview.latestBackup.code}</span>
                      <span>{formatBytes(overview.latestBackup.sizeBytes)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums" dir="ltr">
                      {overview.latestBackup.createdDate} {overview.latestBackup.createdTime}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <p>لم يتم إنشاء نسخة احتياطية يدوية بعد.</p>
                    <button
                      type="button"
                      onClick={handleRunDailyBackupNow}
                      className="w-full py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
                    >
                      تشغيل النسخة اليومية الأولى الآن
                    </button>
                  </div>
                )}
              </div>

              {/* Dynamic System Quick Card */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0891b2]" />
                    <span>منشئ خانات النظام الديناميكي</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("builder")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    فتح المنشئ
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                    <div className="text-base font-black font-mono text-[#0a2540] dark:text-white">
                      {overview.counts.enabledDynamicModules ?? dynamicModules.filter((m) => m.enabled).length}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">أقسام نشطة</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                    <div className="text-base font-black font-mono text-[#0891b2] dark:text-cyan-300">
                      {overview.counts.totalDynamicRecords ?? 0}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">سجل مرتبط بالقاعدة</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1B: NO-CODE APP FIELDS & SECTIONS BUILDER                     */}
      {/* ================================================================= */}
      {activeSubTab === "builder" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Existing Dynamic Modules List */}
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0891b2]" />
                  <span>الأقسام الديناميكية المحفوظة ({dynamicModules.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تظهر تلقائياً في القائمة الجانبية للمستخدمين المصرح لهم.
                </p>
              </div>
              <button
                type="button"
                onClick={resetBuilderForm}
                className="h-8 px-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>قسم جديد</span>
              </button>
            </div>

            {dynamicModules.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>لم تقم بإنشاء أي أقسام ديناميكية بعد.</p>
                <p className="text-[11px]">
                  استخدم «منشئ الأقسام والخانات الديناميكي» المجاور لإنشاء قسم ومهامه وتعليماته وحقوله وصلاحياته دون برمجة.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#143554]">
                {dynamicModules.map((mod, idx) => {
                  const isSelected = editingModuleId === mod.id;
                  const isDraft = mod.published === false;
                  const isHidden = Boolean(mod.hiddenFromMenu);
                  return (
                    <div
                      key={mod.id}
                      className={`p-3.5 space-y-2 transition-colors ${
                        isSelected ? "bg-cyan-50/70 dark:bg-[#0c2d4d]" : "hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10.5px] font-mono font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <span className="font-black text-xs text-[#0a2540] dark:text-white">
                              {mod.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                mod.enabled
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                                  : "bg-slate-100 dark:bg-[#06182c] text-slate-500 border-slate-200 dark:border-[#184468]"
                              }`}
                            >
                              {mod.enabled ? "مفعّل" : "موقف"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                isDraft
                                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                                  : "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                              }`}
                            >
                              {isDraft ? "مسودة" : "منشور"}
                            </span>
                            {isHidden && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#184468]">
                                مخفي بالقائمة
                              </span>
                            )}
                          </div>
                          {mod.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {mod.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openOwnerRecordsModal(mod)}
                          className="px-2 py-0.5 rounded-md bg-[#f7fbfe] dark:bg-[#06182c] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-mono font-bold text-[#0891b2] dark:text-cyan-300 shrink-0 cursor-pointer"
                          title="عرض السجلات والبيانات المحفوظة"
                        >
                          {mod.recordsCount ?? 0} سجل
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-[#0a2540] dark:text-slate-200 tabular-nums">
                          {(mod.requestTypes || []).length} نماذج
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="tabular-nums">{mod.fields.length} حقل مباشر</span>
                        {(mod.tasks || []).length > 0 && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="tabular-nums">{(mod.tasks || []).length} مهام</span>
                          </>
                        )}
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span>
                          الظهور:{" "}
                          {(mod.permissions?.visibleToRoles || [])
                            .map((r) => DYNAMIC_ROLE_LABELS[r])
                            .join("، ")}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0 || reorderingModules}
                            onClick={() => handleMoveModuleOrder(idx, -1)}
                            className="p-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] disabled:opacity-40 cursor-pointer"
                            title="تقديم للأعلى"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === dynamicModules.length - 1 || reorderingModules}
                            onClick={() => handleMoveModuleOrder(idx, 1)}
                            className="p-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] disabled:opacity-40 cursor-pointer"
                            title="تأخير للأسفل"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openBuilderPreviewModal(mod)}
                            className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            title="معاينة القسم"
                          >
                            <Eye className="w-3 h-3 text-[#0891b2]" />
                            <span>معاينة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openOwnerRecordsModal(mod)}
                            className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-[#0a2540] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            title="البيانات والسجلات"
                          >
                            <Database className="w-3 h-3 text-[#0891b2]" />
                            <span>البيانات</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {isDraft && (
                            <button
                              type="button"
                              onClick={() => handlePublishDraftModule(mod, true)}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Rocket className="w-3 h-3" />
                              <span>نشر</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleModuleHidden(mod)}
                            className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            title={isHidden ? "إظهار بالقائمة" : "إخفاء من القائمة"}
                          >
                            {isHidden ? (
                              <Eye className="w-3 h-3 text-[#0891b2]" />
                            ) : (
                              <EyeOff className="w-3 h-3 text-slate-500" />
                            )}
                            <span>{isHidden ? "إظهار" : "إخفاء"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleModuleEnabled(mod)}
                            className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Power className="w-3 h-3 text-[#0891b2]" />
                            <span>{mod.enabled ? "إيقاف" : "تفعيل"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => loadModuleIntoBuilder(mod)}
                            className="px-2 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteModule(mod)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                            title="حذف القسم"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Visual Schema, Requests & Permissions Builder Form */}
          <form
            onSubmit={handleSaveDynamicModule}
            className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                  <span>
                    {editingModuleId
                      ? "تعديل القسم والمهام والنماذج والحقول"
                      : "إنشاء قسم ومهام ونماذج جديدة دون برمجة"}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تُحفظ الإضافات والمرفقات في قاعدة البيانات وتظهر للمصرح لهم تلقائياً عبر نفس الرابط.
                </p>
              </div>
              {editingModuleId && (
                <button
                  type="button"
                  onClick={resetBuilderForm}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            {/* Quick-start Section Presets */}
            {!editingModuleId && (
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0a2540] dark:text-cyan-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>قوالب جاهزة للبدء السريع:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applySectionQuickPreset("violations_reports")}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[11px] font-bold text-[#0a2540] dark:text-white cursor-pointer"
                  >
                    مخالفات وبلاغات وتقارير
                  </button>
                  <button
                    type="button"
                    onClick={() => applySectionQuickPreset("operations_requests")}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[11px] font-bold text-[#0a2540] dark:text-white cursor-pointer"
                  >
                    قسم طلبات متكامل (تصوير + خدمة + مهمة)
                  </button>
                  <button
                    type="button"
                    onClick={() => applySectionQuickPreset("field_photography")}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[11px] font-bold text-[#0a2540] dark:text-white cursor-pointer"
                  >
                    طلبات تصوير وتوثيق
                  </button>
                  <button
                    type="button"
                    onClick={() => applySectionQuickPreset("custom_log")}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[11px] font-bold text-[#0a2540] dark:text-white cursor-pointer"
                  >
                    سجل مباشر بالمرفقات
                  </button>
                </div>
              </div>
            )}

            {/* Section Basic Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم القسم / الخانة الجديدة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={modTitle}
                  onChange={(e) => setModTitle(e.target.value)}
                  placeholder="مثال: الطلبات والخدمات، المخالفات والبلاغات..."
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الأيقونة
                </label>
                <select
                  value={modIcon}
                  onChange={(e) => setModIcon(e.target.value as DynamicModuleIcon)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                >
                  {DYNAMIC_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  موضع الظهور في القائمة
                </label>
                <select
                  value={modPlacement}
                  onChange={(e) => setModPlacement(e.target.value as DynamicSidebarPlacement)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                >
                  {Object.entries(DYNAMIC_PLACEMENT_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-slate-700 dark:text-slate-200">تفعيل القسم</span>
                  <input
                    type="checkbox"
                    checked={modEnabled}
                    onChange={(e) => setModEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                </label>
              </div>
              <div className="flex items-end">
                <label className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-slate-700 dark:text-slate-200">إخفاء من القائمة</span>
                  <input
                    type="checkbox"
                    checked={modHiddenFromMenu}
                    onChange={(e) => setModHiddenFromMenu(e.target.checked)}
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                وصف مختصر للقسم (اختياري)
              </label>
              <input
                type="text"
                value={modDescription}
                onChange={(e) => setModDescription(e.target.value)}
                placeholder="توضيح الغرض من القسم للمستخدمين المصرح لهم..."
                className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            </div>

            {/* Section Instructions & Operational Tasks Editor */}
            <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>التعليمات والمهام داخل القسم ({modTasks.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setModTasks((prev) => [...prev, createEmptySectionTask(prev.length)])}
                  className="h-7 px-2.5 rounded-lg bg-[#0a2540] hover:bg-[#0d3154] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-cyan-300" />
                  <span>إضافة مهمة تشغيلية</span>
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  تعليمات وإرشادات القسم للمستخدمين (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={modInstructions}
                  onChange={(e) => setModInstructions(e.target.value)}
                  placeholder="اكتب التعليمات والإرشادات التي تظهر أعلى القسم للموظفين والمدراء..."
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              {modTasks.length > 0 && (
                <div className="space-y-2">
                  {modTasks.map((task, tIdx) => (
                    <div
                      key={task.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300">
                          مهمة #{tIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setModTasks((prev) => prev.filter((_, i) => i !== tIdx))
                          }
                          className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="حذف المهمة"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) =>
                            setModTasks((prev) =>
                              prev.map((item, i) =>
                                i === tIdx ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          placeholder="عنوان المهمة..."
                          className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        />
                        <select
                          value={task.priority}
                          onChange={(e) =>
                            setModTasks((prev) =>
                              prev.map((item, i) =>
                                i === tIdx
                                  ? {
                                      ...item,
                                      priority: e.target.value as "normal" | "high" | "urgent",
                                    }
                                  : item
                              )
                            )
                          }
                          className="h-8 px-2 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="normal">أولوية عادية</option>
                          <option value="high">أولوية مهمة</option>
                          <option value="urgent">عاجلة جداً</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={task.description || ""}
                          onChange={(e) =>
                            setModTasks((prev) =>
                              prev.map((item, i) =>
                                i === tIdx ? { ...item, description: e.target.value } : item
                              )
                            )
                          }
                          placeholder="تفاصيل المهمة (اختياري)"
                          className="h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        />
                        <select
                          value={task.assignedToRole || "all"}
                          onChange={(e) =>
                            setModTasks((prev) =>
                              prev.map((item, i) =>
                                i === tIdx
                                  ? {
                                      ...item,
                                      assignedToRole: e.target.value as "all" | "employee" | "manager",
                                    }
                                  : item
                              )
                            )
                          }
                          className="h-8 px-2 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="all">موجهة للجميع</option>
                          <option value="employee">للموظفين</option>
                          <option value="manager">للمدراء فقط</option>
                        </select>
                        <input
                          type="text"
                          value={task.dueDateLabel || ""}
                          onChange={(e) =>
                            setModTasks((prev) =>
                              prev.map((item, i) =>
                                i === tIdx ? { ...item, dueDateLabel: e.target.value } : item
                              )
                            )
                          }
                          placeholder="الموعد / التكرار (مثال: يومياً)"
                          className="h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section Attachments & Workflow Controls */}
            <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>إعدادات المرفقات وسير عمل الطلبات</span>
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modAllowAttachments}
                      onChange={(e) => setModAllowAttachments(e.target.checked)}
                      className="w-4 h-4 accent-[#0891b2]"
                    />
                    <span>السماح بإرفاق صور وفيديو وملفات</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modEnableWorkflow}
                      onChange={(e) => setModEnableWorkflow(e.target.checked)}
                      className="w-4 h-4 accent-[#0891b2]"
                    />
                    <span>تفعيل حالات التنفيذ (جديد / قيد التنفيذ / مكتمل)</span>
                  </label>
                </div>
              </div>

              {modAllowAttachments && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#cadce9]/70 dark:border-[#184468]">
                  <div className="flex flex-wrap items-center gap-3">
                    {(["image", "video", "file"] as DynamicAttachmentKind[]).map((kind) => (
                      <label
                        key={kind}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={modAllowedKinds.includes(kind)}
                          onChange={() => toggleModAttachmentKind(kind)}
                          className="w-3.5 h-3.5 accent-[#0891b2]"
                        />
                        <span>{DYNAMIC_ATTACHMENT_KIND_LABELS[kind]}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">حد المرفقات للسجل:</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={modMaxAttachments}
                      onChange={(e) =>
                        setModMaxAttachments(Math.max(1, Math.min(30, Number(e.target.value) || 10)))
                      }
                      className="w-16 h-7 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-center font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Granular Permissions Matrix */}
            <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#0a2540] dark:text-white">
                  تحديد الصلاحيات والأدوار المسموح لها
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("owner_only")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المالك فقط
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("primary_mgr")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المدير الأساسي والمالك
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("managers")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المدراء والمالك
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("all")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    الجميع
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#cadce9] dark:border-[#184468] text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 px-2 font-bold">الدور</th>
                      <th className="py-1.5 px-2 font-bold text-center">عرض</th>
                      <th className="py-1.5 px-2 font-bold text-center">إضافة</th>
                      <th className="py-1.5 px-2 font-bold text-center">تعديل</th>
                      <th className="py-1.5 px-2 font-bold text-center">اعتماد / حالة</th>
                      <th className="py-1.5 px-2 font-bold text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-[#143554]">
                    {(["owner", "manager", "employee"] as DynamicRole[]).map((role) => (
                      <tr key={role}>
                        <td className="py-2 px-2 font-bold text-slate-800 dark:text-slate-100">
                          {DYNAMIC_ROLE_LABELS[role]}
                        </td>
                        {(
                          [
                            "visibleToRoles",
                            "allowCreateRoles",
                            "allowEditRoles",
                            "allowStatusChangeRoles",
                            "allowDeleteRoles",
                          ] as const
                        ).map((permKey) => (
                          <td key={permKey} className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={(modPermissions[permKey] || []).includes(role)}
                              onChange={() => togglePermissionRole(permKey, role)}
                              className="w-4 h-4 accent-[#0891b2] cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(modPermissions.primaryManagerOnly)}
                    onChange={(e) =>
                      setModPermissions((prev) => ({
                        ...prev,
                        primaryManagerOnly: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    قصر صلاحية المدراء على المدير الأساسي فقط
                  </span>
                </label>

                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    نطاق الموظف:
                  </span>
                  <select
                    value={modPermissions.employeeScope || "all_records"}
                    onChange={(e) =>
                      setModPermissions((prev) => ({
                        ...prev,
                        employeeScope:
                          e.target.value === "own_records" ? "own_records" : "all_records",
                      }))
                    }
                    className="w-full bg-transparent text-[11px] font-bold text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="all_records">جميع سجلات وطلبات القسم</option>
                    <option value="own_records">سجلات وطلبات الموظف الشخصية فقط</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Nested Request Templates / Forms Manager */}
            <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#0891b2]" />
                    <span>نماذج المخالفات والبلاغات والطلبات والتقارير ({modRequestTypes.length})</span>
                  </span>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    أنشئ أي نموذج (مخالفة، بلاغ، طلب تصوير، طلب خدمة، مهمة، تقرير، أو نموذج مخصص) بحقوله وصلاحياته المستقلة.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("violation")}
                    className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>+ مخالفة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("incident_report")}
                    className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldAlert className="w-3 h-3" />
                    <span>+ بلاغ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("photo_request")}
                    className="h-7 px-2.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3 h-3" />
                    <span>+ طلب تصوير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("service_request")}
                    className="h-7 px-2.5 rounded-lg bg-[#0a2540] hover:bg-[#0d3154] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Wrench className="w-3 h-3 text-cyan-300" />
                    <span>+ طلب خدمة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("report")}
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[#0a2540] dark:text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3 h-3 text-[#0891b2]" />
                    <span>+ تقرير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("task")}
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[#0a2540] dark:text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Briefcase className="w-3 h-3 text-[#0891b2]" />
                    <span>+ مهمة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addRequestTemplate("custom")}
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[#0a2540] dark:text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#0891b2]" />
                    <span>+ نموذج مخصص</span>
                  </button>
                </div>
              </div>

              {modRequestTypes.length === 0 ? (
                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-500 dark:text-slate-400 text-center">
                  لا توجد قوالب طلبات منفصلة — يمكنك استخدام الحقول المباشرة بالأسفل أو إضافة طلب تصوير / خدمة / مهمة من الأزرار أعلاه.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {modRequestTypes.map((req, rIdx) => {
                    const isExpanded = Boolean(expandedRequestIds[req.id]);
                    const hasCustomPerms = Boolean(req.permissions);
                    return (
                      <div
                        key={req.id}
                        className="rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] overflow-hidden"
                      >
                        <div className="p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#06182c]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRequestIds((prev) => ({
                                ...prev,
                                [req.id]: !isExpanded,
                              }))
                            }
                            className="flex items-center gap-2 text-right font-black text-[#0a2540] dark:text-white cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[#0891b2]" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#0891b2]" />
                            )}
                            <span>{req.title.trim() || `طلب / نموذج #${rIdx + 1}`}</span>
                            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              · {DYNAMIC_REQUEST_CATEGORY_LABELS[req.category]} · {req.fields.length} حقل
                            </span>
                          </button>

                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1 text-[10.5px] font-bold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={req.enabled}
                                onChange={(e) =>
                                  updateRequestTemplate(req.id, (cur) => ({
                                    ...cur,
                                    enabled: e.target.checked,
                                  }))
                                }
                                className="w-3.5 h-3.5 accent-[#0891b2]"
                              />
                              <span>مفعّل</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setModRequestTypes((prev) => prev.filter((item) => item.id !== req.id))
                              }
                              className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                              title="حذف الطلب"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="p-3 space-y-3 border-t border-[#cadce9] dark:border-[#184468]">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div className="sm:col-span-2">
                                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  اسم الطلب / النموذج <span className="text-rose-500">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={req.title}
                                  onChange={(e) =>
                                    updateRequestTemplate(req.id, (cur) => ({
                                      ...cur,
                                      title: e.target.value,
                                    }))
                                  }
                                  placeholder="مثال: طلب تصوير ميداني، طلب دعم فني..."
                                  className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                  تصنيف الطلب
                                </label>
                                <select
                                  value={req.category}
                                  onChange={(e) =>
                                    updateRequestTemplate(req.id, (cur) => ({
                                      ...cur,
                                      category: e.target.value as DynamicRequestCategory,
                                    }))
                                  }
                                  className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                                >
                                  {Object.entries(DYNAMIC_REQUEST_CATEGORY_LABELS).map(([k, lbl]) => (
                                    <option key={k} value={k}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div className="sm:col-span-2">
                                <input
                                  type="text"
                                  value={req.description || ""}
                                  onChange={(e) =>
                                    updateRequestTemplate(req.id, (cur) => ({
                                      ...cur,
                                      description: e.target.value,
                                    }))
                                  }
                                  placeholder="وصف توضيحي للطلب (اختياري)"
                                  className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <select
                                  value={req.icon || "FileText"}
                                  onChange={(e) =>
                                    updateRequestTemplate(req.id, (cur) => ({
                                      ...cur,
                                      icon: e.target.value as DynamicModuleIcon,
                                    }))
                                  }
                                  className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                                >
                                  {DYNAMIC_ICON_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {/* Request Attachments & Workflow */}
                            <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-3">
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={req.allowAttachments}
                                    onChange={(e) =>
                                      updateRequestTemplate(req.id, (cur) => ({
                                        ...cur,
                                        allowAttachments: e.target.checked,
                                      }))
                                    }
                                    className="w-3.5 h-3.5 accent-[#0891b2]"
                                  />
                                  <span>تفعيل المرفقات للطلب</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={req.enableStatusWorkflow !== false}
                                    onChange={(e) =>
                                      updateRequestTemplate(req.id, (cur) => ({
                                        ...cur,
                                        enableStatusWorkflow: e.target.checked,
                                      }))
                                    }
                                    className="w-3.5 h-3.5 accent-[#0891b2]"
                                  />
                                  <span>سير عمل الحالة (جديد / قيد التنفيذ / مكتمل)</span>
                                </label>
                              </div>

                              {req.allowAttachments && (
                                <div className="flex flex-wrap items-center gap-2.5">
                                  {(["image", "video", "file"] as DynamicAttachmentKind[]).map(
                                    (kind) => (
                                      <label
                                        key={kind}
                                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={(req.allowedAttachmentKinds || []).includes(kind)}
                                          onChange={() =>
                                            updateRequestTemplate(req.id, (cur) => {
                                              const prevKinds = cur.allowedAttachmentKinds || [
                                                "image",
                                                "video",
                                                "file",
                                              ];
                                              const exists = prevKinds.includes(kind);
                                              const nextKinds = exists
                                                ? prevKinds.filter((k) => k !== kind)
                                                : [...prevKinds, kind];
                                              return {
                                                ...cur,
                                                allowedAttachmentKinds:
                                                  nextKinds.length > 0 ? nextKinds : [kind],
                                              };
                                            })
                                          }
                                          className="w-3 h-3 accent-[#0891b2]"
                                        />
                                        <span>
                                          {kind === "image"
                                            ? "صور"
                                            : kind === "video"
                                            ? "فيديو"
                                            : "ملفات"}
                                        </span>
                                      </label>
                                    )
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Optional per-request permissions override */}
                            <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={hasCustomPerms}
                                    onChange={(e) =>
                                      updateRequestTemplate(req.id, (cur) => ({
                                        ...cur,
                                        permissions: e.target.checked
                                          ? {
                                              visibleToRoles: [...modPermissions.visibleToRoles],
                                              allowCreateRoles: [...modPermissions.allowCreateRoles],
                                              allowEditRoles: [...modPermissions.allowEditRoles],
                                              allowDeleteRoles: [...modPermissions.allowDeleteRoles],
                                              allowStatusChangeRoles: [
                                                ...(modPermissions.allowStatusChangeRoles || [
                                                  "owner",
                                                  "manager",
                                                ]),
                                              ],
                                              primaryManagerOnly: modPermissions.primaryManagerOnly,
                                              employeeScope: modPermissions.employeeScope,
                                            }
                                          : undefined,
                                      }))
                                    }
                                    className="w-3.5 h-3.5 accent-[#0891b2]"
                                  />
                                  <span>تخصيص صلاحيات مستقلة لهذا الطلب (غير صلاحيات القسم العامة)</span>
                                </label>
                              </div>

                              {hasCustomPerms && req.permissions && (
                                <div className="overflow-x-auto pt-1">
                                  <table className="w-full text-right text-[10.5px] border-collapse">
                                    <thead>
                                      <tr className="border-b border-[#cadce9] dark:border-[#184468] text-slate-500">
                                        <th className="py-1 px-1.5 font-bold">الدور</th>
                                        <th className="py-1 px-1.5 font-bold text-center">ظهور</th>
                                        <th className="py-1 px-1.5 font-bold text-center">رفع طلب</th>
                                        <th className="py-1 px-1.5 font-bold text-center">تعديل</th>
                                        <th className="py-1 px-1.5 font-bold text-center">تغيير حالة</th>
                                        <th className="py-1 px-1.5 font-bold text-center">حذف</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(["owner", "manager", "employee"] as DynamicRole[]).map(
                                        (role) => (
                                          <tr key={role}>
                                            <td className="py-1 px-1.5 font-bold">
                                              {DYNAMIC_ROLE_LABELS[role]}
                                            </td>
                                            {(
                                              [
                                                "visibleToRoles",
                                                "allowCreateRoles",
                                                "allowEditRoles",
                                                "allowStatusChangeRoles",
                                                "allowDeleteRoles",
                                              ] as const
                                            ).map((pKey) => (
                                              <td key={pKey} className="py-1 px-1.5 text-center">
                                                <input
                                                  type="checkbox"
                                                  checked={(req.permissions?.[pKey] || []).includes(
                                                    role
                                                  )}
                                                  onChange={() =>
                                                    toggleRequestPermissionRole(req.id, pKey, role)
                                                  }
                                                  className="w-3.5 h-3.5 accent-[#0891b2] cursor-pointer"
                                                />
                                              </td>
                                            ))}
                                          </tr>
                                        )
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* Request Fields Editor */}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-black text-[#0a2540] dark:text-white">
                                  حقول النموذج ({req.fields.length})
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={selectedReqPresetMap[req.id] || ""}
                                    onChange={(e) => {
                                      const presetId = e.target.value;
                                      if (!presetId) return;
                                      updateRequestTemplate(req.id, (cur) => ({
                                        ...cur,
                                        fields: [
                                          ...cur.fields,
                                          createFieldFromPreset(presetId, cur.fields.length),
                                        ],
                                      }));
                                      setSelectedReqPresetMap((prev) => ({
                                        ...prev,
                                        [req.id]: "",
                                      }));
                                    }}
                                    className="h-7 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-[#0a2540] dark:text-white"
                                  >
                                    <option value="">+ إضافة خانة من قائمة جاهزة...</option>
                                    {DYNAMIC_FIELD_PRESET_LIBRARY.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.label} ({DYNAMIC_FIELD_TYPE_LABELS[p.type]})
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRequestTemplate(req.id, (cur) => ({
                                        ...cur,
                                        fields: [...cur.fields, createEmptyField(cur.fields.length)],
                                      }))
                                    }
                                    className="h-7 px-2.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>إضافة حقل يدوياً</span>
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-2">
                                {req.fields.map((rf, rfIdx) => (
                                  <div
                                    key={rf.id}
                                    className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300">
                                        حقل #{rfIdx + 1}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={req.fields.length <= 1}
                                        onClick={() =>
                                          updateRequestTemplate(req.id, (cur) => ({
                                            ...cur,
                                            fields: cur.fields.filter((_, i) => i !== rfIdx),
                                          }))
                                        }
                                        className="p-1 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <input
                                        type="text"
                                        required
                                        value={rf.label}
                                        onChange={(e) =>
                                          updateRequestTemplate(req.id, (cur) => ({
                                            ...cur,
                                            fields: cur.fields.map((item, i) =>
                                              i === rfIdx ? { ...item, label: e.target.value } : item
                                            ),
                                          }))
                                        }
                                        placeholder="اسم الحقل..."
                                        className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                                      />
                                      <select
                                        value={rf.type}
                                        onChange={(e) =>
                                          updateRequestTemplate(req.id, (cur) => ({
                                            ...cur,
                                            fields: cur.fields.map((item, i) =>
                                              i === rfIdx
                                                ? { ...item, type: e.target.value as DynamicFieldType }
                                                : item
                                            ),
                                          }))
                                        }
                                        className="h-8 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                                      >
                                        {Object.entries(DYNAMIC_FIELD_TYPE_LABELS).map(([k, lbl]) => (
                                          <option key={k} value={k}>
                                            {lbl}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    {rf.type === "select" && (
                                      <input
                                        type="text"
                                        value={(rf.options || []).join("، ")}
                                        onChange={(e) =>
                                          updateRequestTemplate(req.id, (cur) => ({
                                            ...cur,
                                            fields: cur.fields.map((item, i) =>
                                              i === rfIdx
                                                ? {
                                                    ...item,
                                                    options: e.target.value
                                                      .split(/[,،\n]/)
                                                      .map((s) => s.trim())
                                                      .filter(Boolean),
                                                  }
                                                : item
                                            ),
                                          }))
                                        }
                                        placeholder="خيارات القائمة مفصولة بفاصلة..."
                                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px]"
                                      />
                                    )}

                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <input
                                        type="text"
                                        value={rf.placeholder || ""}
                                        onChange={(e) =>
                                          updateRequestTemplate(req.id, (cur) => ({
                                            ...cur,
                                            fields: cur.fields.map((item, i) =>
                                              i === rfIdx
                                                ? { ...item, placeholder: e.target.value }
                                                : item
                                            ),
                                          }))
                                        }
                                        placeholder="نص تلميحي (اختياري)"
                                        className="flex-1 min-w-[140px] h-7 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px]"
                                      />
                                      <div className="flex items-center gap-3">
                                        <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={rf.required}
                                            onChange={(e) =>
                                              updateRequestTemplate(req.id, (cur) => ({
                                                ...cur,
                                                fields: cur.fields.map((item, i) =>
                                                  i === rfIdx
                                                    ? { ...item, required: e.target.checked }
                                                    : item
                                                ),
                                              }))
                                            }
                                            className="w-3.5 h-3.5 accent-[#0891b2]"
                                          />
                                          <span>إلزامي</span>
                                        </label>
                                        <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={rf.showInTable !== false}
                                            onChange={(e) =>
                                              updateRequestTemplate(req.id, (cur) => ({
                                                ...cur,
                                                fields: cur.fields.map((item, i) =>
                                                  i === rfIdx
                                                    ? { ...item, showInTable: e.target.checked }
                                                    : item
                                                ),
                                              }))
                                            }
                                            className="w-3.5 h-3.5 accent-[#0891b2]"
                                          />
                                          <span>بالجدول</span>
                                        </label>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section Direct Fields Builder */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-black text-[#0a2540] dark:text-white">
                    حقول القسم المباشرة ({modFields.length})
                  </span>
                  {modRequestTypes.length > 0 && (
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400 mr-2">
                      (اختيارية عند وجود نماذج منفصلة أعلاه)
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={selectedDirectPreset}
                    onChange={(e) => {
                      const presetId = e.target.value;
                      if (!presetId) return;
                      setModFields((prev) => [
                        ...prev,
                        createFieldFromPreset(presetId, prev.length),
                      ]);
                      setSelectedDirectPreset("");
                    }}
                    className="h-8 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-white"
                  >
                    <option value="">+ إضافة خانة من قائمة جاهزة...</option>
                    {DYNAMIC_FIELD_PRESET_LIBRARY.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({DYNAMIC_FIELD_TYPE_LABELS[p.type]})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setModFields((prev) => [...prev, createEmptyField(prev.length)])
                    }
                    className="h-8 px-3 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-300" />
                    <span>إضافة حقل يدوياً</span>
                  </button>
                </div>
              </div>

              {modFields.length > 0 && (
                <div className="space-y-2.5">
                  {modFields.map((field, idx) => (
                    <div
                      key={field.id}
                      className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-[#0891b2] dark:text-cyan-300">
                          حقل مباشر #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setModFields((prev) => {
                                const copy = [...prev];
                                const [item] = copy.splice(idx, 1);
                                copy.splice(idx - 1, 0, item);
                                return copy;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#103050] disabled:opacity-40 cursor-pointer"
                            title="تحريك للأعلى"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === modFields.length - 1}
                            onClick={() =>
                              setModFields((prev) => {
                                const copy = [...prev];
                                const [item] = copy.splice(idx, 1);
                                copy.splice(idx + 1, 0, item);
                                return copy;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#103050] disabled:opacity-40 cursor-pointer"
                            title="تحريك للأسفل"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={modRequestTypes.length === 0 && modFields.length <= 1}
                            onClick={() =>
                              setModFields((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 disabled:opacity-40 cursor-pointer"
                            title="حذف الحقل"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required={modRequestTypes.length === 0}
                          value={field.label}
                          onChange={(e) =>
                            setModFields((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          placeholder="اسم الحقل الظاهر (مثال: رقم اللوحة، صورة، فيديو...)"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                        <select
                          value={field.type}
                          onChange={(e) =>
                            setModFields((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, type: e.target.value as DynamicFieldType }
                                  : item
                              )
                            )
                          }
                          className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        >
                          {Object.entries(DYNAMIC_FIELD_TYPE_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>

                      {field.type === "select" && (
                        <div>
                          <input
                            type="text"
                            value={(field.options || []).join("، ")}
                            onChange={(e) =>
                              setModFields((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        options: e.target.value
                                          .split(/[,،\n]/)
                                          .map((s) => s.trim())
                                          .filter(Boolean),
                                      }
                                    : item
                                )
                              )
                            }
                            placeholder="خيارات القائمة مفصولة بفاصلة (مثال: سليم، يحتاج صيانة، مرفوض)"
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={field.placeholder || ""}
                          onChange={(e) =>
                            setModFields((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, placeholder: e.target.value } : item
                              )
                            )
                          }
                          placeholder="نص تلميحي داخل الحقل (اختياري)"
                          className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                        />
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(e) =>
                                setModFields((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, required: e.target.checked } : item
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 accent-[#0891b2]"
                            />
                            <span>حقل إلزامي</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={field.showInTable !== false}
                              onChange={(e) =>
                                setModFields((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, showInTable: e.target.checked } : item
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 accent-[#0891b2]"
                            />
                            <span>عرض بالجدول</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
              <button
                type="button"
                onClick={() => openBuilderPreviewModal()}
                className="h-10 px-4 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] text-[#0a2540] dark:text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#0891b2]" />
                <span>معاينة القسم قبل النشر</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingModule}
                  onClick={() => submitDynamicModulePayload(false)}
                  className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4 text-[#0891b2]" />
                  <span>حفظ كمسودة</span>
                </button>
                <button
                  type="submit"
                  disabled={savingModule}
                  className="h-10 px-5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Rocket className="w-4 h-4" />
                  <span>
                    {savingModule
                      ? "جاري الحفظ والمزامنة..."
                      : editingModuleId
                      ? "اعتماد ونشر التعديلات للمصرح لهم"
                      : "اعتماد ونشر القسم للمصرح لهم"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1A-STUDIO: RASEEN ULTIMATE DESIGN STUDIO (FREE LOCAL AI)      */}
      {/* ================================================================= */}
      {activeSubTab === "ultimate_studio" && (
        <RaseenUltimateDesignStudio
          initialOrgId={studioSelectedOrgId}
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
            void refreshUltimateRuntime(user);
            void refreshBranding(user);
            void refreshUnifiedOrganizations();
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1C: OWNER-EXCLUSIVE APPS MANAGEMENT (MANAGER/EMPLOYEE/SHARED) */}
      {/* ================================================================= */}
      {activeSubTab === "apps_management" && (
        <OwnerAppDesignStudio
          dynamicModules={dynamicModules}
          onDynamicModulesChanged={() => {
            void loadAllOwnerData(true);
          }}
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1B-MT: MULTI-TENANT ORGANIZATIONS & COMPANIES HUB             */}
      {/* ================================================================= */}
      {activeSubTab === "organizations" && (
        <OwnerOrganizationsHub
          onNotify={showToast}
          onOpenInDesignStudio={(orgId) => {
            setStudioSelectedOrgId(orgId);
            setActiveSubTab("ultimate_studio");
          }}
          onChanged={() => {
            void loadAllOwnerData(true);
            void refreshUnifiedOrganizations();
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1D: OWNER-EXCLUSIVE EMPLOYEE CHAT MANAGEMENT                  */}
      {/* ================================================================= */}
      {activeSubTab === "employee_chat_mgmt" && (
        <OwnerEmployeeChatPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1E: OWNER-CONTROLLED MAINTENANCE & PROJECTS MANAGEMENT        */}
      {/* ================================================================= */}
      {activeSubTab === "maintenance_mgmt" && (
        <OwnerMaintenancePanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1F: OWNER-CONTROLLED RASEEN AI DRILLS ANALYZER MANAGEMENT     */}
      {/* ================================================================= */}
      {activeSubTab === "drills_ai_mgmt" && (
        <OwnerDrillsAiPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1G: OWNER-CONTROLLED AUTOMATIC TARDINESS & ABSENCE POLICY     */}
      {/* ================================================================= */}
      {activeSubTab === "attendance_policy" && (
        <OwnerAttendancePolicyPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1H: APPROVED 5 SMART ADD-ONS + 4 OPERATIONAL UNITS CENTER     */}
      {/* ================================================================= */}
      {activeSubTab === "addons_center" && (
        <OwnerAddonsCenterPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1I: RASEEN AI DEVELOPMENT CENTER (11 ENGINEERING MODULES)     */}
      {/* ================================================================= */}
      {activeSubTab === "dev_center" && (
        <OwnerDevCenterPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1J: RASEEN MASTER DATA CENTER (OWNER-EXCLUSIVE 12 SECTIONS)   */}
      {/* ================================================================= */}
      {activeSubTab === "master_data_center" && (
        <OwnerMasterDataCenterPanel
          onNotify={showToast}
          onChanged={() => {
            void loadAllOwnerData(true);
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 2: SOFTWARE MODIFICATIONS & NEW ADDITIONS REGISTRY            */}
      {/* ================================================================= */}
      {activeSubTab === "changelogs" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#0891b2]" />
                <span>سجل التعديلات البرمجية والإضافات الجديدة</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                توثيق دائم لكل تعديل برمجي أو ميزة جديدة مع التاريخ والوقت واسم المنفذ والوحدات المتأثرة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={changelogSearch}
                  onChange={(e) => setChangelogSearch(e.target.value)}
                  placeholder="بحث بالعنوان، المنفذ، الملف..."
                  className="h-9 pr-8 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <select
                value={changelogCategoryFilter}
                onChange={(e) => setChangelogCategoryFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">كل التصنيفات</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openAddChangelog}
                className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة سجل جديد</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredChangelogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
                <p>لا توجد تعديلات برمجية مطابقة لخيارات البحث الحالية.</p>
                <button
                  type="button"
                  onClick={openAddChangelog}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] text-white font-bold cursor-pointer"
                >
                  تسجيل تعديل برمجي جديد
                </button>
              </div>
            ) : (
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 font-bold">الرمز</th>
                    <th className="py-2.5 px-3 font-bold">العنوان والتفاصيل</th>
                    <th className="py-2.5 px-3 font-bold">التصنيف</th>
                    <th className="py-2.5 px-3 font-bold">الملفات / الوحدات</th>
                    <th className="py-2.5 px-3 font-bold">الإصدار</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredChangelogs.map((chg) => (
                    <tr
                      key={chg.id}
                      className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                        {chg.code}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <div className="font-bold text-slate-900 dark:text-white">{chg.title}</div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {chg.description}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                          {CATEGORY_LABELS[chg.category] || chg.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {chg.affectedModules.length === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            chg.affectedModules.map((mod, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 font-mono text-[10px]"
                              >
                                {mod}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {chg.versionTag || "—"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                        {chg.executedByName}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {chg.date} {chg.time}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditChangelog(chg)}
                            title="تعديل"
                            className="p-1.5 rounded-lg hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChangelog(chg.id)}
                            title="حذف"
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: APP VERSION MANAGEMENT & SAME-URL LIVE PUBLISH / ROLLBACK  */}
      {/* ================================================================= */}
      {activeSubTab === "versions" && (
        <div className="space-y-4">
          {overview?.activeVersion && (
            <div className="bg-[#0a2540] text-white border border-cyan-500/40 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300 font-bold">
                  <Tag className="w-4 h-4" />
                  <span>الإصدار النشط حالياً على الرابط الثابت</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-mono">
                    {overview.activeVersion.version}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-[10.5px]">
                    دورة البث #{overview.ownerPublishEpoch || 1}
                  </span>
                </div>
                <h3 className="text-base font-black">{overview.activeVersion.title}</h3>
                <p className="text-xs text-cyan-100/90 leading-relaxed">
                  {overview.activeVersion.releaseNotes}
                </p>
                <div className="text-[11px] text-cyan-200/80 font-mono tabular-nums pt-1">
                  المنفذ: {overview.activeVersion.releasedByName} • تاريخ الإصدار:{" "}
                  {overview.activeVersion.releaseDate} ({overview.activeVersion.releaseTime})
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {overview.previousRollbackCandidate && (
                  <button
                    type="button"
                    onClick={() => {
                      setRollbackIncludeDb(false);
                      setConfirmRollbackTarget({
                        id: overview.previousRollbackCandidate!.id,
                        version: overview.previousRollbackCandidate!.version,
                        title: overview.previousRollbackCandidate!.title,
                        isPreviousShortcut: true,
                      });
                    }}
                    className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>استعادة فورية إلى {overview.previousRollbackCandidate.version}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePublishVersionLive(overview.activeVersion!.id)}
                  disabled={publishingVersionId === overview.activeVersion.id}
                  className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Rocket className="w-4 h-4" />
                  <span>
                    {publishingVersionId === overview.activeVersion.id
                      ? "جاري البث..."
                      : "بث وتحديث على نفس الرابط"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openNewVersionModal}
                  className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>إصدار جديد</span>
                </button>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white">
                  سجل الإصدارات والنشر المباشر والاستعادة الفورية ({versions.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  يحمل كل إصدار لقطة إعدادات وأقسام قابلة للنشر أو التراجع الفوري دون تغيير رابط التطبيق.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewVersionModal}
                className="h-8 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إصدار جديد</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 font-bold">رقم الإصدار</th>
                    <th className="py-2.5 px-3 font-bold">العنوان والملاحظات</th>
                    <th className="py-2.5 px-3 font-bold">القناة</th>
                    <th className="py-2.5 px-3 font-bold">الحالة</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold text-center">النشر والاستعادة الفورية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {versions.map((ver) => (
                    <tr key={ver.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top">
                      <td className="py-2.5 px-3 font-mono font-black text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                        <div>{ver.version}</div>
                        {ver.hasSnapshot && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-[9.5px] font-sans font-bold text-[#0891b2] dark:text-cyan-300">
                            لقطة محفوظة
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <div className="font-bold text-slate-900 dark:text-white">{ver.title}</div>
                        {ver.releaseNotes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {ver.releaseNotes}
                          </p>
                        )}
                        {(ver.rollbackCount || 0) > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-300 mt-0.5 font-semibold">
                            تمت الاستعادة إليه {ver.rollbackCount} مرة
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-700 dark:text-slate-200">
                        {CHANNEL_LABELS[ver.channel] || ver.channel}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                            ver.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                              : ver.status === "planned"
                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                              : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#184468]"
                          }`}
                        >
                          {VERSION_STATUS_LABELS[ver.status]}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                        {ver.releasedByName}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {ver.releaseDate} {ver.releaseTime}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {ver.status !== "active" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handlePublishVersionLive(ver.id)}
                                disabled={publishingVersionId === ver.id}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Rocket className="w-3 h-3" />
                                <span>نشر وتحديث مباشر</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRollbackIncludeDb(false);
                                  setConfirmRollbackTarget({
                                    id: ver.id,
                                    version: ver.version,
                                    title: ver.title,
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>استعادة فورية</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePublishVersionLive(ver.id)}
                              disabled={publishingVersionId === ver.id}
                              className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Rocket className="w-3 h-3" />
                              <span>إعادة بث اللقطة</span>
                            </button>
                          )}
                          {ver.status !== "archived" && ver.status !== "active" && (
                            <button
                              type="button"
                              onClick={() => handleChangeVersionStatus(ver.id, "archived")}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#184468] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3 h-3" />
                              <span>أرشفة</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: BACKUP & RESTORE SYSTEM + DAILY AUTO-BACKUP SCHEDULER      */}
      {/* ================================================================= */}
      {activeSubTab === "backups" && (
        <div className="space-y-4">
          {/* Automated Daily Backup Scheduler Card */}
          <form
            onSubmit={handleSaveAutoBackupSchedule}
            className="bg-[#0a2540] text-white border border-cyan-500/40 rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black flex items-center gap-2 text-white">
                  <CalendarClock className="w-4 h-4 text-cyan-300" />
                  <span>نظام النسخ الاحتياطي التلقائي اليومي</span>
                </h2>
                <p className="text-[11px] text-cyan-100/85 mt-0.5">
                  يحفظ الخادم نسخة يومية كاملة لقاعدة البيانات تلقائياً في مسار مؤمّن مع إدارة الاحتفاظ بالنسخ السابقة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunDailyBackupNow}
                  disabled={runningDailyNow}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{runningDailyNow ? "جاري التنفيذ..." : "تشغيل النسخ اليومي الآن"}</span>
                </button>
                <button
                  type="submit"
                  disabled={savingAutoBackup}
                  className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingAutoBackup ? "جاري الحفظ..." : "حفظ إعدادات الجدولة"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/10 border border-white/15 cursor-pointer">
                <span className="font-bold">تفعيل النسخ اليومي الآلي</span>
                <input
                  type="checkbox"
                  checked={autoBackupCfg.enabled}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                <span className="font-bold">الاحتفاظ بعدد:</span>
                <select
                  value={autoBackupCfg.retentionCount}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({
                      ...prev,
                      retentionCount: Number(e.target.value) || 14,
                    }))
                  }
                  className="bg-[#06182c] text-white px-2.5 py-1 rounded-lg border border-cyan-400/30 font-mono"
                >
                  <option value={7}>7 نسخ يومية</option>
                  <option value={14}>14 نسخة يومية</option>
                  <option value={30}>30 نسخة يومية</option>
                  <option value={60}>60 نسخة يومية</option>
                </select>
              </div>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                <span className="font-bold">وقت التنفيذ المفضل:</span>
                <input
                  type="time"
                  dir="ltr"
                  value={autoBackupCfg.preferredTime || "03:00"}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({ ...prev, preferredTime: e.target.value }))
                  }
                  className="bg-[#06182c] text-white px-2 py-1 rounded-lg border border-cyan-400/30 font-mono"
                />
              </div>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex flex-col justify-center text-[11px]">
                <div className="text-cyan-200 font-bold">
                  آخر نسخة يومية: {autoBackupCfg.lastBackupCode || "لم تُنفذ بعد"}
                </div>
                <div className="text-cyan-100/75 font-mono" dir="ltr">
                  {autoBackupCfg.lastRunAt ? autoBackupCfg.lastRunAt.slice(0, 16).replace("T", " ") : "—"}
                </div>
              </div>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Create Backup Card */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0891b2]" />
                <span>إنشاء نسخة احتياطية يدوية فورية</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="تسمية النسخة (مثال: قبل تحديث الورديات)"
                  className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
                <input
                  type="text"
                  value={backupNote}
                  onChange={(e) => setBackupNote(e.target.value)}
                  placeholder="ملاحظة اختيارية عن حالة النظام..."
                  className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <button
                type="button"
                onClick={() => handleCreateBackup()}
                disabled={creatingBackup}
                className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Server className="w-4 h-4" />
                <span>{creatingBackup ? "جاري حفظ اللقطة..." : "إنشاء وحفظ النسخة الاحتياطية"}</span>
              </button>
            </div>

            {/* Import & Restore Card */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#0891b2]" />
                  <span>استعادة من ملف نسخة احتياطية خارجي (JSON)</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  يتم أخذ نسخة أمان تلقائية من قاعدة البيانات الحالية قبل تنفيذ أي استعادة، مع الحفاظ على بيانات حساب المالك وسجل النسخ الاحتياطية.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleBackupFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-cyan-300" />
                  <span>اختيار ملف نسخة احتياطية (.json)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Backups Table */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white">
                سجل النسخ الاحتياطية المحفوظة ({backups.length})
              </h2>
            </div>

            {backups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>لا توجد نسخ احتياطية محفوظة بعد. يمكنك إنشاء نسخة فورية في أي وقت.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-bold">الرمز</th>
                      <th className="py-2.5 px-3 font-bold">التسمية والنوع</th>
                      <th className="py-2.5 px-3 font-bold">محتوى اللقطة</th>
                      <th className="py-2.5 px-3 font-bold">الحجم وبصمة التحقق</th>
                      <th className="py-2.5 px-3 font-bold">المنفذ</th>
                      <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                      <th className="py-2.5 px-3 font-bold text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                    {backups.map((b) => (
                      <tr key={b.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                          {b.code}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{b.label}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {b.triggerType === "daily_auto"
                              ? "نسخة احتياطية يومية تلقائية"
                              : b.triggerType === "pre_publish"
                              ? "لقطة أمان قبل التحديث والنشر"
                              : b.triggerType === "auto_pre_restore"
                              ? "لقطة أمان تلقائية قبل الاستعادة"
                              : "نسخة احتياطية يدوية"}
                            {b.note ? ` — ${b.note}` : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {b.counts.users} مستخدم • {b.counts.shifts} وردية • {b.counts.attendance} حضور •{" "}
                          {b.counts.incidents} بلاغ
                          {typeof b.counts.dynamicModules === "number" && b.counts.dynamicModules > 0
                            ? ` • ${b.counts.dynamicModules} قسم مخصص`
                            : ""}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div>{formatBytes(b.sizeBytes)}</div>
                          <div className="text-[10px] text-slate-400">
                            SHA256: {b.checksumSha256.slice(0, 12)}...
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                          {b.createdByName}
                        </td>
                        <td
                          className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                          dir="ltr"
                        >
                          {b.createdDate} {b.createdTime}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadBackup(b)}
                              title="تنزيل JSON"
                              className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>تنزيل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreBackup(b)}
                              className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>استعادة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBackup(b)}
                              title="حذف"
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: COMPREHENSIVE USER ACTIVITIES & CHANGES MONITOR            */}
      {/* ================================================================= */}
      {activeSubTab === "activities" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0891b2]" />
                  <span>السجل الشامل لأنشطة المستخدمين والتغييرات ({filteredActivities.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  مراقبة موحدة لحظية لجميع الإجراءات والتغييرات الأمنية والبرمجية والإدارية عبر قاعدة البيانات.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportActivitiesCsv}
                className="h-9 px-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>تصدير CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={actSearch}
                  onChange={(e) => setActSearch(e.target.value)}
                  placeholder="بحث باسم المستخدم أو التفاصيل أو الحدث..."
                  className="w-full h-9 pr-8 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <select
                value={actCategory}
                onChange={(e) => setActCategory(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">جميع المصادر والأقسام</option>
                <option value="owner_security">أمان حساب المالك</option>
                <option value="dynamic_modules">منشئ خانات التطبيق</option>
                <option value="code_changes">التعديلات البرمجية</option>
                <option value="versions">إدارة الإصدارات</option>
                <option value="backups">النسخ الاحتياطي</option>
                <option value="managers_permissions">إدارة المدراء والصلاحيات</option>
                <option value="profile_changes">الملف الشخصي</option>
                <option value="location_radar">الموقع الجغرافي والرادار</option>
                <option value="branding">هوية الجهة</option>
                <option value="requests_approvals">الاستئذان وتعديل البصمة</option>
                <option value="control_operations">القيادة والسيطرة</option>
                <option value="attendance">الحضور والانصراف</option>
                <option value="incidents">بلاغات الحوادث</option>
                <option value="violations">المخالفات</option>
              </select>

              <select
                value={actSeverity}
                onChange={(e) => setActSeverity(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">كل مستويات الأهمية</option>
                <option value="critical">حرج / أمني</option>
                <option value="warning">تنبيه / تعديل حساس</option>
                <option value="success">اعتماد / نجاح</option>
                <option value="info">معلوماتي</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={actFromDate}
                  onChange={(e) => setActFromDate(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-mono text-slate-900 dark:text-white"
                  title="من تاريخ"
                />
                <input
                  type="date"
                  value={actToDate}
                  onChange={(e) => setActToDate(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-mono text-slate-900 dark:text-white"
                  title="إلى تاريخ"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            {filteredActivities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد سجلات مطابقة لمعايير التصفية المحددة.
              </div>
            ) : (
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold">المصدر</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ / المستخدم</th>
                    <th className="py-2.5 px-3 font-bold">التفاصيل والحدث</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredActivities.map((act) => (
                    <tr key={act.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]">
                      <td
                        className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        dir="ltr"
                      >
                        {act.date} {act.time}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${getSeverityBadgeClasses(
                            act.severity
                          )}`}
                        >
                          {act.sourceLabel}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-white">{act.actorName}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{act.actorRole}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-200 leading-relaxed">
                        {act.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: OWNER ACCOUNT & SECURITY                                   */}
      {/* ================================================================= */}
      {activeSubTab === "security" && (
        <div className="space-y-4">
          <OwnerRecoveryCodeManager
            ownerEmployeeId={user?.employeeId}
            ownerPhone={user?.phone}
            onSecurityUpdated={() => void loadAllOwnerData(true)}
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Owner Profile & Password Rotation */}
          <form
            onSubmit={handleSaveOwnerSecurity}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#cadce9] dark:border-[#184468] pb-3">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0891b2]" />
                  <span>بيانات وأمان حساب المالك الخاص</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  معرف المالك: <span className="font-mono font-bold">{user?.employeeId}</span> — معزول ومخفي عن بقية الحسابات.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-[10.5px]">
                جلسة موثقة HMAC
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم المالك
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  رقم جوال المالك للدخول
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468] space-y-2.5">
                <div className="font-bold text-[#0a2540] dark:text-cyan-200">
                  {user?.requiresOwnerPasswordReset
                    ? "تعيين كلمة المرور الرسمية الجديدة (جلسة استعادة — لا حاجة لكلمة المرور السابقة)"
                    : "تغيير كلمة مرور المالك (اختياري — يُبطل جميع الجلسات القديمة تلقائياً)"}
                </div>
                {!user?.requiresOwnerPasswordReset && (
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="كلمة المرور الحالية (مطلوبة عند التغيير)"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور الجديدة (8+ خانات)"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="تأكيد كلمة المرور الجديدة"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSecurity}
              className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingSecurity ? "جاري الحفظ..." : "حفظ إعدادات حساب المالك"}</span>
            </button>
          </form>

          {/* Owner Security & Access Audit Trail */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468]">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0891b2]" />
                <span>سجل الأمان ومحاولات الوصول إلى مركز المالك</span>
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#143554] max-h-[430px] overflow-y-auto">
              {securityLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">لا توجد سجلات أمنية بعد.</div>
              ) : (
                securityLogs.map((log) => (
                  <div key={log.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getSeverityBadgeClasses(
                          log.severity
                        )}`}
                      >
                        {getSecurityActionLabel(log.actionType)}
                      </span>
                      <span
                        className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {log.date} {log.time}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{log.details}</p>
                    <div className="text-[10.5px] text-slate-400">
                      الفاعل: {log.actorName} ({log.actorRole})
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT CODE MODIFICATION ENTRY                         */}
      {/* ================================================================= */}
      {isChangelogModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsChangelogModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between">
              <div className="font-black flex items-center gap-2 text-sm">
                <Code2 className="w-4 h-4 text-cyan-300" />
                <span>{editingChangelog ? "تعديل سجل التحديث البرمجي" : "تسجيل تعديل برمجي أو إضافة جديدة"}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsChangelogModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveChangelog} className="p-4 space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  عنوان التعديل / الإضافة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chgTitle}
                  onChange={(e) => setChgTitle(e.target.value)}
                  placeholder="مثال: تحسين أمان واجهة برمجة الإشعارات..."
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    التصنيف
                  </label>
                  <select
                    value={chgCategory}
                    onChange={(e) => setChgCategory(e.target.value as OwnerChangeCategory)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم الإصدار المرتبط
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={chgVersionTag}
                    onChange={(e) => setChgVersionTag(e.target.value)}
                    placeholder="v1.0.0"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم منفذ التحديث <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chgExecutor}
                  onChange={(e) => setChgExecutor(e.target.value)}
                  placeholder="اسم المطور أو المالك المنفذ"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الملفات / الوحدات البرمجية المتأثرة (مفصولة بفاصلة)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={chgModules}
                  onChange={(e) => setChgModules(e.target.value)}
                  placeholder="server.ts, OwnerCenterView.tsx, permissions.ts"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  وصف تفصيلي للتعديل <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={chgDescription}
                  onChange={(e) => setChgDescription(e.target.value)}
                  placeholder="اشرح ما تم إضافته أو تعديله ولماذا..."
                  className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsChangelogModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingChangelog}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingChangelog ? "جاري الحفظ..." : "حفظ وتوثيق التعديل"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: NEW APP VERSION RELEASE                                    */}
      {/* ================================================================= */}
      {isVersionModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsVersionModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between">
              <div className="font-black flex items-center gap-2 text-sm">
                <GitBranch className="w-4 h-4 text-cyan-300" />
                <span>إصدار نسخة جديدة للتطبيق</span>
              </div>
              <button
                type="button"
                onClick={() => setIsVersionModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateVersion} className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم الإصدار <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verNumber}
                    onChange={(e) => setVerNumber(e.target.value)}
                    placeholder="v1.1.0"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    اسم المنفذ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={verExecutor}
                    onChange={(e) => setVerExecutor(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  عنوان الإصدار <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={verTitle}
                  onChange={(e) => setVerTitle(e.target.value)}
                  placeholder="مثال: تحديث مركز المالك وتحسينات الأمان"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    قناة الإطلاق
                  </label>
                  <select
                    value={verChannel}
                    onChange={(e) => setVerChannel(e.target.value as AppVersionChannel)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    الحالة
                  </label>
                  <select
                    value={verStatus}
                    onChange={(e) => setVerStatus(e.target.value as AppVersionStatus)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    <option value="active">تفعيل مباشرة كإصدار حالي</option>
                    <option value="planned">مجدول</option>
                    <option value="archived">مؤرشف</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظات الإصدار (Release Notes)
                </label>
                <textarea
                  rows={3}
                  value={verNotes}
                  onChange={(e) => setVerNotes(e.target.value)}
                  placeholder="أبرز المزايا والتحسينات المتضمنة في هذا الإصدار..."
                  className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsVersionModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingVersion}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{savingVersion ? "جاري الإصدار..." : "اعتماد وإصدار النسخة"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CONFIRM MODALS (NO window.confirm)                                */}
      {/* ================================================================= */}
      {confirmRestoreBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !restoring && setConfirmRestoreBackup(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>تأكيد استعادة النسخة الاحتياطية [{confirmRestoreBackup.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم استبدال بيانات التشغيل الحالية بمحتوى اللقطة <strong>"{confirmRestoreBackup.label}"</strong> المؤرخة في{" "}
              <span className="font-mono">{confirmRestoreBackup.createdDate}</span>. سيقوم الخادم تلقائياً بحفظ نسخة أمان احتياطية للحالة الحالية قبل تنفيذ الاستعادة.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setConfirmRestoreBackup(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleConfirmRestoreServerBackup}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{restoring ? "جاري الاستعادة..." : "تأكيد الاستعادة الآن"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmUploadRestore && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !restoring && setConfirmUploadRestore(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <Upload className="w-5 h-5" />
              <span>تأكيد استيراد واستعادة من ملف خارجي</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              الملف: <span className="font-mono font-bold">{confirmUploadRestore.fileName}</span> — يحتوي على{" "}
              <span className="font-mono font-bold">{confirmUploadRestore.usersCount}</span> مستخدم و{" "}
              <span className="font-mono font-bold">{confirmUploadRestore.attendanceCount}</span> سجل حضور. سيتم إنشاء نسخة أمان تلقائية للوضع الحالي أولاً.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setConfirmUploadRestore(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleExecuteUploadRestore}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{restoring ? "جاري الاستعادة..." : "استعادة قاعدة البيانات"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteBackup(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف النسخة الاحتياطية [{confirmDeleteBackup.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف اللقطة <strong>"{confirmDeleteBackup.label}"</strong> بشكل نهائي من الخادم؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteBackup(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBackup}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRollbackTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !rollingBack && setConfirmRollbackTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <RotateCcw className="w-5 h-5" />
              <span>تأكيد الاستعادة الفورية إلى {confirmRollbackTarget.version}</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم الرجوع فوراً على نفس رابط التطبيق إلى الإصدار{" "}
              <strong>"{confirmRollbackTarget.title}"</strong>، واستعادة إعدادات النظام والأقسام الديناميكية الخاصة به مع أخذ نسخة أمان تلقائية للوضع الحالي أولاً.
            </p>
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
              <input
                type="checkbox"
                checked={rollbackIncludeDb}
                onChange={(e) => setRollbackIncludeDb(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-amber-600"
              />
              <span className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                استعادة سجلات قاعدة البيانات المرتبطة بلقطة أمان هذا الإصدار أيضاً (إن وجدت)
              </span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setConfirmRollbackTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={handleConfirmRollback}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{rollingBack ? "جاري الاستعادة..." : "تأكيد الاستعادة الفورية"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteModule && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingModule && setConfirmDeleteModule(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف القسم الديناميكي</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف قسم <strong>"{confirmDeleteModule.title}"</strong> نهائياً مع كافة سجلاته المحفوظة ({confirmDeleteModule.recordsCount ?? 0} سجل)؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingModule}
                onClick={() => setConfirmDeleteModule(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingModule}
                onClick={handleConfirmDeleteModule}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingModule ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Section Preview Modal (Desktop & Mobile Before Publishing) */}
      {previewOpen && previewDraftModule && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 font-black text-sm">
                <Eye className="w-4 h-4 text-cyan-300" />
                <span>معاينة القسم قبل النشر: {previewDraftModule.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      previewViewport === "desktop" ? "bg-[#0891b2] text-white" : "text-slate-200"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>كمبيوتر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      previewViewport === "mobile" ? "bg-[#0891b2] text-white" : "text-slate-200"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>جوال</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto bg-[#f4f8fb] dark:bg-[#051322] flex justify-center">
              <div
                className={`w-full transition-all space-y-4 ${
                  previewViewport === "mobile"
                    ? "max-w-[390px] border-4 border-[#0a2540] rounded-3xl p-3.5 bg-white dark:bg-[#081d33] shadow-xl"
                    : "max-w-3xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5"
                }`}
              >
                {/* Preview Section Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cadce9] dark:border-[#184468] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300">
                      <span>معاينة حية للقسم</span>
                      <span>·</span>
                      <span>{DYNAMIC_PLACEMENT_LABELS[previewDraftModule.sidebarPlacement]}</span>
                    </div>
                    <h3 className="text-base font-black text-[#0a2540] dark:text-white">
                      {previewDraftModule.title}
                    </h3>
                    {previewDraftModule.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {previewDraftModule.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(previewDraftModule.requestTypes || []).map((rt) => (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => setPreviewActiveReqId(rt.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                          previewActiveReqId === rt.id
                            ? "bg-[#0891b2] text-white"
                            : "bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[#0a2540] dark:text-white"
                        }`}
                      >
                        + {rt.title || "نموذج"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preview Instructions & Tasks */}
                {previewDraftModule.instructions && (
                  <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-cyan-200/80 dark:border-cyan-500/30 space-y-1">
                    <div className="font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span>تعليمات القسم</span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-200 whitespace-pre-line">
                      {previewDraftModule.instructions}
                    </p>
                  </div>
                )}

                {(previewDraftModule.tasks || []).length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span>المهام ({previewDraftModule.tasks!.length})</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {previewDraftModule.tasks!.map((t) => (
                        <div
                          key={t.id}
                          className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-start gap-2"
                        >
                          <input type="checkbox" disabled className="mt-0.5 accent-[#0891b2]" />
                          <div>
                            <div className="font-bold text-[#0a2540] dark:text-white">{t.title}</div>
                            {t.description && (
                              <div className="text-[10.5px] text-slate-500">{t.description}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Preview Active Form Fields */}
                {(() => {
                  const activeReq =
                    (previewDraftModule.requestTypes || []).find(
                      (r) => r.id === previewActiveReqId
                    ) || null;
                  const fieldsToPreview = activeReq ? activeReq.fields : previewDraftModule.fields;
                  const allowAtt = activeReq
                    ? activeReq.allowAttachments
                    : previewDraftModule.allowAttachments !== false;

                  return (
                    <div className="space-y-3 p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                      <div className="font-black text-[#0a2540] dark:text-white">
                        {activeReq
                          ? `نموذج: ${activeReq.title || "نموذج"}`
                          : "نموذج الإدخال المباشر للقسم"}
                      </div>
                      {fieldsToPreview.length === 0 ? (
                        <div className="text-[11px] text-slate-500">لا توجد حقول مضافة بعد.</div>
                      ) : (
                        <div className="space-y-2.5">
                          {fieldsToPreview.map((f) => (
                            <div key={f.id} className="space-y-1">
                              <label className="block font-bold text-slate-700 dark:text-slate-200">
                                {f.label || "حقل بدون اسم"}
                                {f.required && <span className="text-rose-500 mr-1">*</span>}
                              </label>
                              {f.type === "textarea" ? (
                                <textarea
                                  rows={2}
                                  disabled
                                  placeholder={f.placeholder || "ملاحظات..."}
                                  className="w-full p-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] opacity-80"
                                />
                              ) : f.type === "select" ? (
                                <select
                                  disabled
                                  className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                                >
                                  <option>{(f.options || [])[0] || "-- اختر --"}</option>
                                </select>
                              ) : f.type === "image" ||
                                f.type === "video" ||
                                f.type === "file" ||
                                f.type === "media" ? (
                                <div className="flex flex-wrap gap-1.5">
                                  <span className="px-2.5 py-1.5 rounded-lg bg-[#0891b2] text-white font-bold inline-flex items-center gap-1 text-[10.5px]">
                                    <Upload className="w-3 h-3" />
                                    <span>من المعرض / الجهاز</span>
                                  </span>
                                  {(f.type === "image" || f.type === "media") && (
                                    <span className="px-2.5 py-1.5 rounded-lg bg-[#0a2540] text-white font-bold inline-flex items-center gap-1 text-[10.5px]">
                                      <Camera className="w-3 h-3 text-cyan-300" />
                                      <span>كاميرا صورة</span>
                                    </span>
                                  )}
                                  {(f.type === "video" || f.type === "media") && (
                                    <span className="px-2.5 py-1.5 rounded-lg bg-[#0a2540] text-white font-bold inline-flex items-center gap-1 text-[10.5px]">
                                      <Video className="w-3 h-3 text-cyan-300" />
                                      <span>كاميرا فيديو</span>
                                    </span>
                                  )}
                                </div>
                              ) : f.type === "boolean" ? (
                                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
                                  <input type="checkbox" disabled />
                                  <span>نعم / لا</span>
                                </div>
                              ) : (
                                <input
                                  type={
                                    f.type === "number"
                                      ? "number"
                                      : f.type === "date"
                                      ? "date"
                                      : f.type === "time"
                                      ? "time"
                                      : "text"
                                  }
                                  disabled
                                  placeholder={f.placeholder || DYNAMIC_FIELD_TYPE_LABELS[f.type]}
                                  className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] opacity-80"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {allowAtt && (
                        <div className="pt-2 border-t border-[#cadce9]/70 dark:border-[#184468] text-[10.5px] text-[#0891b2] dark:text-cyan-300 font-bold flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>مرفقات إضافية مفعّلة (كاميرا + معرض + ملفات)</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span>
                    الصلاحيات: عرض [{previewDraftModule.permissions.visibleToRoles.map((r) => DYNAMIC_ROLE_LABELS[r]).join("، ")}]
                  </span>
                  <span>
                    إضافة [{previewDraftModule.permissions.allowCreateRoles.map((r) => DYNAMIC_ROLE_LABELS[r]).join("، ")}]
                  </span>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إغلاق المعاينة
              </button>
              {previewDraftModule.id === "preview-draft" || previewDraftModule.id === editingModuleId ? (
                <button
                  type="button"
                  disabled={savingModule}
                  onClick={() => {
                    setPreviewOpen(false);
                    void submitDynamicModulePayload(true);
                  }}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>اعتماد ونشر القسم الآن</span>
                </button>
              ) : (
                previewDraftModule.published === false && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOpen(false);
                      void handlePublishDraftModule(previewDraftModule, true);
                    }}
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>اعتماد ونشر القسم</span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Owner Submitted Records & Approval Modal */}
      {recordsModalModule && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRecordsModalModule(null)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 font-black text-sm">
                <Database className="w-4 h-4 text-cyan-300" />
                <span>سجلات وبيانات قسم: {recordsModalModule.title} ({recordsModalItems.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setRecordsModalModule(null)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {recordsModalLoading ? (
                <div className="p-8 text-center text-slate-500">جاري تحميل السجلات من قاعدة البيانات...</div>
              ) : recordsModalItems.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  لا توجد بيانات أو طلبات مسجلة في هذا القسم حتى الآن.
                </div>
              ) : (
                recordsModalItems.map((rec) => {
                  const allAtts: any[] = [...(rec.attachments || [])];
                  Object.values(rec.values || {}).forEach((v) => {
                    if (Array.isArray(v)) allAtts.push(...v);
                  });
                  return (
                    <div
                      key={rec.id}
                      className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-[#0891b2] dark:text-cyan-300">
                            {rec.code}
                          </span>
                          {rec.requestTypeTitle && (
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-bold">
                              {rec.requestTypeTitle}
                            </span>
                          )}
                          {rec.status && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 font-bold">
                              {OWNER_RECORD_STATUS_LABELS[rec.status] || rec.status}
                            </span>
                          )}
                        </div>
                        <span className="text-[10.5px] text-slate-500 font-mono">
                          {rec.createdByName} · {rec.createdAt.slice(0, 16).replace("T", " ")}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(rec.values || {}).map(([k, val]) => {
                          if (Array.isArray(val)) return null;
                          return (
                            <div
                              key={k}
                              className="p-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9]/70 dark:border-[#184468]"
                            >
                              <div className="text-[10px] text-slate-400 font-mono">{k}</div>
                              <div className="font-bold text-slate-900 dark:text-white break-words">
                                {val === true ? "نعم" : val === false ? "لا" : val ?? "—"}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {allAtts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {allAtts.map((att, aIdx) => (
                            <a
                              key={att.id || aIdx}
                              href={att.signedUrl || att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300 inline-flex items-center gap-1"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span className="truncate max-w-[140px]">{att.originalName || "مرفق"}</span>
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-[#cadce9]/60 dark:border-[#184468]">
                        {rec.status !== null && (
                          <>
                            <button
                              type="button"
                              disabled={updatingModalRecordId === rec.id}
                              onClick={() =>
                                handleOwnerQuickRecordStatus(recordsModalModule.id, rec.id, "approved")
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              اعتماد
                            </button>
                            <button
                              type="button"
                              disabled={updatingModalRecordId === rec.id}
                              onClick={() =>
                                handleOwnerQuickRecordStatus(recordsModalModule.id, rec.id, "completed")
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              إكمال
                            </button>
                            <button
                              type="button"
                              disabled={updatingModalRecordId === rec.id}
                              onClick={() =>
                                handleOwnerQuickRecordStatus(recordsModalModule.id, rec.id, "rejected")
                              }
                              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-bold cursor-pointer disabled:opacity-50"
                            >
                              رفض
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={updatingModalRecordId === rec.id}
                          onClick={() => handleOwnerDeleteModalRecord(recordsModalModule.id, rec.id)}
                          className="px-2.5 py-1 rounded-lg hover:bg-rose-50 text-rose-600 font-bold cursor-pointer disabled:opacity-50"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
