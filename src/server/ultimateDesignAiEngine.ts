import crypto from "crypto";
import type {
  AppDesignConfig,
  DynamicModuleIcon,
  OwnerCenterThemeConfig,
  UltimateStudioAiProposal,
  UltimateStudioAiProposedChange,
  UltimateStudioAiProposedSection,
  UltimateWelcomeScreenConfig,
} from "../types";

/**
 * 100% Free Local Arabic AI Design Assistant Engine
 * -------------------------------------------------
 * Runs completely locally inside Node.js with ZERO paid APIs,
 * ZERO external subscriptions, and ZERO API keys.
 * Parses natural Arabic design/development commands into a structured,
 * reviewable Before/After proposal that requires explicit Owner approval.
 */

interface ArabicPaletteSpec {
  id: string;
  nameAr: string;
  keywords: string[];
  primary: string;
  secondary: string;
  accent: string;
  canvasLight: string;
  canvasDark: string;
  surfaceLight: string;
  surfaceDark: string;
  sidebarLight: string;
  sidebarDark: string;
  btnBg: string;
  btnText: string;
  iconColor: string;
}

const ARABIC_PALETTES: ArabicPaletteSpec[] = [
  {
    id: "navy_turquoise",
    nameAr: "الكحلي والفيروزي الرسمي",
    keywords: ["كحلي", "فيروز", "تركواز", "أزرق داكن", "رسمي", "رصين"],
    primary: "#0a2540",
    secondary: "#0891b2",
    accent: "#22d3ee",
    canvasLight: "#eef6fa",
    canvasDark: "#051424",
    surfaceLight: "#ffffff",
    surfaceDark: "#09213a",
    sidebarLight: "#e7f3f9",
    sidebarDark: "#06182c",
    btnBg: "#0891b2",
    btnText: "#ffffff",
    iconColor: "#0891b2",
  },
  {
    id: "emerald_gold",
    nameAr: "الأخضر الزمردي والذهبي الحكومي",
    keywords: ["أخضر", "اخضر", "زمرد", "حكوم", "وزارة", "وطني", "ذهبي"],
    primary: "#0b3b2e",
    secondary: "#0f766e",
    accent: "#d97706",
    canvasLight: "#eef7f4",
    canvasDark: "#041c16",
    surfaceLight: "#ffffff",
    surfaceDark: "#082c22",
    sidebarLight: "#e4f2ed",
    sidebarDark: "#06231b",
    btnBg: "#0f766e",
    btnText: "#ffffff",
    iconColor: "#0f766e",
  },
  {
    id: "royal_blue",
    nameAr: "الأزرق الملكي والسماوي",
    keywords: ["ملكي", "أزرق", "ازرق", "سماوي"],
    primary: "#102a5c",
    secondary: "#2563eb",
    accent: "#38bdf8",
    canvasLight: "#eff5ff",
    canvasDark: "#07132b",
    surfaceLight: "#ffffff",
    surfaceDark: "#0d2044",
    sidebarLight: "#e6f0ff",
    sidebarDark: "#091836",
    btnBg: "#2563eb",
    btnText: "#ffffff",
    iconColor: "#2563eb",
  },
  {
    id: "burgundy_gold",
    nameAr: "العنابي والذهبي التنفيذي",
    keywords: ["عنابي", "أحمر", "احمر", "قرمزي", "خمري"],
    primary: "#4c0f1f",
    secondary: "#9f1239",
    accent: "#f59e0b",
    canvasLight: "#fdf4f6",
    canvasDark: "#1d060c",
    surfaceLight: "#ffffff",
    surfaceDark: "#2d0b14",
    sidebarLight: "#f9eaee",
    sidebarDark: "#240810",
    btnBg: "#9f1239",
    btnText: "#ffffff",
    iconColor: "#9f1239",
  },
  {
    id: "midnight_obsidian",
    nameAr: "الليلي الداكن العصري",
    keywords: ["ليلي", "داكن", "أسود", "اسود", "فحمي", "مظلم"],
    primary: "#0f172a",
    secondary: "#0284c7",
    accent: "#f59e0b",
    canvasLight: "#f1f5f9",
    canvasDark: "#020617",
    surfaceLight: "#ffffff",
    surfaceDark: "#0f172a",
    sidebarLight: "#e2e8f0",
    sidebarDark: "#0b1120",
    btnBg: "#0284c7",
    btnText: "#ffffff",
    iconColor: "#38bdf8",
  },
  {
    id: "violet_indigo",
    nameAr: "البنفسجي والنيلي الحديث",
    keywords: ["بنفسجي", "نيلي", "موف"],
    primary: "#2e1065",
    secondary: "#6d28d9",
    accent: "#a78bfa",
    canvasLight: "#f5f3ff",
    canvasDark: "#13072b",
    surfaceLight: "#ffffff",
    surfaceDark: "#1e0d42",
    sidebarLight: "#ede9fe",
    sidebarDark: "#180a35",
    btnBg: "#6d28d9",
    btnText: "#ffffff",
    iconColor: "#7c3aed",
  },
  {
    id: "sand_bronze",
    nameAr: "الرملي والبرونزي الدافئ",
    keywords: ["برتقالي", "برونز", "رملي", "بني", "دافئ"],
    primary: "#3f2414",
    secondary: "#b45309",
    accent: "#f59e0b",
    canvasLight: "#fdf8f3",
    canvasDark: "#1b1008",
    surfaceLight: "#ffffff",
    surfaceDark: "#2a190d",
    sidebarLight: "#f7ede2",
    sidebarDark: "#22140a",
    btnBg: "#b45309",
    btnText: "#ffffff",
    iconColor: "#d97706",
  },
];

const SECTION_PRIORITY_KEYWORDS: Array<{ key: string; labelAr: string; keywords: string[] }> = [
  { key: "incidents", labelAr: "البلاغات والحوادث", keywords: ["البلاغات", "بلاغات", "الحوادث", "حوادث"] },
  { key: "attendance", labelAr: "الحضور والانصراف", keywords: ["الحضور", "البصمة", "حضور"] },
  { key: "violations", labelAr: "المخالفات", keywords: ["المخالفات", "مخالفات"] },
  { key: "site_handover", labelAr: "استلام وتسليم الموقع", keywords: ["تسليم", "استلام", "الموقع"] },
  { key: "equipment", labelAr: "معدات السلامة", keywords: ["المعدات", "السلامة", "معدات"] },
  { key: "employees", labelAr: "إدارة الموظفين", keywords: ["الموظفين", "الأفراد", "موظفين"] },
  { key: "radar", labelAr: "الرادار والورديات", keywords: ["الرادار", "رادار", "الكاميرا"] },
  { key: "circulars", labelAr: "التعاميم الرسمية", keywords: ["التعاميم", "تعميم"] },
  { key: "reports", labelAr: "التقارير والإحصائيات", keywords: ["التقارير", "الإحصائيات", "تقارير"] },
  { key: "shifts", labelAr: "الورديات والجدول", keywords: ["الورديات", "الجدول"] },
];

export function generateLocalBrandedSvgArt(options: {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  titleAr?: string;
}): string {
  const { primaryColor, secondaryColor, accentColor } = options;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 680">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${primaryColor}"/>
      <stop offset="55%" stop-color="${secondaryColor}"/>
      <stop offset="100%" stop-color="${primaryColor}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="48%">
      <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="${primaryColor}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="680" fill="url(#bg)"/>
  <rect width="1200" height="680" fill="url(#glow)"/>
  <g stroke="${accentColor}" stroke-opacity="0.16" fill="none" stroke-width="1.5">
    <circle cx="600" cy="340" r="140"/>
    <circle cx="600" cy="340" r="230"/>
    <circle cx="600" cy="340" r="320"/>
    <path d="M0 540 Q300 470 600 540 T1200 540" stroke-width="2.5" stroke-opacity="0.24"/>
    <path d="M0 580 Q320 520 640 580 T1200 580" stroke-width="2" stroke-opacity="0.18"/>
  </g>
  <g transform="translate(532, 232)" fill="none" stroke="${accentColor}" stroke-width="3">
    <path d="M68 8 L124 32 V78 C124 118 98 148 68 162 C38 148 12 118 12 78 V32 Z" fill="${primaryColor}" fill-opacity="0.55"/>
    <path d="M46 84 L62 100 L94 64" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf-8").toString("base64")}`;
}

function normalizeArabicText(input: string): string {
  return String(input || "")
    .trim()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

function inferIconForSectionTitle(title: string): DynamicModuleIcon {
  const n = normalizeArabicText(title);
  if (/صيانه|اعطال|فني|كهرباء/.test(n)) return "Wrench";
  if (/امن|حراسه|طوارئ|سلامه|حمايه/.test(n)) return "Shield";
  if (/بلاغ|تنبيه|اشعار|انذار/.test(n)) return "AlertTriangle";
  if (/تقرير|احصاء|مؤشر|جوده|اداء/.test(n)) return "ClipboardList";
  if (/تدريب|مستند|ملف|سياسات|ارشيف/.test(n)) return "FileText";
  if (/موظف|فريق|موارد|شؤون/.test(n)) return "Users";
  if (/موقع|مبني|فرع|مركبه|بوابه/.test(n)) return "Briefcase";
  if (/فحص|جوله|تفتيش|مهام/.test(n)) return "CheckSquare";
  if (/رسائل|تواصل|دعم/.test(n)) return "Paperclip";
  return "Layers";
}

function extractRequestedSectionName(rawPrompt: string): string | null {
  const cleaned = rawPrompt.trim();
  // Patterns: "باسم الصيانة", "قسم جديد الصيانة", "قسم الصيانة", "إدارة الجودة"
  const patterns = [
    /(?:باسم|بعنوان)\s+[«"']?([^\n»"'،,.]{2,60})[»"']?/i,
    /(?:انشئ|أنشئ|اضف|أضف|اعمل|سوي|انشاء|إنشاء)\s+(?:قسم(?:اً|ا)?|ادار[ةه]|إدار[ةه])\s+(?:جديد(?:اً|ا|ة|ه)?\s+)?(?:باسم\s+)?[«"']?([^\n»"'،,.]{2,60})[»"']?/i,
  ];
  for (const rx of patterns) {
    const m = cleaned.match(rx);
    if (m && m[1]) {
      const candidate = m[1]
        .split(/\s+(?:و(?:اجعل|أضف|اضف|غير|غيّر|صمم|حسّن|حسن|عدل|عدّل|رتب|رتّب|فعّل|فعل|ارفع|انشئ|أنشئ)|ثم\s+)/i)[0]
        .replace(/^(?:باسم|بعنوان|جديد|جديدة|جديداً|للموظفين|للمدير)\s+/g, "")
        .replace(/\s+(?:للموظفين|للمدير|في التطبيق|بالكامل)$/g, "")
        .trim();
      if (candidate.length >= 2) return candidate.slice(0, 40);
    }
  }
  return null;
}

export function buildLocalArabicDesignProposal(params: {
  prompt: string;
  currentEmployeeDesign: AppDesignConfig;
  currentManagerDesign: AppDesignConfig;
  currentOwnerTheme: OwnerCenterThemeConfig;
  currentWelcomeScreen: UltimateWelcomeScreenConfig;
}): UltimateStudioAiProposal {
  const {
    prompt,
    currentEmployeeDesign,
    currentManagerDesign,
    currentOwnerTheme,
    currentWelcomeScreen,
  } = params;

  const rawPrompt = String(prompt || "").trim();
  const norm = normalizeArabicText(rawPrompt).toLowerCase();

  // 1. Detect target apps
  const mentionsEmployee = /موظف|الموظفين|ميداني|الجوال|جوال|موبايل|هاتف/.test(norm);
  const mentionsManager = /مدير|المدير|الاداره|الإداره|قياد/.test(norm);
  const mentionsOwner = /المالك|مركز المالك/.test(norm);
  const targetApps: Array<"employee" | "manager" | "owner"> = [];
  if (mentionsEmployee) targetApps.push("employee");
  if (mentionsManager) targetApps.push("manager");
  if (mentionsOwner) targetApps.push("owner");
  if (targetApps.length === 0) {
    targetApps.push("employee", "manager");
  }

  const changes: UltimateStudioAiProposedChange[] = [];
  const employeePatch: Partial<AppDesignConfig> = {};
  const managerPatch: Partial<AppDesignConfig> = {};
  const ownerPatch: Partial<OwnerCenterThemeConfig> = {};
  const welcomePatch: Partial<UltimateWelcomeScreenConfig> = {};
  let proposedNewSection: UltimateStudioAiProposedSection | null = null;

  const applyDesignPatchToTargets = (patch: Partial<AppDesignConfig>) => {
    if (targetApps.includes("employee")) Object.assign(employeePatch, patch);
    if (targetApps.includes("manager")) Object.assign(managerPatch, patch);
  };

  // 2. Detect explicit Arabic Color Palette
  let matchedPalette: ArabicPaletteSpec | null = null;
  for (const palette of ARABIC_PALETTES) {
    if (palette.keywords.some((kw) => norm.includes(normalizeArabicText(kw).toLowerCase()))) {
      matchedPalette = palette;
      break;
    }
  }

  // 3. Detect full interface / mobile redesign requests
  const wantsFullMobileOrEmployeeRedesign =
    /واجهه.*جديد|تصميم.*جديد|صمم.*واجهه|انشئ واجهه|تحديث شامل|جديده بالكامل|احترافيه/.test(norm);
  const wantsMobileOptimization = /جوال|موبايل|هاتف/.test(norm);

  if (wantsFullMobileOrEmployeeRedesign && !matchedPalette) {
    matchedPalette = wantsMobileOptimization ? ARABIC_PALETTES[0] : ARABIC_PALETTES[1];
  }

  if (matchedPalette) {
    const colorPatch: Partial<AppDesignConfig> = {
      presetName: matchedPalette.nameAr,
      primaryColor: matchedPalette.primary,
      secondaryColor: matchedPalette.secondary,
      accentColor: matchedPalette.accent,
      canvasBgLight: matchedPalette.canvasLight,
      canvasBgDark: matchedPalette.canvasDark,
      surfaceBgLight: matchedPalette.surfaceLight,
      surfaceBgDark: matchedPalette.surfaceDark,
      sidebarBgLight: matchedPalette.sidebarLight,
      sidebarBgDark: matchedPalette.sidebarDark,
      buttonBgColor: matchedPalette.btnBg,
      buttonTextColor: matchedPalette.btnText,
      iconColor: matchedPalette.iconColor,
      backgroundStyle: "soft_gradient",
    };
    applyDesignPatchToTargets(colorPatch);
    if (targetApps.includes("owner")) {
      ownerPatch.primaryColor = matchedPalette.primary;
      ownerPatch.secondaryColor = matchedPalette.secondary;
      ownerPatch.accentColor = matchedPalette.accent;
      ownerPatch.canvasBgLight = matchedPalette.canvasLight;
      ownerPatch.canvasBgDark = matchedPalette.canvasDark;
    }
    changes.push({
      id: `chg-palette-${Date.now()}`,
      category: "colors",
      targetLabel: targetApps
        .map((t) => (t === "employee" ? "تطبيق الموظفين" : t === "manager" ? "تطبيق المدير" : "مركز المالك"))
        .join(" + "),
      title: `تطبيق لوحة ألوان «${matchedPalette.nameAr}»`,
      beforeValue: `${currentEmployeeDesign.primaryColor} / ${currentEmployeeDesign.secondaryColor}`,
      afterValue: `${matchedPalette.primary} / ${matchedPalette.secondary} / ${matchedPalette.accent}`,
    });
  }

  if (wantsFullMobileOrEmployeeRedesign || wantsMobileOptimization) {
    const layoutPatch: Partial<AppDesignConfig> = {
      fontFamily: wantsMobileOptimization ? "Cairo" : "Tajawal",
      buttonRadius: "lg",
      buttonStyle: "gradient",
      iconStyle: "duotone",
      sidebarStyle: "compact_cards",
      headingWeight: "black",
      backgroundStyle: "soft_gradient",
      features: {
        ...(currentEmployeeDesign.features || {
          enableQuickActionsBar: true,
          enableThemeSwitcher: true,
          enableMobilePreviewToggle: true,
          enableNotificationsBell: true,
          enableAiAssistant: true,
          enableBiometricLogin: true,
          compactCardsMode: false,
          hideFooter: false,
          appNoticeBannerEnabled: false,
          appNoticeBannerTitle: "",
          appNoticeBannerMessage: "",
          appNoticeBannerTone: "info" as const,
          customFeatures: [],
        }),
        enableQuickActionsBar: true,
        compactCardsMode: wantsMobileOptimization,
      },
    };
    applyDesignPatchToTargets(layoutPatch);
    changes.push({
      id: `chg-layout-${Date.now()}`,
      category: "layout",
      targetLabel: wantsMobileOptimization ? "تطبيق الموظفين (واجهة الجوال)" : "الواجهة الرئيسية",
      title: wantsMobileOptimization
        ? "إعادة تصميم شاشة الجوال ببطاقات مضغوطة وأزرار متدرجة وشريط سفلي سريع"
        : "ترقية تصميم الواجهة بالكامل بخط عربي حديث وبطاقات بارزة وأزرار متدرجة",
      beforeValue: `خط ${currentEmployeeDesign.fontFamily} • أزرار ${currentEmployeeDesign.buttonStyle}`,
      afterValue: `خط ${layoutPatch.fontFamily} • أزرار متدرجة بحواف مرنة • بطاقات احترافية`,
    });
  }

  // 4. Detect Welcome / Splash Screen instructions
  const wantsWelcome =
    /ترحيب|شاشه بدايه|شاشه دخول|صوره ترحيبيه|رساله ترحيب/.test(norm);
  if (wantsWelcome) {
    const durationMatch = norm.match(/(\d+)\s*(?:ثاني|ثوان|sec)/);
    const parsedDuration = durationMatch
      ? Math.min(15, Math.max(2, Number(durationMatch[1])))
      : Math.max(3, currentWelcomeScreen.durationSeconds || 4);
    const pal = matchedPalette || ARABIC_PALETTES[0];
    const generatedHeroArt = generateLocalBrandedSvgArt({
      primaryColor: pal.primary,
      secondaryColor: pal.secondary,
      accentColor: pal.accent,
    });

    welcomePatch.enabled = true;
    welcomePatch.durationSeconds = parsedDuration;
    welcomePatch.animationPreset = "zoom_glow";
    welcomePatch.backgroundImageUrl = generatedHeroArt;
    welcomePatch.primaryColor = pal.primary;
    welcomePatch.accentColor = pal.accent;
    welcomePatch.title = currentWelcomeScreen.title || "مرحباً بك في منظومة رَصِين";
    welcomePatch.personalMessage =
      currentWelcomeScreen.personalMessage ||
      "نتمنى لك يوماً عملياً آمناً ومثمراً — جميع أدوات المتابعة والبلاغات جاهزة لخدمتك.";

    changes.push({
      id: `chg-welcome-${Date.now()}`,
      category: "welcome",
      targetLabel: "شاشة الترحيب والدخول",
      title: "تفعيل شاشة الترحيب وتوليد خلفية بصرية احترافية مجانية محلياً",
      beforeValue: currentWelcomeScreen.enabled
        ? `مفعّلة (${currentWelcomeScreen.durationSeconds} ثوانٍ)`
        : "معطّلة حالياً",
      afterValue: `مفعّلة مع خلفية مخصصة وحركة بصرية (${parsedDuration} ثوانٍ)`,
    });
  }

  // 5. Detect Section Creation ("أنشئ قسماً جديداً باسم ...")
  const wantsNewSection =
    /انشئ قسم|أنشئ قسم|اضف قسم|أضف قسم|قسم جديد|اداره جديده|إداره جديده/.test(norm);
  if (wantsNewSection) {
    const sectionName = extractRequestedSectionName(rawPrompt) || "قسم الصيانة والتشغيل";
    const pal = matchedPalette || ARABIC_PALETTES[0];
    const targetForSection: "both" | "employee" | "manager" =
      mentionsEmployee && !mentionsManager
        ? "employee"
        : mentionsManager && !mentionsEmployee
        ? "manager"
        : "both";
    const icon = inferIconForSectionTitle(sectionName);

    proposedNewSection = {
      title: sectionName,
      description: `قسم ${sectionName} المُنشأ عبر استديو رَصِين الشامل لإدارة الطلبات والمتابعة الميدانية والتقارير.`,
      icon,
      accentColor: pal.secondary,
      targetApps: targetForSection,
      placement: "operations",
      enableNotifications: true,
      enableApprovals: true,
      enableReports: true,
      fields: [
        {
          key: "subject",
          label: "عنوان الطلب / البلاغ",
          type: "text",
          required: true,
          placeholder: `أدخل تفاصيل ${sectionName}`,
        },
        {
          key: "location",
          label: "الموقع / الدور",
          type: "text",
          required: true,
          placeholder: "مثال: الدور الأرضي - البوابة الشمالية",
        },
        {
          key: "priority",
          label: "مستوى الأولوية",
          type: "select",
          required: true,
          options: ["عادي", "متوسط", "عاجل", "طارئ"],
        },
        {
          key: "details",
          label: "الوصف التفصيلي والملاحظات",
          type: "textarea",
          required: true,
          placeholder: "اشرح الحالة أو المتطلبات بوضوح...",
        },
        {
          key: "attachment",
          label: "إرفاق صورة أو مستند",
          type: "image",
          required: false,
        },
      ],
      subSections: [
        {
          id: `sub-${Date.now()}-1`,
          title: `طلبات ${sectionName} الجديدة`,
          description: "استقبال وتصنيف الطلبات الواردة فورياً",
          targetRole: "both",
          enabled: true,
        },
        {
          id: `sub-${Date.now()}-2`,
          title: `تقارير ومتابعة ${sectionName}`,
          description: "متابعة نسب الإنجاز وسجل الاعتمادات",
          targetRole: "manager",
          enabled: true,
        },
      ],
    };

    changes.push({
      id: `chg-sec-create-${Date.now()}`,
      category: "section_create",
      targetLabel:
        targetForSection === "both"
          ? "تطبيق الموظفين + تطبيق المدير"
          : targetForSection === "employee"
          ? "تطبيق الموظفين"
          : "تطبيق المدير",
      title: `إنشاء قسم ذكي جديد باسم «${sectionName}» مع نموذج طلبات وربط بالإشعارات`,
      beforeValue: "غير موجود ضمن الأقسام المخصصة",
      afterValue: `قسم «${sectionName}» (5 حقول + قسمان فرعيان + إشعارات وتقارير)`,
    });
  }

  // 6. Detect Section Reordering ("اجعل قسم البلاغات في أعلى الصفحة")
  const wantsMoveTop =
    /في اعلي|في الاعلي|اعلي الصفحه|اول قسم|في المقدمه|رتب الاقسام|ترتيب الاقسام/.test(norm);
  if (wantsMoveTop) {
    const matchedSection = SECTION_PRIORITY_KEYWORDS.find((sec) =>
      sec.keywords.some((kw) => norm.includes(normalizeArabicText(kw).toLowerCase()))
    );
    const chosenKey = matchedSection?.key || "incidents";
    const chosenLabel = matchedSection?.labelAr || "البلاغات والحوادث";

    const promoteInOrder = (list: string[] | undefined, key: string) => {
      const base = Array.isArray(list) ? list.filter((k) => k !== key) : [];
      return [key, ...base];
    };

    const promoteDashboard = (list: string[] | undefined) => {
      const base = Array.isArray(list) && list.length > 0
        ? list
        : ["hero", "kpis", "sites", "alerts", "quick_actions"];
      if (chosenKey === "incidents" || chosenKey === "violations") {
        return ["alerts", ...base.filter((x) => x !== "alerts")];
      }
      if (chosenKey === "site_handover" || chosenKey === "radar") {
        return ["sites", ...base.filter((x) => x !== "sites")];
      }
      return ["kpis", ...base.filter((x) => x !== "kpis")];
    };

    if (targetApps.includes("employee")) {
      employeePatch.viewOrder = promoteInOrder(currentEmployeeDesign.viewOrder, chosenKey);
      employeePatch.bottomNavTabs = promoteInOrder(currentEmployeeDesign.bottomNavTabs, chosenKey).slice(0, 5);
      employeePatch.dashboardSectionOrder = promoteDashboard(currentEmployeeDesign.dashboardSectionOrder);
    }
    if (targetApps.includes("manager")) {
      managerPatch.viewOrder = promoteInOrder(currentManagerDesign.viewOrder, chosenKey);
      managerPatch.bottomNavTabs = promoteInOrder(currentManagerDesign.bottomNavTabs, chosenKey).slice(0, 5);
      managerPatch.dashboardSectionOrder = promoteDashboard(currentManagerDesign.dashboardSectionOrder);
    }

    changes.push({
      id: `chg-order-${Date.now()}`,
      category: "section_order",
      targetLabel: "ترتيب الصفحة الرئيسية والقوائم",
      title: `تثبيت قسم «${chosenLabel}» في أعلى القائمة والشريط السريع`,
      beforeValue: `الترتيب السابق (${(currentEmployeeDesign.viewOrder || []).slice(0, 3).join(" ← ")})`,
      afterValue: `«${chosenLabel}» في المرتبة #1 في القائمة الرئيسية وشريط الوصول السريع`,
    });
  }

  // 7. Detect Icons & Visual Polish ("صمم لي أيقونات جديدة", "حسّن شكل جميع الأقسام")
  const wantsNewIcons = /ايقون|أيقون|شعار|رموز/.test(norm);
  const wantsPolishAll = /حسن شكل|حسّن شكل|تطوير الشكل|تجميل|اقسام|الاقسام/.test(norm);

  if (wantsNewIcons) {
    const nextIconStyle =
      currentEmployeeDesign.iconStyle === "duotone" ? "badge_rounded" : "duotone";
    applyDesignPatchToTargets({
      iconStyle: nextIconStyle,
      logoPreset: "shield",
    });
    changes.push({
      id: `chg-icons-${Date.now()}`,
      category: "icons",
      targetLabel: "مكتبة الأيقونات والشارات",
      title: "ترقية نمط الأيقونات وتحديث الدرع الرسمي بأسلوب حديث متناسق",
      beforeValue: `نمط ${currentEmployeeDesign.iconStyle}`,
      afterValue: `نمط ${nextIconStyle === "badge_rounded" ? "شارات مستديرة بارزة (Badge)" : "ثنائي اللون (Duotone)"} + درع حديث`,
    });
  }

  if (wantsPolishAll && changes.length === 0) {
    applyDesignPatchToTargets({
      backgroundStyle: "soft_gradient",
      buttonStyle: "gradient",
      buttonRadius: "lg",
      sidebarStyle: "compact_cards",
      iconStyle: "duotone",
      headingWeight: "black",
    });
    ownerPatch.cardStyle = "elevated";
    ownerPatch.buttonRadius = "lg";
    changes.push({
      id: `chg-polish-${Date.now()}`,
      category: "layout",
      targetLabel: "جميع أقسام التطبيق",
      title: "تحسين شامل للبطاقات والتباين البصري وتناسق الأزرار والخلفيات",
      beforeValue: `خلفية ${currentEmployeeDesign.backgroundStyle} • أزرار ${currentEmployeeDesign.buttonStyle}`,
      afterValue: "خلفية بتدرج ناعم • بطاقات مرتفعة • أزرار متدرجة بحواف عصرية • عناوين واضحة",
    });
  }

  // 8. Typography / Dark Mode tweaks
  if (/خط كبير|تكبير الخط|اكبر/.test(norm)) {
    applyDesignPatchToTargets({ fontScale: "large" });
    ownerPatch.fontScale = "large";
    changes.push({
      id: `chg-font-scale-${Date.now()}`,
      category: "typography",
      targetLabel: "حجم الخطوط",
      title: "تكبير حجم الخطوط لرفع وضوح القراءة",
      beforeValue: currentEmployeeDesign.fontScale || "normal",
      afterValue: "كبير وواضح (Large)",
    });
  }
  if (/دائري|دائريه/.test(norm)) {
    applyDesignPatchToTargets({ buttonRadius: "full" });
    ownerPatch.buttonRadius = "full";
    changes.push({
      id: `chg-btn-radius-${Date.now()}`,
      category: "layout",
      targetLabel: "شكل الأزرار",
      title: "تحويل الأزرار إلى حواف دائرية ناعمة",
      beforeValue: currentEmployeeDesign.buttonRadius,
      afterValue: "دائري كامل (Full)",
    });
  }
  if (/وضع ليلي|داكن افتراضي|ليلي افتراضي/.test(norm)) {
    applyDesignPatchToTargets({ defaultThemeMode: "dark" });
    changes.push({
      id: `chg-theme-dark-${Date.now()}`,
      category: "colors",
      targetLabel: "نمط الإضاءة الافتراضي",
      title: "تفعيل الوضع الليلي كنمط افتراضي للتطبيق",
      beforeValue: currentEmployeeDesign.defaultThemeMode || "system",
      afterValue: "الوضع الليلي (Dark)",
    });
  }

  // Fallback intelligent polish proposal if prompt was generic Arabic
  if (changes.length === 0) {
    const pal = ARABIC_PALETTES[0];
    applyDesignPatchToTargets({
      presetName: pal.nameAr,
      primaryColor: pal.primary,
      secondaryColor: pal.secondary,
      accentColor: pal.accent,
      buttonStyle: "gradient",
      buttonRadius: "lg",
      backgroundStyle: "soft_gradient",
      iconStyle: "duotone",
    });
    changes.push({
      id: `chg-smart-${Date.now()}`,
      category: "layout",
      targetLabel: "تطبيق الموظفين وتطبيق المدير",
      title: `اقتراح تحسين بصري متكامل بناءً على أمرك: «${rawPrompt.slice(0, 60)}»`,
      beforeValue: `التصميم الحالي (${currentEmployeeDesign.presetName || currentEmployeeDesign.primaryColor})`,
      afterValue: "تحديث الألوان والأزرار والبطاقات بواجهة تنفيذية عصرية متماسكة",
    });
  }

  const summaryAr = `تم تحليل أمرك بالمحرك العربي المحلي المجاني وتجهيز ${changes.length} تعديل مقترح للمعاينة قبل الاعتماد والنشر.`;

  return {
    id: `aip-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    prompt: rawPrompt,
    createdAt: new Date().toISOString(),
    engineLabel: "محرك رَصِين العربي المحلي (مجاني 100% — بدون API مدفوع)",
    summaryAr,
    targetApps,
    changes,
    employeeDesignPatch: Object.keys(employeePatch).length > 0 ? employeePatch : undefined,
    managerDesignPatch: Object.keys(managerPatch).length > 0 ? managerPatch : undefined,
    ownerThemePatch: Object.keys(ownerPatch).length > 0 ? ownerPatch : undefined,
    welcomeScreenPatch: Object.keys(welcomePatch).length > 0 ? welcomePatch : undefined,
    proposedNewSection,
    status: "pending",
  };
}
