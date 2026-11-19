import crypto from "crypto";
import type {
  BuildingEfficiencyReading,
  CustodyAssetRecord,
  RaseenAddonAction,
  RaseenAddonAudience,
  RaseenAddonAuditEntry,
  RaseenAddonGroup,
  RaseenAddonId,
  RaseenAddonItemConfig,
  RaseenOrgAddonsConfig,
  SmartAutomationRule,
  VisibleRaseenAddonDTO,
} from "../types";

export interface AddonCatalogDefinition {
  id: RaseenAddonId;
  group: RaseenAddonGroup;
  title: string;
  shortTitle: string;
  description: string;
  defaultAudience: RaseenAddonAudience;
  defaultManagerActions: RaseenAddonAction[];
  defaultEmployeeActions: RaseenAddonAction[];
}

/**
 * Exact 9 approved modules ONLY:
 * - 5 Smart Add-ons (الإضافات الخمس المعتمدة)
 * - 4 Operational Units (الوحدات الأربع الجديدة)
 */
export const RASEEN_ADDONS_CATALOG: AddonCatalogDefinition[] = [
  // === 5 Approved Smart Add-ons ===
  {
    id: "digital_twin",
    group: "smart_addons",
    title: "التوأم الرقمي للمبنى",
    shortTitle: "التوأم الرقمي",
    description:
      "خريطة تفاعلية حية لطوابق ومناطق المبنى مربوطة بنقاط الحراسة والطفايات والحوادث وبلاغات الصيانة والحضور اللحظي.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "create", "edit", "export"],
    defaultEmployeeActions: ["view", "create"],
  },
  {
    id: "voice_assistant",
    group: "smart_addons",
    title: "المساعد الصوتي الذكي",
    shortTitle: "المساعد الصوتي",
    description:
      "مساعد صوتي ونصي عربي فوري للاستعلام عن الحضور والتأخير والحوادث والصيانة والعهد والتنقل السريع داخل رَصِين.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "create"],
    defaultEmployeeActions: ["view", "create"],
  },
  {
    id: "smart_automation",
    group: "smart_addons",
    title: "محرك الأتمتة الذكية",
    shortTitle: "الأتمتة الذكية",
    description:
      "إنشاء وتشغيل قواعد تنبيه وتصعيد تلقائية لحالات انتهاء الطفايات والتأخر المتكرر وبلاغات الصيانة العاجلة والعهد المتأخرة.",
    defaultAudience: "managers",
    defaultManagerActions: ["view", "create", "edit", "approve"],
    defaultEmployeeActions: ["view"],
  },
  {
    id: "account_protection",
    group: "smart_addons",
    title: "الحماية الذكية للحسابات",
    shortTitle: "حماية الحسابات",
    description:
      "مراقبة سلامة الحسابات ومحاولات الدخول الفاشلة وطلبات استعادة كلمات المرور مع أدوات الحماية والتجميد الفوري وسجل التدقيق.",
    defaultAudience: "managers",
    defaultManagerActions: ["view", "edit", "approve", "export"],
    defaultEmployeeActions: ["view"],
  },
  {
    id: "smart_profile",
    group: "smart_addons",
    title: "الملف المهني الذكي",
    shortTitle: "الملف المهني",
    description:
      "ملف مهني شامل وموحد لكل موظف يجمع بياناته وتقييمه الشهري وسجل الحضور والفرضيات والتدريب والتكريم والعهد المسجلة.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "export"],
    defaultEmployeeActions: ["view", "export"],
  },
  // === 4 Approved Operational Units ===
  {
    id: "digital_id",
    group: "operational_units",
    title: "الهوية الرقمية للموظف",
    shortTitle: "الهوية الرقمية",
    description:
      "بطاقة هوية رقمية رسمية للموظف مرتبطة ببيانات الجهة والمناوبة ورمز تحقق مشفّر (QR) قابلة للتحقق والطباعة على الجوال والكمبيوتر.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "approve", "export"],
    defaultEmployeeActions: ["view", "export"],
  },
  {
    id: "custody_center",
    group: "operational_units",
    title: "مركز إدارة العهد",
    shortTitle: "إدارة العهد",
    description:
      "إصدار ومتابعة العهد الأمنية والميدانية (أجهزة اتصال، مفاتيح، مركبات، معدات) مع تأكيد الاستلام والإرجاع وسجل الحركة الكامل.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "create", "edit", "approve", "export"],
    defaultEmployeeActions: ["view", "sign"],
  },
  {
    id: "building_efficiency",
    group: "operational_units",
    title: "مراقب كفاءة المبنى",
    shortTitle: "كفاءة المبنى",
    description:
      "مراقبة كفاءة أنظمة المبنى وجاهزيته التشغيلية استناداً لبيانات الصيانة والطفايات والمعدات والحوادث وقراءات الفحص الدورية.",
    defaultAudience: "managers",
    defaultManagerActions: ["view", "create", "edit", "export"],
    defaultEmployeeActions: ["view", "create"],
  },
  {
    id: "esignature_center",
    group: "operational_units",
    title: "التوقيع والاعتماد الإلكتروني",
    shortTitle: "التوقيع الإلكتروني",
    description:
      "إصدار وتوقيع واعتماد المستندات والمحاضر والتعاميم إلكترونياً بخط اليد الرقمي وختم تحقق SHA-256 وحفظ سجل الاعتماد الكامل.",
    defaultAudience: "both",
    defaultManagerActions: ["view", "create", "approve", "sign", "export"],
    defaultEmployeeActions: ["view", "sign"],
  },
];

export const RASEEN_ADDON_IDS: RaseenAddonId[] = RASEEN_ADDONS_CATALOG.map((c) => c.id);

export function isValidRaseenAddonId(value: unknown): value is RaseenAddonId {
  return typeof value === "string" && (RASEEN_ADDON_IDS as string[]).includes(value);
}

export function getAddonCatalogEntry(id: RaseenAddonId): AddonCatalogDefinition {
  const found = RASEEN_ADDONS_CATALOG.find((c) => c.id === id);
  if (!found) {
    throw new Error(`Unknown Raseen addon id: ${id}`);
  }
  return found;
}

/**
 * Creates default configuration for an organization.
 * CRITICAL GOVERNANCE RULE:
 * - Every module defaults to `published: false` so employees NEVER see it until the Owner officially publishes it.
 */
export function createDefaultOrgAddonsConfig(
  organizationId = "raseen-default",
  actorName = "مركز المالك"
): RaseenOrgAddonsConfig {
  const now = new Date().toISOString();
  const items = {} as Record<RaseenAddonId, RaseenAddonItemConfig>;

  for (const def of RASEEN_ADDONS_CATALOG) {
    items[def.id] = {
      id: def.id,
      group: def.group,
      title: def.title,
      shortTitle: def.shortTitle,
      description: def.description,
      enabled: true,
      published: false,
      audience: def.defaultAudience,
      hiddenFromEmployees: false,
      managerActions: [...def.defaultManagerActions],
      employeeActions: [...def.defaultEmployeeActions],
      allowedDepartments: [],
      userOverrides: [],
      publishedAt: null,
      publishedBy: null,
      updatedAt: now,
      updatedBy: actorName,
    };
  }

  return {
    organizationId,
    items,
    auditLogs: [],
    updatedAt: now,
    updatedBy: actorName,
  };
}

/**
 * Ensures an existing org config contains strictly all 9 catalog entries (backfills any missing ones cleanly).
 */
export function ensureOrgAddonsConfig(
  existing: RaseenOrgAddonsConfig | undefined,
  organizationId = "raseen-default"
): RaseenOrgAddonsConfig {
  const defaults = createDefaultOrgAddonsConfig(organizationId);
  if (!existing || typeof existing !== "object") {
    return defaults;
  }
  const mergedItems = {} as Record<RaseenAddonId, RaseenAddonItemConfig>;
  for (const def of RASEEN_ADDONS_CATALOG) {
    const prev = existing.items?.[def.id];
    mergedItems[def.id] = prev
      ? {
          ...defaults.items[def.id],
          ...prev,
          id: def.id,
          group: def.group,
          title: def.title,
          shortTitle: def.shortTitle,
          description: def.description,
          managerActions: Array.isArray(prev.managerActions)
            ? prev.managerActions
            : defaults.items[def.id].managerActions,
          employeeActions: Array.isArray(prev.employeeActions)
            ? prev.employeeActions
            : defaults.items[def.id].employeeActions,
          allowedDepartments: Array.isArray(prev.allowedDepartments) ? prev.allowedDepartments : [],
          userOverrides: Array.isArray(prev.userOverrides) ? prev.userOverrides : [],
        }
      : defaults.items[def.id];
  }
  return {
    organizationId: existing.organizationId || organizationId,
    items: mergedItems,
    auditLogs: Array.isArray(existing.auditLogs) ? existing.auditLogs : [],
    updatedAt: existing.updatedAt || defaults.updatedAt,
    updatedBy: existing.updatedBy || defaults.updatedBy,
  };
}

export interface AddonActorLike {
  id: string;
  name: string;
  role: "owner" | "manager" | "employee";
  status: string;
  isArchived?: boolean;
  isPrimaryManager?: boolean;
  maintenanceOnlyAccess?: boolean;
  department?: string;
  permissions?: string[];
}

/**
 * Resolves whether a given user can access a specific add-on and which actions they hold.
 * Strictly enforces:
 * 1. Owner always has full access for management & live preview (even before publishing).
 * 2. Maintenance-only isolated officers CANNOT access add-ons.
 * 3. Disabled or Unpublished add-ons are STRICTLY hidden & blocked for both Employees and Managers.
 * 4. Employees NEVER see an add-on unless `enabled && published && !hiddenFromEmployees && (audience === "employees" || audience === "both")`.
 * 5. Per-department and per-user overrides are evaluated cleanly.
 */
export function resolveAddonAccessForActor(
  item: RaseenAddonItemConfig,
  actor: AddonActorLike | null | undefined,
  options?: { allowOwnerPreview?: boolean }
): { allowed: boolean; actions: RaseenAddonAction[]; reason?: string } {
  if (!actor || actor.status !== "active" || actor.isArchived) {
    return { allowed: false, actions: [], reason: "الحساب غير نشط." };
  }

  if (actor.role === "owner") {
    return {
      allowed: true,
      actions: ["view", "create", "edit", "approve", "sign", "export"],
    };
  }

  if (actor.maintenanceOnlyAccess) {
    return {
      allowed: false,
      actions: [],
      reason: "الحساب مخصص لقسم الصيانة فقط.",
    };
  }

  // Must be enabled AND officially published by Owner
  if (!item.enabled) {
    return { allowed: false, actions: [], reason: "هذه الإضافة معطّلة حالياً من مركز المالك." };
  }
  if (!item.published && !options?.allowOwnerPreview) {
    return {
      allowed: false,
      actions: [],
      reason: "هذه الإضافة لم تُنشر رسمياً من مركز المالك بعد.",
    };
  }

  // Per-user explicit override check
  const userOverride = (item.userOverrides || []).find((o) => o.userId === actor.id);
  if (userOverride && !userOverride.allow) {
    return { allowed: false, actions: [], reason: "تم تقييد صلاحية الوصول لهذه الإضافة من مركز المالك." };
  }

  // Department scoping check (unless explicitly allowed via user override)
  if (
    !userOverride?.allow &&
    Array.isArray(item.allowedDepartments) &&
    item.allowedDepartments.length > 0
  ) {
    const actorDept = String(actor.department || "").trim();
    if (!actorDept || !item.allowedDepartments.includes(actorDept)) {
      return { allowed: false, actions: [], reason: "الإضافة غير متاحة لإدارتك حالياً." };
    }
  }

  if (actor.role === "employee") {
    if (item.hiddenFromEmployees) {
      return { allowed: false, actions: [], reason: "الإضافة مخفية عن الموظفين من مركز المالك." };
    }
    if (item.audience !== "employees" && item.audience !== "both" && !userOverride?.allow) {
      return { allowed: false, actions: [], reason: "الإضافة مخصصة لتطبيق المدراء فقط." };
    }
    const actions: RaseenAddonAction[] =
      userOverride?.actions && userOverride.actions.length > 0
        ? userOverride.actions
        : item.employeeActions.length > 0
        ? item.employeeActions
        : ["view"];
    return { allowed: true, actions };
  }

  // Manager role
  if (actor.role === "manager") {
    if (item.audience !== "managers" && item.audience !== "both" && !userOverride?.allow) {
      return { allowed: false, actions: [], reason: "الإضافة مخصصة لفئة الموظفين فقط." };
    }
    const actions: RaseenAddonAction[] =
      userOverride?.actions && userOverride.actions.length > 0
        ? userOverride.actions
        : item.managerActions.length > 0
        ? item.managerActions
        : ["view"];
    return { allowed: true, actions };
  }

  return { allowed: false, actions: [] };
}

export function getVisibleAddonsForActor(
  orgConfig: RaseenOrgAddonsConfig,
  actor: AddonActorLike | null | undefined
): VisibleRaseenAddonDTO[] {
  const result: VisibleRaseenAddonDTO[] = [];
  for (const def of RASEEN_ADDONS_CATALOG) {
    const item = orgConfig.items[def.id];
    if (!item) continue;
    const access = resolveAddonAccessForActor(item, actor);
    if (access.allowed) {
      result.push({
        id: item.id,
        group: item.group,
        title: item.title,
        shortTitle: item.shortTitle,
        description: item.description,
        enabled: item.enabled,
        published: item.published,
        audience: item.audience,
        effectiveActions: access.actions,
      });
    }
  }
  return result;
}

export function appendAddonAudit(
  orgConfig: RaseenOrgAddonsConfig,
  entry: Omit<RaseenAddonAuditEntry, "id" | "at">
): RaseenAddonAuditEntry {
  const record: RaseenAddonAuditEntry = {
    id: `addon-audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    at: new Date().toISOString(),
    ...entry,
  };
  if (!Array.isArray(orgConfig.auditLogs)) orgConfig.auditLogs = [];
  orgConfig.auditLogs.unshift(record);
  if (orgConfig.auditLogs.length > 300) {
    orgConfig.auditLogs = orgConfig.auditLogs.slice(0, 300);
  }
  return record;
}

export function generateDigitalIdVerificationCode(userId: string, employeeId: string, orgId: string): string {
  const raw = `${orgId}:${userId}:${employeeId}:RASEEN-DIGITAL-ID-V1`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16).toUpperCase();
}

export function generateSignatureSealHash(payload: {
  requestId: string;
  signerUserId: string;
  signedAt: string;
  title: string;
}): string {
  const raw = `${payload.requestId}|${payload.signerUserId}|${payload.signedAt}|${payload.title}|RASEEN-ESIGN`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24).toUpperCase();
}

/**
 * Deterministic Arabic Voice Assistant Engine querying real live Raseen data.
 */
export function runArabicVoiceAssistantQuery(params: {
  query: string;
  actorName: string;
  actorRole: string;
  todayStr: string;
  stats: {
    presentToday: number;
    lateToday: number;
    provisionalAbsentToday: number;
    openIncidents: number;
    openMaintenance: number;
    extinguishersAttention: number;
    activeCustody: number;
    pendingSignatures: number;
    activeEmployees: number;
  };
}): {
  answer: string;
  spokenText: string;
  suggestedTab?: string;
  highlights: { label: string; value: string }[];
} {
  const q = params.query.trim().toLowerCase();
  const s = params.stats;

  if (q.includes("حضور") || q.includes("تأخير") || q.includes("غياب") || q.includes("بصمة")) {
    const ans = `ملخص الحضور اليوم (${params.todayStr}): حضر ${s.presentToday} موظفاً من أصل ${s.activeEmployees}، بينهم ${s.lateToday} حالة تأخير و${s.provisionalAbsentToday} حالة غياب مبدئي قيد المراجعة.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "attendance",
      highlights: [
        { label: "الحاضرون اليوم", value: `${s.presentToday}` },
        { label: "حالات التأخير", value: `${s.lateToday}` },
        { label: "غياب مبدئي", value: `${s.provisionalAbsentToday}` },
      ],
    };
  }

  if (q.includes("صيانة") || q.includes("عطل") || q.includes("أعطال")) {
    const ans = `يوجد حالياً ${s.openMaintenance} بلاغ صيانة نشط قيد المعالجة في المنظومة. يمكنك متابعتها مباشرة من قسم الصيانة.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "maintenance",
      highlights: [{ label: "بلاغات الصيانة المفتوحة", value: `${s.openMaintenance}` }],
    };
  }

  if (q.includes("طفاي") || q.includes("حريق") || q.includes("سلامة") || q.includes("معدات")) {
    const ans = `عدد طفايات ومعدات الحريق التي تحتاج إلى فحص أو صيانة عاجلة هو ${s.extinguishersAttention}.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "fire_extinguishers",
      highlights: [{ label: "طفايات تحتاج متابعة", value: `${s.extinguishersAttention}` }],
    };
  }

  if (q.includes("حادث") || q.includes("حوادث") || q.includes("بلاغ") || q.includes("طوارئ")) {
    const ans = `يوجد حالياً ${s.openIncidents} حادث أمني أو بلاغ مفتوح قيد المتابعة الميدانية.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "incidents",
      highlights: [{ label: "الحوادث المفتوحة", value: `${s.openIncidents}` }],
    };
  }

  if (q.includes("عهد") || q.includes("مفتاح") || q.includes("مفاتيح")) {
    const ans = `إجمالي العهد الميدانية النشطة حالياً هو ${s.activeCustody} عهدة مسجلة على الموظفين.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "addon:custody_center",
      highlights: [{ label: "العهد النشطة", value: `${s.activeCustody}` }],
    };
  }

  if (q.includes("توقيع") || q.includes("اعتماد") || q.includes("مستند")) {
    const ans = `يوجد حالياً ${s.pendingSignatures} طلب توقيع واعتماد إلكتروني بانتظار الإجراء.`;
    return {
      answer: ans,
      spokenText: ans,
      suggestedTab: "addon:esignature_center",
      highlights: [{ label: "اعتمادات معلّقة", value: `${s.pendingSignatures}` }],
    };
  }

  // Executive General Brief
  const summary = `أهلاً ${params.actorName}. الوضع التشغيلي اللحظي في رَصِين اليوم: الحاضرون ${s.presentToday}، حالات التأخير ${s.lateToday}، الحوادث المفتوحة ${s.openIncidents}، بلاغات الصيانة النشطة ${s.openMaintenance}، الطفايات التي تحتاج متابعة ${s.extinguishersAttention}، وطلبات التوقيع المعلّقة ${s.pendingSignatures}.`;
  return {
    answer: summary,
    spokenText: summary,
    highlights: [
      { label: "الحضور اليوم", value: `${s.presentToday}` },
      { label: "حوادث مفتوحة", value: `${s.openIncidents}` },
      { label: "صيانة نشطة", value: `${s.openMaintenance}` },
      { label: "اعتمادات معلّقة", value: `${s.pendingSignatures}` },
    ],
  };
}

/**
 * Computes real Building Efficiency KPIs strictly from live Raseen DB data.
 */
export function computeBuildingEfficiencySnapshot(params: {
  maintenanceTickets: any[];
  fireExtinguishers: any[];
  equipment: any[];
  incidents: any[];
  risks: any[];
  readings: BuildingEfficiencyReading[];
}): {
  overallScore: number;
  systems: {
    key: string;
    name: string;
    score: number;
    status: "مثالي" | "متوسط" | "يحتاج متابعة";
    detail: string;
  }[];
} {
  const openMaint = params.maintenanceTickets.filter(
    (t) => t && t.status !== "closed" && t.status !== "completed"
  ).length;
  const urgentMaint = params.maintenanceTickets.filter(
    (t) => t && t.status !== "closed" && t.status !== "completed" && (t.priority === "urgent" || t.priority === "high")
  ).length;
  const totalEx = params.fireExtinguishers.length;
  const healthyEx = params.fireExtinguishers.filter(
    (e) => e && (e.status === "صالح" || e.status === "valid" || e.status === "good")
  ).length;
  const totalEq = params.equipment.length;
  const healthyEq = params.equipment.filter((e) => e && e.status === "صالح").length;
  const openIncidents = params.incidents.filter(
    (i) => i && i.status !== "مغلق" && i.status !== "closed" && i.status !== "resolved"
  ).length;
  const highRisks = params.risks.filter(
    (r) => r && (r.level === "عالي" || r.level === "حرج" || r.severity === "high") && r.status !== "مغلق"
  ).length;

  const fireScore = totalEx > 0 ? Math.round((healthyEx / totalEx) * 100) : 100;
  const equipmentScore = totalEq > 0 ? Math.round((healthyEq / totalEq) * 100) : 100;
  const maintenanceScore = Math.max(40, 100 - openMaint * 6 - urgentMaint * 8);
  const securityReadinessScore = Math.max(45, 100 - openIncidents * 10 - highRisks * 7);

  const avgReadingScore =
    params.readings.length > 0
      ? Math.round(
          params.readings.slice(0, 10).reduce((s, r) => s + r.efficiencyPercent, 0) /
            Math.min(10, params.readings.length)
        )
      : 92;

  const classify = (score: number): "مثالي" | "متوسط" | "يحتاج متابعة" =>
    score >= 85 ? "مثالي" : score >= 70 ? "متوسط" : "يحتاج متابعة";

  const systems = [
    {
      key: "fire",
      name: "أنظمة الإطفاء والإنذار",
      score: fireScore,
      status: classify(fireScore),
      detail: `${healthyEx} من ${totalEx || 0} طفاية بحالة صالحة`,
    },
    {
      key: "equipment",
      name: "معدات السلامة والأمان",
      score: equipmentScore,
      status: classify(equipmentScore),
      detail: `${healthyEq} من ${totalEq || 0} معدة جاهزة`,
    },
    {
      key: "maintenance",
      name: "البنية التحتية والصيانة",
      score: maintenanceScore,
      status: classify(maintenanceScore),
      detail: `${openMaint} بلاغ مفتوح (${urgentMaint} عاجل)`,
    },
    {
      key: "security",
      name: "الاستقرار الأمني والمخاطر",
      score: securityReadinessScore,
      status: classify(securityReadinessScore),
      detail: `${openIncidents} حادث نشط · ${highRisks} مخاطرة عالية`,
    },
    {
      key: "energy",
      name: "كفاءة الطاقة والتكييف والمرافق",
      score: avgReadingScore,
      status: classify(avgReadingScore),
      detail: `${params.readings.length} قراءة فحص مسجلة`,
    },
  ];

  const overallScore = Math.round(
    systems.reduce((sum, sys) => sum + sys.score, 0) / systems.length
  );

  return { overallScore, systems };
}

export function createDefaultAutomationRules(organizationId: string): SmartAutomationRule[] {
  const now = new Date().toISOString();
  return [
    {
      id: `auto-rule-ext-${organizationId}`,
      organizationId,
      name: "تنبيه تلقائي عند حاجة طفايات الحريق للفحص أو الصيانة",
      triggerType: "extinguisher_expiry",
      threshold: 1,
      actionType: "notify_managers",
      enabled: true,
      lastRunAt: null,
      lastMatchedCount: 0,
      createdByUserId: "system",
      createdByName: "محرك الأتمتة الذكية",
      createdAt: now,
    },
    {
      id: `auto-rule-maint-${organizationId}`,
      organizationId,
      name: "تصعيد تلقائي لبلاغات الصيانة العاجلة المفتوحة",
      triggerType: "urgent_maintenance",
      threshold: 1,
      actionType: "escalate_alert",
      enabled: true,
      lastRunAt: null,
      lastMatchedCount: 0,
      createdByUserId: "system",
      createdByName: "محرك الأتمتة الذكية",
      createdAt: now,
    },
    {
      id: `auto-rule-late-${organizationId}`,
      organizationId,
      name: "رصد تلقائي لتكرار حالات التأخر عن المناوبة خلال الشهر",
      triggerType: "repeated_lateness",
      threshold: 2,
      actionType: "log_recommendation",
      enabled: true,
      lastRunAt: null,
      lastMatchedCount: 0,
      createdByUserId: "system",
      createdByName: "محرك الأتمتة الذكية",
      createdAt: now,
    },
    {
      id: `auto-rule-custody-${organizationId}`,
      organizationId,
      name: "تذكير تلقائي بالعهد المتأخرة عن موعد الإرجاع المحدد",
      triggerType: "overdue_custody",
      threshold: 1,
      actionType: "notify_managers",
      enabled: true,
      lastRunAt: null,
      lastMatchedCount: 0,
      createdByUserId: "system",
      createdByName: "محرك الأتمتة الذكية",
      createdAt: now,
    },
  ];
}

export function evaluateAutomationRuleAgainstDb(
  rule: SmartAutomationRule,
  ctx: {
    todayStr: string;
    fireExtinguishers: any[];
    maintenanceTickets: any[];
    attendance: any[];
    custodyItems: CustodyAssetRecord[];
    incidents: any[];
  }
): { matchedCount: number; summary: string } {
  const monthPrefix = ctx.todayStr.slice(0, 7);
  if (rule.triggerType === "extinguisher_expiry") {
    const items = ctx.fireExtinguishers.filter(
      (e) => e && e.status !== "صالح" && e.status !== "valid" && e.status !== "good"
    );
    return {
      matchedCount: items.length,
      summary:
        items.length >= rule.threshold
          ? `رصد ${items.length} طفاية حريق تحتاج إلى فحص أو صيانة فورية.`
          : "جميع طفايات الحريق ضمن الحالة الصالحة.",
    };
  }
  if (rule.triggerType === "urgent_maintenance") {
    const items = ctx.maintenanceTickets.filter(
      (t) =>
        t &&
        t.status !== "closed" &&
        t.status !== "completed" &&
        (t.priority === "urgent" || t.priority === "high")
    );
    return {
      matchedCount: items.length,
      summary:
        items.length >= rule.threshold
          ? `تصعيد ${items.length} بلاغ صيانة عاجل/مرتفع الأولوية لم يُغلق بعد.`
          : "لا توجد بلاغات صيانة عاجلة متجاوزة للحد.",
    };
  }
  if (rule.triggerType === "repeated_lateness") {
    const countsByUser: Record<string, number> = {};
    ctx.attendance.forEach((a) => {
      if (
        a &&
        String(a.date || "").startsWith(monthPrefix) &&
        (a.status === "late" || a.arrivalStatus === "late" || (a.status === "left" && (a.delayMinutes || 0) > 0))
      ) {
        countsByUser[a.userId] = (countsByUser[a.userId] || 0) + 1;
      }
    });
    const flaggedUsers = Object.values(countsByUser).filter((c) => c >= rule.threshold).length;
    return {
      matchedCount: flaggedUsers,
      summary:
        flaggedUsers > 0
          ? `رصد ${flaggedUsers} موظف تجاوزوا ${rule.threshold} حالات تأخير هذا الشهر.`
          : "لا توجد حالات تأخير متكررة متجاوزة للحد.",
    };
  }
  if (rule.triggerType === "overdue_custody") {
    const overdue = ctx.custodyItems.filter(
      (c) =>
        c.status === "active" &&
        c.expectedReturnDate &&
        c.expectedReturnDate < ctx.todayStr
    );
    return {
      matchedCount: overdue.length,
      summary:
        overdue.length >= rule.threshold
          ? `رصد ${overdue.length} عهدة متأخرة عن تاريخ الإرجاع المقرر.`
          : "جميع العهد النشطة ضمن المواعيد المحددة.",
    };
  }
  const openInc = ctx.incidents.filter(
    (i) => i && i.status !== "مغلق" && i.status !== "closed" && i.status !== "resolved"
  );
  return {
    matchedCount: openInc.length,
    summary:
      openInc.length >= rule.threshold
        ? `تنبيه بوجود ${openInc.length} حادث أمني مفتوح قيد المتابعة.`
        : "لا توجد حوادث مفتوحة متجاوزة للحد.",
  };
}
