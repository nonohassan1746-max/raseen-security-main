import type { AuthUser, ManagerPermissionKey } from "../types";
import type { ExecutiveTab } from "../components/ExecutiveSidebar";

export interface PermissionDefinition {
  key: ManagerPermissionKey;
  label: string;
  description: string;
  category: "القيادة والعمليات" | "الموارد والحضور" | "السلامة والمخاطر" | "التدريب والتقارير";
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  {
    key: "control_center",
    label: "مركز القيادة والسيطرة الذكي",
    description: "لوحة المتابعة الحية، تكليف واعتماد المهام، والتقارير التنفيذية الشاملة.",
    category: "القيادة والعمليات",
  },
  {
    key: "dashboard",
    label: "اللوحة الرئيسية والمؤشرات",
    description: "استعراض ملخص الحالة الأمنية والمؤشرات اليومية العامة.",
    category: "القيادة والعمليات",
  },
  {
    key: "shifts",
    label: "الورديات والجولات المنجزة",
    description: "إدارة الورديات، الجداول الأسبوعية، وتفاصيل الجولات التفتيشية.",
    category: "القيادة والعمليات",
  },
  {
    key: "radar",
    label: "استلام وتسليم الورديات بالكاميرا المباشرة",
    description: "متابعة استلام وتسليم الورديات بالتصوير المباشر وإشعارات الإدارة.",
    category: "القيادة والعمليات",
  },
  {
    key: "site_handover",
    label: "استلام وتسليم الموقع",
    description: "متابعة ومراجعة محاضر استلام وتسليم المواقع والورديات.",
    category: "القيادة والعمليات",
  },
  {
    key: "employees",
    label: "إدارة الموظفين والحسابات",
    description: "إضافة، تعديل، إيقاف، حذف واستعادة حسابات أفراد الأمن والمناوبين.",
    category: "الموارد والحضور",
  },
  {
    key: "attendance",
    label: "نسب وسجلات الحضور والانصراف",
    description: "عرض سجلات بصمات الدخول والخروج ونسب الانضباط اليومية.",
    category: "الموارد والحضور",
  },
  {
    key: "ministry_geofence",
    label: "التحقق من مغادرة نطاق المنشأة",
    description: "التحقق من حضور الموظفين بالتصوير ومراقبة التواجد داخل نطاق المنشأة (50م) خلال ساعات الوردية.",
    category: "الموارد والحضور",
  },
  {
    key: "leave_permissions",
    label: "استئذانات الأفراد",
    description: "استعراض واعتماد أو رفض طلبات الاستئذان المقدمة من الموظفين.",
    category: "الموارد والحضور",
  },
  {
    key: "fingerprint_corrections",
    label: "طلبات تعديل البصمة",
    description: "مراجعة واعتماد أو رفض طلبات تعديل أوقات بصمة الحضور والانصراف.",
    category: "الموارد والحضور",
  },
  {
    key: "incidents",
    label: "الحوادث والبلاغات",
    description: "عرض ومعالجة وتحديث حالات البلاغات الأمنية والحوادث.",
    category: "السلامة والمخاطر",
  },
  {
    key: "risks",
    label: "إدارة المخاطر والسلامة",
    description: "رصد وتقييم ومعالجة المخاطر الميدانية وخطط الوقاية.",
    category: "السلامة والمخاطر",
  },
  {
    key: "equipment",
    label: "معدات السلامة وطفايات الحريق",
    description: "إدارة وفحص معدات الإطفاء وطفايات الحريق وحالات الصلاحية.",
    category: "السلامة والمخاطر",
  },
  {
    key: "violations",
    label: "المخالفات والإنذارات والتقييمات",
    description: "رصد واعتماد المخالفات، الإنذارات، الإنجازات، والتقييمات الشهرية.",
    category: "السلامة والمخاطر",
  },
  {
    key: "circulars",
    label: "التعاميم الرسمية",
    description: "إصدار وتعديل ومتابعة قراءة التعاميم الرسمية للموظفين.",
    category: "التدريب والتقارير",
  },
  {
    key: "training_first_aid",
    label: "دليل الطفايات ومركز الإسعافات الأولية",
    description: "متابعة نتائج اختبارات وتدريب الموظفين في السلامة والإسعافات الأولية.",
    category: "التدريب والتقارير",
  },
  {
    key: "ai_center",
    label: "مركز الذكاء الاصطناعي والمستشار الذكي",
    description: "استخدام أدوات تحليل المخاطر بالذكاء الاصطناعي والمستشار القيادي.",
    category: "التدريب والتقارير",
  },
  {
    key: "reports",
    label: "التقارير والإحصائيات",
    description: "استعراض وتصدير تقارير الأداء والالتزام والحوادث.",
    category: "التدريب والتقارير",
  },
  {
    key: "settings",
    label: "إعدادات المنظومة العامة",
    description: "تعديل التعليمات التشغيلية، الإشعارات، وإعدادات النظام.",
    category: "التدريب والتقارير",
  },
  {
    key: "branding",
    label: "إدارة هوية الجهة والتخصيص (حساس)",
    description: "تغيير اسم الجهة والشعار والألوان واسم المنظومة وإدارة الجهات المرخصة.",
    category: "التدريب والتقارير",
  },
];

export const ALL_MANAGER_PERMISSIONS: ManagerPermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);
export const STANDARD_OPERATIONS_PERMISSIONS: ManagerPermissionKey[] = PERMISSION_CATALOG.filter(
  (p) => p.key !== "branding"
).map((p) => p.key);

export interface PermissionPreset {
  id: string;
  label: string;
  description: string;
  permissions: ManagerPermissionKey[];
}

export const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: "field_supervisor",
    label: "مشرف عمليات ميدانية",
    description: "القيادة والسيطرة، الورديات، الرادار، استلام الموقع، والحضور",
    permissions: [
      "control_center",
      "dashboard",
      "shifts",
      "radar",
      "site_handover",
      "attendance",
      "ministry_geofence",
      "incidents",
    ],
  },
  {
    id: "safety_officer",
    label: "مشرف سلامة ومخاطر",
    description: "الحوادث، المخاطر، معدات السلامة والطفايات، التدريب والإسعافات",
    permissions: [
      "dashboard",
      "incidents",
      "risks",
      "equipment",
      "training_first_aid",
      "reports",
    ],
  },
  {
    id: "hr_attendance_admin",
    label: "مراقب دوام واستئذانات",
    description: "إدارة الموظفين، نسب الحضور، الاستئذانات، تعديل البصمة، والمخالفات",
    permissions: [
      "dashboard",
      "employees",
      "attendance",
      "leave_permissions",
      "fingerprint_corrections",
      "violations",
      "reports",
    ],
  },
  {
    id: "full_operations",
    label: "كامل الصلاحيات التشغيلية",
    description: "جميع صلاحيات التشغيل والتقارير دون صلاحية إدارة المدراء أو تغيير هوية الجهة",
    permissions: STANDARD_OPERATIONS_PERMISSIONS,
  },
];

export const TAB_REQUIRED_PERMISSION: Partial<Record<ExecutiveTab, ManagerPermissionKey>> = {
  control_center: "control_center",
  dashboard: "dashboard",
  circulars: "circulars",
  employees: "employees",
  attendance: "attendance",
  ministry_geofence: "ministry_geofence",
  leave_permissions: "leave_permissions",
  fingerprint_corrections: "fingerprint_corrections",
  site_handover: "site_handover",
  fire_extinguishers: "equipment",
  equipment: "equipment",
  fire_training: "training_first_aid",
  drills_center: "training_first_aid",
  first_aid_center: "training_first_aid",
  ai_intelligence_center: "ai_center",
  ai_assistant: "ai_center",
  violations: "violations",
  violation_monitoring: "violations",
  warnings: "violations",
  evaluations: "violations",
  achievements: "violations",
  incidents: "incidents",
  risks: "risks",
  completed_tours: "shifts",
  shifts: "shifts",
  radar: "radar",
  reports: "reports",
  settings: "settings",
};

export function isPrimaryManagerUser(user?: AuthUser | null): boolean {
  if (!user || user.role !== "manager") return false;
  return user.isPrimaryManager === true || user.id === "mgr-001";
}

export function hasManagerPermission(
  user: AuthUser | null | undefined,
  permission: ManagerPermissionKey
): boolean {
  if (!user) return false;
  if (isPrimaryManagerUser(user)) return true;
  if (user.role !== "manager") return false;
  if (user.status !== "active" || user.isArchived) return false;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

export function canManageBranding(user?: AuthUser | null): boolean {
  if (!user || user.role !== "manager") return false;
  if (user.status !== "active" || user.isArchived) return false;
  if (isPrimaryManagerUser(user)) return true;
  return Array.isArray(user.permissions) && user.permissions.includes("branding");
}

export function isOwnerUser(user?: AuthUser | null): boolean {
  return Boolean(user && user.role === "owner" && user.status === "active" && !user.isArchived);
}

export function canAccessTab(
  user: AuthUser | null | undefined,
  tab: ExecutiveTab
): boolean {
  if (!user || user.status !== "active" || user.isArchived) return false;
  // Strict Isolation: Designated Maintenance-Only Officer sees ONLY the Maintenance section
  if (user.maintenanceOnlyAccess && user.role !== "owner") {
    return tab === "maintenance";
  }
  if (tab === "owner_center") {
    return isOwnerUser(user);
  }
  if (tab === "maintenance") {
    return true;
  }
  if (typeof tab === "string" && (tab.startsWith("dynamic:") || tab.startsWith("addon:") || tab.startsWith("dev:"))) {
    return true;
  }
  if (user.role === "owner") {
    return tab === "support" || tab === "drills_center";
  }
  if (tab === "managers_permissions" || tab === "manager_review") {
    return isPrimaryManagerUser(user);
  }
  if (tab === "support") return true;
  if (tab === "employee_chat") {
    return user.role === "employee" || user.role === "manager";
  }
  if (tab === "key_management") {
    return user.role === "employee" || user.role === "manager";
  }
  if (
    tab === "employee_reports" ||
    tab === "employee_notifications" ||
    tab === "employee_settings" ||
    tab === "employee_directory"
  ) {
    return user.role === "employee" || isPrimaryManagerUser(user);
  }

  if (user.role === "employee") {
    return (
      tab !== "employees" &&
      tab !== "reports" &&
      tab !== "settings"
    );
  }

  if (isPrimaryManagerUser(user)) return true;

  if (user.status !== "active" || user.isArchived) return false;

  const requiredPerm = TAB_REQUIRED_PERMISSION[tab];
  if (!requiredPerm) return true;
  return Array.isArray(user.permissions) && user.permissions.includes(requiredPerm);
}

export function getDefaultLandingTabForUser(
  user?: AuthUser | null
): ExecutiveTab {
  if (!user) return "dashboard";
  if (user.maintenanceOnlyAccess && user.role !== "owner") return "maintenance";
  if (user.role === "owner") return "owner_center";
  if (user.role !== "manager") return "dashboard";
  if (isPrimaryManagerUser(user)) return "control_center";

  const candidateOrder: ExecutiveTab[] = [
    "control_center",
    "dashboard",
    "incidents",
    "attendance",
    "shifts",
    "radar",
    "risks",
    "equipment",
    "employees",
    "leave_permissions",
    "fingerprint_corrections",
    "site_handover",
    "violation_monitoring",
    "circulars",
    "reports",
    "ai_intelligence_center",
    "fire_training",
    "drills_center",
    "first_aid_center",
    "settings",
    "support",
  ];
  for (const tab of candidateOrder) {
    if (canAccessTab(user, tab)) return tab;
  }
  return "support";
}

export function getPermissionLabel(key: ManagerPermissionKey): string {
  return PERMISSION_CATALOG.find((p) => p.key === key)?.label || key;
}
