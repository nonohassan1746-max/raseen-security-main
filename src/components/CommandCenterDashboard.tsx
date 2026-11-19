import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Crown,
  ExternalLink,
  FileClock,
  FileText,
  Fingerprint,
  FireExtinguisher,
  Headphones,
  Lock,
  LogIn,
  MapPin,
  MessageSquare,
  Moon,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunset,
  Timer,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Zap,
} from "lucide-react";
import { ExecutiveTab } from "./ExecutiveSidebar";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useEmployeeChat } from "../context/EmployeeChatContext";
import { canAccessTab } from "../utils/permissions";
import { useSyncRefresh } from "../utils/syncBus";
import { isApiRateLimited } from "../utils/fetchSessionInterceptor";
import {
  BranchLocation,
  LiveTrackingEmployeeItem,
  SecurityPost,
  Shift,
  SiteHandoverCycleItem,
  SiteHandoverDailyReport,
  SiteHandoverRecord,
} from "../types";

interface CommandCenterDashboardProps {
  onNavigate: (tab: ExecutiveTab) => void;
  onOpenAlertDetails?: (alertId: string) => void;
}

interface AttendanceSummaryState {
  totalForce: number;
  totalScheduledToday: number;
  presentToday: number;
  onTimeCount: number;
  lateCount: number;
  absentCount: number;
  attendanceRate: number;
}

interface UnifiedAlertRow {
  id: string;
  tag: string;
  tagStyle: string;
  title: string;
  subtitle?: string;
  time: string;
  icon: React.ElementType;
  iconBg: string;
  targetTab: ExecutiveTab;
}

const SITE_THUMBNAILS = [
  "/assets/building_banner_pure.png",
  "/assets/building_banner_hd.png",
  "/assets/building_banner_pure.png",
];

function getShiftIcon(shiftName: string, startTime: string) {
  const lower = shiftName.toLowerCase();
  const hour = Number((startTime || "07:00").split(":")[0]);
  if (lower.includes("ليل") || hour >= 20 || hour < 5) {
    return { Icon: Moon, color: "text-cyan-500 dark:text-cyan-300", bg: "bg-cyan-50 dark:bg-cyan-950/60" };
  }
  if (lower.includes("مساء") || lower.includes("مسائ") || hour >= 13) {
    return { Icon: Sunset, color: "text-amber-500 dark:text-amber-300", bg: "bg-amber-50 dark:bg-amber-950/50" };
  }
  return { Icon: Sun, color: "text-amber-500 dark:text-yellow-300", bg: "bg-amber-50 dark:bg-amber-950/50" };
}

export const CommandCenterDashboard: React.FC<CommandCenterDashboardProps> = ({
  onNavigate,
}) => {
  const {
    user,
    pendingRegistration,
    openAuthModal,
    checkPendingRegistrationStatus,
  } = useAuth();
  const { branding, activeAppDesign, sharedSettings } = useSettings();
  const { summary: chatSummary, chatEnabled, isOpen: chatIsOpen, unreadCount: chatUnreadCount } =
    useEmployeeChat();
  const isApprovedActiveUser = Boolean(user && user.status === "active" && !user.isArchived);
  const isManager = isApprovedActiveUser && user?.role === "manager";
  const effectiveDesign = user?.role === "owner" ? null : activeAppDesign;

  const [loading, setLoading] = useState<boolean>(false);
  const [checkingPending, setCheckingPending] = useState<boolean>(false);
  const [pendingStatusNotice, setPendingStatusNotice] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>("");

  // Site Handover Direct Camera States
  const [siteHandovers, setSiteHandovers] = useState<SiteHandoverRecord[]>([]);
  const [siteReport, setSiteReport] = useState<SiteHandoverDailyReport | null>(null);
  const [siteDelayedAlerts, setSiteDelayedAlerts] = useState<SiteHandoverCycleItem[]>([]);

  // Real System Data States
  const [attendanceStats, setAttendanceStats] = useState<AttendanceSummaryState>({
    totalForce: 0,
    totalScheduledToday: 0,
    presentToday: 0,
    onTimeCount: 0,
    lateCount: 0,
    absentCount: 0,
    attendanceRate: 0,
  });

  const [activeBranch, setActiveBranch] = useState<BranchLocation>({
    id: "branch-jeddah-hq",
    name: "المقر الرئيسي للمنشأة",
    code: "HQ-01",
    district: "حي الأندلس، جدة",
    city: "جدة",
    lat: 21.5433,
    lng: 39.1728,
    radiusMeters: 50,
  });
  const [securityPosts, setSecurityPosts] = useState<SecurityPost[]>([]);
  const [liveEmployees, setLiveEmployees] = useState<LiveTrackingEmployeeItem[]>([]);
  const [sseConnected, setSseConnected] = useState<boolean>(false);

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [shiftCoveragePercent, setShiftCoveragePercent] = useState<number>(0);
  const [scheduledEmployeesCount, setScheduledEmployeesCount] = useState<number>(0);

  const [incidentsList, setIncidentsList] = useState<any[]>([]);
  const [risksList, setRisksList] = useState<any[]>([]);
  const [inspectionsList, setInspectionsList] = useState<any[]>([]);
  const [violationsCount, setViolationsCount] = useState<number>(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);
  const [latestPendingLeave, setLatestPendingLeave] = useState<any | null>(null);
  const [pendingFingerprintCount, setPendingFingerprintCount] = useState<number>(0);
  const [latestPendingFingerprint, setLatestPendingFingerprint] = useState<any | null>(null);
  const [pendingExitAlerts, setPendingExitAlerts] = useState<any[]>([]);
  const [tasksStats, setTasksStats] = useState<{
    total: number;
    approvedCount: number;
    completionPercent: number;
  }>({ total: 0, approvedCount: 0, completionPercent: 0 });
  const [trainingPassRate, setTrainingPassRate] = useState<number | null>(null);
  const [extinguishersCount, setExtinguishersCount] = useState<number>(0);

  const authHeaders = useMemo(
    () => ({
      "x-user-role": user?.role || "",
      "x-user-id": user?.id || "",
    }),
    [user?.id, user?.role]
  );

  const safeNavigate = useCallback(
    (tab: ExecutiveTab, fallback?: ExecutiveTab) => {
      if (canAccessTab(user, tab)) {
        onNavigate(tab);
      } else if (fallback && canAccessTab(user, fallback)) {
        onNavigate(fallback);
      }
    },
    [user, onNavigate]
  );

  const loadInFlightRef = React.useRef<boolean>(false);
  const lastLoadedAtRef = React.useRef<number>(0);

  const loadDashboardData = useCallback(async (silent = false) => {
    if (!user?.id || user.status !== "active" || user.isArchived) return;
    if (loadInFlightRef.current) return;
    if (silent && (isApiRateLimited() || Date.now() - lastLoadedAtRef.current < 2500)) {
      return;
    }
    loadInFlightRef.current = true;
    lastLoadedAtRef.current = Date.now();
    if (!silent) setLoading(true);
    try {
      const [
        attRes,
        empRes,
        trackingRes,
        shiftsRes,
        controlRes,
        incRes,
        riskRes,
        inspRes,
        vioRes,
        permRes,
        fpRes,
        exitRes,
        trainRes,
        extRes,
        siteHoRes,
      ] = await Promise.all([
        fetch("/api/attendance", { headers: authHeaders }).catch(() => null),
        fetch("/api/employees", { headers: authHeaders }).catch(() => null),
        fetch("/api/radar/live-tracking", { headers: authHeaders }).catch(() => null),
        fetch("/api/shifts", { headers: authHeaders }).catch(() => null),
        fetch("/api/control-center/dashboard", { headers: authHeaders }).catch(() => null),
        fetch("/api/incidents", { headers: authHeaders }).catch(() => null),
        fetch("/api/risks", { headers: authHeaders }).catch(() => null),
        fetch("/api/inspections", { headers: authHeaders }).catch(() => null),
        fetch(
          `/api/violations?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
          { headers: authHeaders }
        ).catch(() => null),
        fetch(`/api/permissions?userId=${encodeURIComponent(user.id)}`, {
          headers: authHeaders,
        }).catch(() => null),
        fetch(`/api/fingerprint-corrections?userId=${encodeURIComponent(user.id)}`, {
          headers: authHeaders,
        }).catch(() => null),
        fetch(
          `/api/radar/exit-alerts?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
          { headers: authHeaders }
        ).catch(() => null),
        fetch(
          `/api/fire-training/summary?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
          { headers: authHeaders }
        ).catch(() => null),
        fetch("/api/fire-extinguishers", { headers: authHeaders }).catch(() => null),
        fetch(
          `/api/site-handovers?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
          { headers: authHeaders }
        ).catch(() => null),
      ]);

      const [
        attData,
        empData,
        trackingData,
        shiftsData,
        controlData,
        incData,
        riskData,
        inspData,
        vioData,
        permData,
        fpData,
        exitData,
        trainData,
        extData,
        siteHoData,
      ] = await Promise.all([
        attRes?.ok ? attRes.json() : null,
        empRes?.ok ? empRes.json() : null,
        trackingRes?.ok ? trackingRes.json() : null,
        shiftsRes?.ok ? shiftsRes.json() : null,
        controlRes?.ok ? controlRes.json() : null,
        incRes?.ok ? incRes.json() : null,
        riskRes?.ok ? riskRes.json() : null,
        inspRes?.ok ? inspRes.json() : null,
        vioRes?.ok ? vioRes.json() : null,
        permRes?.ok ? permRes.json() : null,
        fpRes?.ok ? fpRes.json() : null,
        exitRes?.ok ? exitRes.json() : null,
        trainRes?.ok ? trainRes.json() : null,
        extRes?.ok ? extRes.json() : null,
        siteHoRes?.ok ? siteHoRes.json() : null,
      ]);

      if (siteHoData) {
        setSiteHandovers(Array.isArray(siteHoData.handovers) ? siteHoData.handovers : []);
        setSiteReport(siteHoData.dailyReport || null);
        setSiteDelayedAlerts(
          Array.isArray(siteHoData.delayedAlerts) ? siteHoData.delayedAlerts : []
        );
      }

      // Employees & Attendance
      const activeEmployees = Array.isArray(empData?.employees)
        ? empData.employees.filter((e: any) => e.role !== "manager" && !e.isArchived && e.status === "active")
        : [];
      if (attData?.stats) {
        setAttendanceStats({
          totalForce: Number(attData.stats.totalForce ?? activeEmployees.length),
          totalScheduledToday: Number(attData.stats.totalScheduledToday ?? 0),
          presentToday: Number(attData.stats.presentToday ?? 0),
          onTimeCount: Number(attData.stats.onTimeCount ?? 0),
          lateCount: Number(attData.stats.lateCount ?? 0),
          absentCount: Number(attData.stats.absentCount ?? 0),
          attendanceRate: Number(attData.stats.attendanceRate ?? 0),
        });
      } else {
        setAttendanceStats((prev) => ({ ...prev, totalForce: activeEmployees.length }));
      }

      // Live Radar Tracking & Security Posts
      if (trackingData?.branch) {
        setActiveBranch(trackingData.branch);
      }
      if (Array.isArray(trackingData?.securityPosts)) {
        setSecurityPosts(trackingData.securityPosts);
      }
      if (Array.isArray(trackingData?.employees)) {
        setLiveEmployees(trackingData.employees);
      }

      // Shifts & Coverage
      if (Array.isArray(shiftsData?.shifts)) {
        setShifts(shiftsData.shifts);
      }
      if (controlData?.liveBoard?.shifts) {
        setShiftCoveragePercent(Number(controlData.liveBoard.shifts.coveragePercent ?? 0));
        setScheduledEmployeesCount(Number(controlData.liveBoard.shifts.scheduledEmployeesCount ?? 0));
      }
      if (controlData?.liveBoard?.tasks) {
        setTasksStats({
          total: Number(controlData.liveBoard.tasks.total ?? 0),
          approvedCount: Number(controlData.liveBoard.tasks.approvedCount ?? 0),
          completionPercent: Number(controlData.liveBoard.tasks.completionPercent ?? 0),
        });
      }

      // Incidents, Risks, Inspections, Violations
      if (Array.isArray(incData?.incidents)) {
        setIncidentsList(incData.incidents);
      }
      if (Array.isArray(riskData?.risks)) {
        setRisksList(riskData.risks);
      }
      if (Array.isArray(inspData?.inspections)) {
        setInspectionsList(inspData.inspections);
      }
      if (Array.isArray(vioData?.violations)) {
        setViolationsCount(vioData.violations.length);
      }

      // Pending Leave & Fingerprint Correction Requests
      if (Array.isArray(permData?.permissions)) {
        const pending = permData.permissions.filter((p: any) => p.status === "pending");
        setPendingLeaveCount(Number(permData.summary?.pending ?? pending.length));
        setLatestPendingLeave(pending[0] || null);
      }
      if (Array.isArray(fpData?.requests)) {
        const pending = fpData.requests.filter((r: any) => r.status === "pending");
        setPendingFingerprintCount(Number(fpData.summary?.pending ?? pending.length));
        setLatestPendingFingerprint(pending[0] || null);
      }

      // Radar Exit Alerts
      if (Array.isArray(exitData?.alerts)) {
        setPendingExitAlerts(exitData.alerts.filter((a: any) => a.status === "pending_review"));
      }

      // Fire Training & Extinguishers
      if (trainData?.summary && typeof trainData.summary.passRate === "number") {
        setTrainingPassRate(
          trainData.summary.completedCount > 0 ? trainData.summary.passRate : null
        );
      }
      if (Array.isArray(extData?.extinguishers)) {
        setExtinguishersCount(extData.extinguishers.length);
      }

      setLastRefreshedAt(
        new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })
      );
    } catch {
      //
    } finally {
      loadInFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [authHeaders, user?.id, user?.role]);

  useSyncRefresh(
    [
      "attendance",
      "employees",
      "shifts",
      "schedules",
      "incidents",
      "risks",
      "inspections",
      "violations",
      "permissions",
      "fingerprint_corrections",
      "site_handovers",
      "control_center",
      "radar",
      "branches",
      "security_posts",
      "fire_extinguishers",
      "fire_training",
      "equipment",
      "circulars",
    ],
    () => {
      loadDashboardData(true);
    },
    isApprovedActiveUser
  );

  useEffect(() => {
    if (!isApprovedActiveUser) {
      setLoading(false);
      return;
    }
    loadDashboardData(false);
    const pollId = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        loadDashboardData(true);
      }
    }, 35000);
    return () => clearInterval(pollId);
  }, [isApprovedActiveUser, loadDashboardData]);

  // Real-time SSE listener for attendance, handover & operational updates (active approved users only)
  useEffect(() => {
    if (!isApprovedActiveUser || !user?.id) {
      setSseConnected(false);
      return;
    }
    const es = new EventSource(
      `/api/radar/stream?userId=${encodeURIComponent(user.id)}&role=${encodeURIComponent(user.role)}`
    );
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    const handleLiveRefresh = () => {
      loadDashboardData(true);
    };
    es.addEventListener("attendance_checkin", handleLiveRefresh);
    es.addEventListener("attendance_checkout", handleLiveRefresh);
    es.addEventListener("security_post_updated", handleLiveRefresh);
    es.addEventListener("branch_updated", handleLiveRefresh);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [isApprovedActiveUser, user?.id, user?.role, loadDashboardData]);

  // Derived Real Metrics
  const onDutyEmployees = useMemo(
    () => liveEmployees.filter((e) => e.attendanceStatus === "present" || e.attendanceStatus === "late"),
    [liveEmployees]
  );

  // On duty count: active checked-in today minus checked out
  const onDutyCount =
    onDutyEmployees.length > 0
      ? onDutyEmployees.length
      : Math.max(0, attendanceStats.presentToday - liveEmployees.filter((e) => e.attendanceStatus === "left").length);

  // Open incidents & actionable risks
  const openIncidents = useMemo(
    () => incidentsList.filter((i) => i.status !== "مغلق"),
    [incidentsList]
  );
  const closedIncidents = useMemo(
    () => incidentsList.filter((i) => i.status === "مغلق"),
    [incidentsList]
  );
  const criticalOrHighIncidents = useMemo(
    () => openIncidents.filter((i) => i.severity === "حرجة" || i.severity === "عالية" || i.severity === "متوسطة"),
    [openIncidents]
  );
  const urgentRisks = useMemo(
    () =>
      risksList.filter(
        (r) =>
          r.level === "حرج" ||
          r.level === "مرتفع" ||
          r.status === "يحتاج إجراء عاجل" ||
          r.status === "قيد المعالجة"
      ),
    [risksList]
  );

  // Security Status Now Banner State
  const securityStatusNow = useMemo(() => {
    if (siteDelayedAlerts.length > 0 || pendingExitAlerts.length > 0 || criticalOrHighIncidents.some((i) => i.severity === "حرجة")) {
      return {
        label: "تنبيه أمني نشط — يتطلب متابعة فورية",
        tone: "critical" as const,
        detail:
          siteDelayedAlerts.length > 0
            ? `${siteDelayedAlerts.length} حالة تأخر في تسليم الموقع بانتظار المراجعة`
            : pendingExitAlerts.length > 0
            ? `${pendingExitAlerts.length} تنبيه إداري بانتظار المراجعة`
            : `${criticalOrHighIncidents.length} بلاغ حرج مفتوح حالياً`,
      };
    }
    if (openIncidents.length > 0 || urgentRisks.length > 0 || pendingLeaveCount > 0 || pendingFingerprintCount > 0) {
      return {
        label: "الوضع الأمني تحت المتابعة الميدانية",
        tone: "warning" as const,
        detail: [
          openIncidents.length > 0 ? `${openIncidents.length} بلاغ مفتوح` : null,
          urgentRisks.length > 0 ? `${urgentRisks.length} خطر قيد المعالجة` : null,
          pendingFingerprintCount > 0 ? `${pendingFingerprintCount} طلب تعديل بصمة` : null,
          pendingLeaveCount > 0 ? `${pendingLeaveCount} طلب استئذان` : null,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }
    if (onDutyCount > 0 || siteHandovers.length > 0) {
      return {
        label: "الحالة الأمنية مستقرة ومؤمنة الآن",
        tone: "stable" as const,
        detail: `${onDutyCount} أفراد على رأس العمل · التوثيق بالكاميرا المباشرة مفعّل`,
      };
    }
    if (attendanceStats.totalForce === 0) {
      return {
        label: "بانتظار تسجيل الموظفين",
        tone: "ready" as const,
        detail: `لا توجد بيانات حضور حالياً · الورديات المعرفة: ${shifts.length}`,
      };
    }
    return {
      label: "النظام في حالة جاهزية — بانتظار استلام المواقع بالكاميرا المباشرة",
      tone: "ready" as const,
      detail: `إجمالي القوة المسجلة: ${attendanceStats.totalForce} · الورديات النشطة: ${shifts.length}`,
    };
  }, [
    siteDelayedAlerts.length,
    pendingExitAlerts.length,
    criticalOrHighIncidents,
    openIncidents.length,
    urgentRisks.length,
    pendingLeaveCount,
    pendingFingerprintCount,
    onDutyCount,
    siteHandovers.length,
    attendanceStats.totalForce,
    shifts.length,
  ]);

  // 3 Primary Security Sites Status (البوابة الرئيسية، البدروم، المبنى الرئيسي)
  const threeSiteStatuses = useMemo(() => {
    const coreNames = ["البوابة الرئيسية", "البدروم", "المبنى الرئيسي"];
    const orderedPosts = coreNames.map((targetName, idx) => {
      const matched =
        securityPosts.find((p) => p.name.includes(targetName)) ||
        securityPosts.find((p) => p.slotNumber === idx + 1) ||
        null;
      return {
        key: matched?.id || `core-site-${idx + 1}`,
        name: matched?.name || targetName,
        thumb: SITE_THUMBNAILS[idx % SITE_THUMBNAILS.length],
        post: matched,
      };
    });

    return orderedPosts.map((site) => {
      const siteKeyword = site.name.replace("ال", "");
      const hasOpenIncident = openIncidents.some(
        (inc) =>
          String(inc.location || "").includes(site.name) ||
          String(inc.location || "").includes(siteKeyword) ||
          String(inc.title || "").includes(site.name)
      );
      const hasUrgentRisk = urgentRisks.some(
        (rk) =>
          String(rk.location || "").includes(site.name) ||
          String(rk.hazard || "").includes(site.name)
      );
      const latestForSite = siteHandovers.find(
        (h) =>
          h.branchName?.includes(site.name) ||
          h.notes?.includes(site.name)
      );

      let statusLabel = "جاهز للتوثيق بالكاميرا";
      let statusTone: "ok" | "warn" | "info" | "muted" = "info";

      if (hasOpenIncident || hasUrgentRisk) {
        statusLabel = "تنبيه ميداني نشط";
        statusTone = "warn";
      } else if (latestForSite?.operationStatus === "تم الاستلام") {
        statusLabel = `مستلم (${latestForSite.employeeName})`;
        statusTone = "ok";
      } else if (latestForSite?.operationStatus === "تم التسليم") {
        statusLabel = `تم التسليم (${latestForSite.time})`;
        statusTone = "info";
      } else if (onDutyCount > 0) {
        statusLabel =
          site.name.endsWith("ة") || site.name.includes("البوابة") ? "مؤمنة" : "مؤمن";
        statusTone = "ok";
      } else if (attendanceStats.totalForce === 0) {
        statusLabel = "بانتظار تسجيل الموظفين";
        statusTone = "muted";
      }

      return {
        ...site,
        statusLabel,
        statusTone,
        guardsCount: onDutyCount,
      };
    });
  }, [securityPosts, openIncidents, urgentRisks, siteHandovers, onDutyCount, attendanceStats.totalForce]);

  // Unified Real Alerts & Requests Feed (Incidents + Risks + Fingerprint Corrections + Leave Permissions + Exit Alerts)
  const unifiedFeed = useMemo<UnifiedAlertRow[]>(() => {
    const rows: UnifiedAlertRow[] = [];

    pendingExitAlerts.slice(0, 2).forEach((ex) => {
      rows.push({
        id: `exit-${ex.id}`,
        tag: "رادار",
        tagStyle: "bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40",
        title: `خروج ${ex.employeeName} من النطاق (${ex.distanceMeters}م)`,
        time: ex.exitTime || ex.date || "--:--",
        icon: Radar,
        iconBg: "text-rose-600 dark:text-rose-400",
        targetTab: "radar",
      });
    });

    openIncidents.slice(0, 3).forEach((inc) => {
      rows.push({
        id: `inc-${inc.id}`,
        tag: "حادث",
        tagStyle: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/35",
        title: inc.title,
        subtitle: inc.location,
        time: inc.time || inc.date || "--:--",
        icon: ShieldAlert,
        iconBg: "text-red-600 dark:text-red-400",
        targetTab: "incidents",
      });
    });

    urgentRisks.slice(0, 2).forEach((rk) => {
      rows.push({
        id: `risk-${rk.id}`,
        tag: "مخاطر",
        tagStyle: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35",
        title: rk.hazard,
        subtitle: rk.location,
        time: rk.lastReviewDate || "--",
        icon: AlertTriangle,
        iconBg: "text-amber-600 dark:text-amber-400",
        targetTab: "risks",
      });
    });

    if (pendingFingerprintCount > 0) {
      rows.push({
        id: "fp-pending-summary",
        tag: "بصمة",
        tagStyle: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
        title: `طلب تعديل بصمة (${pendingFingerprintCount} معلق)`,
        subtitle: latestPendingFingerprint?.userName,
        time: latestPendingFingerprint?.requestedTime || latestPendingFingerprint?.date || "--",
        icon: Fingerprint,
        iconBg: "text-sky-600 dark:text-sky-400",
        targetTab: "fingerprint_corrections",
      });
    }

    if (pendingLeaveCount > 0) {
      rows.push({
        id: "perm-pending-summary",
        tag: "استئذان",
        tagStyle: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/35",
        title: `طلب استئذان (${pendingLeaveCount} معلق)`,
        subtitle: latestPendingLeave?.userName,
        time: latestPendingLeave?.exitTime || latestPendingLeave?.date || "--",
        icon: FileClock,
        iconBg: "text-teal-600 dark:text-teal-400",
        targetTab: "leave_permissions",
      });
    }

    return rows.slice(0, 6);
  }, [
    pendingExitAlerts,
    openIncidents,
    urgentRisks,
    pendingFingerprintCount,
    latestPendingFingerprint,
    pendingLeaveCount,
    latestPendingLeave,
  ]);

  // Real KPI Metrics (Computed 100% from real DB data)
  const kpiItems = useMemo(() => {
    const completedTours = inspectionsList.filter(
      (t) => t.status === "مكتملة بنجاح"
    ).length;
    const toursRate =
      inspectionsList.length > 0
        ? Math.round((completedTours / inspectionsList.length) * 100)
        : 0;

    const totalInc = incidentsList.length;
    const responseRate =
      totalInc > 0
        ? Math.round((closedIncidents.length / totalInc) * 100)
        : tasksStats.total > 0
        ? tasksStats.completionPercent
        : 0;

    const rulesComplianceRate =
      attendanceStats.totalForce > 0 || trainingPassRate !== null || violationsCount > 0
        ? trainingPassRate !== null
          ? Math.max(0, Math.round((trainingPassRate + Math.max(0, 100 - violationsCount * 5)) / 2))
          : Math.max(0, 100 - violationsCount * 5)
        : 0;

    const hasAttendanceData = attendanceStats.totalForce > 0 || attendanceStats.totalScheduledToday > 0;
    const hasShiftData = attendanceStats.totalForce > 0 || scheduledEmployeesCount > 0;
    const hasResponseData = totalInc > 0 || tasksStats.total > 0;
    const hasToursData = inspectionsList.length > 0;
    const hasRulesData =
      attendanceStats.totalForce > 0 || trainingPassRate !== null || violationsCount > 0;

    return [
      {
        id: "kpi-attendance",
        label: "الالتزام بالحضور",
        value: hasAttendanceData ? attendanceStats.attendanceRate : 0,
        detail: hasAttendanceData
          ? `${attendanceStats.presentToday}/${attendanceStats.totalScheduledToday || attendanceStats.totalForce}`
          : "لا توجد بيانات",
        targetTab: "attendance" as ExecutiveTab,
      },
      {
        id: "kpi-shifts",
        label: "تغطية الورديات",
        value: hasShiftData ? shiftCoveragePercent : 0,
        detail: hasShiftData ? `${scheduledEmployeesCount} مجدول` : "لا توجد بيانات",
        targetTab: "shifts" as ExecutiveTab,
      },
      {
        id: "kpi-response",
        label: "سرعة الاستجابة",
        value: hasResponseData ? responseRate : 0,
        detail: totalInc > 0
          ? `${closedIncidents.length}/${totalInc} مغلق`
          : tasksStats.total > 0
          ? `${tasksStats.approvedCount}/${tasksStats.total} مهمة`
          : "لا توجد بيانات",
        targetTab: (canAccessTab(user, "control_center") ? "control_center" : "incidents") as ExecutiveTab,
      },
      {
        id: "kpi-tours",
        label: "الجولات المنجزة",
        value: hasToursData ? toursRate : 0,
        detail: hasToursData ? `${completedTours}/${inspectionsList.length}` : "لا توجد بيانات",
        targetTab: "completed_tours" as ExecutiveTab,
      },
      {
        id: "kpi-rules",
        label: "الالتزام بالتعليمات",
        value: hasRulesData ? rulesComplianceRate : 0,
        detail: hasRulesData ? `${violationsCount} مخالفة` : "لا توجد بيانات",
        targetTab: "violations" as ExecutiveTab,
      },
    ];
  }, [
    attendanceStats,
    shiftCoveragePercent,
    scheduledEmployeesCount,
    incidentsList.length,
    closedIncidents.length,
    tasksStats,
    inspectionsList,
    violationsCount,
    trainingPassRate,
    user,
  ]);

  // Quick Shortcuts (Strictly filtered by user permissions)
  const quickShortcuts = useMemo(() => {
    const items: { id: ExecutiveTab; label: string; icon: React.ElementType; badge?: number }[] = [
      ...(chatEnabled && canAccessTab(user, "employee_chat")
        ? [
            {
              id: "employee_chat" as ExecutiveTab,
              label: chatSummary?.chatTitle || "شات الموظفين",
              icon: MessageSquare,
              badge: chatUnreadCount > 0 ? chatUnreadCount : undefined,
            },
          ]
        : []),
      { id: "circulars", label: "التعاميم الرسمية", icon: FileText },
      { id: "equipment", label: "معدات السلامة", icon: FireExtinguisher, badge: extinguishersCount > 0 ? extinguishersCount : undefined },
      { id: "completed_tours", label: "الجولات المنجزة", icon: ClipboardCheck },
      { id: "incidents", label: "الحوادث", icon: ShieldAlert, badge: openIncidents.length > 0 ? openIncidents.length : undefined },
      { id: "violations", label: "المخالفات", icon: AlertTriangle, badge: violationsCount > 0 ? violationsCount : undefined },
      { id: "fingerprint_corrections", label: "طلبات تعديل البصمة", icon: Fingerprint, badge: pendingFingerprintCount > 0 ? pendingFingerprintCount : undefined },
      { id: "leave_permissions", label: "استئذانات الأفراد", icon: FileClock, badge: pendingLeaveCount > 0 ? pendingLeaveCount : undefined },
      { id: "shifts", label: "الورديات", icon: CalendarDays },
      { id: "site_handover", label: "استلام وتسليم الموقع", icon: Camera, badge: siteDelayedAlerts.length > 0 ? siteDelayedAlerts.length : undefined },
      { id: "reports", label: "التقارير والإحصائيات", icon: BarChart3 },
      { id: "support", label: "الدعم والمساعدة", icon: Headphones },
    ];
    return items.filter((item) => canAccessTab(user, item.id)).slice(0, 12);
  }, [
    user,
    chatEnabled,
    chatSummary?.chatTitle,
    chatUnreadCount,
    extinguishersCount,
    openIncidents.length,
    violationsCount,
    pendingFingerprintCount,
    pendingLeaveCount,
    siteDelayedAlerts.length,
  ]);

  // Compute Shift Display List with Real Employee Counts
  const shiftCardsData = useMemo(() => {
    return shifts.map((shift) => {
      const activeInShift = onDutyEmployees.filter(
        (e) => e.shiftId === shift.id || e.shiftName === shift.name
      ).length;
      const assignedCount = Array.isArray(shift.assignedEmployees)
        ? shift.assignedEmployees.length
        : 0;
      const displayCount = activeInShift > 0 ? activeInShift : assignedCount;
      return {
        ...shift,
        displayCount,
        activeInShift,
      };
    });
  }, [shifts, onDutyEmployees]);

  // SVG Donut Helpers
  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const attendanceStrokeOffset =
    ringCircumference * (1 - Math.min(100, Math.max(0, attendanceStats.attendanceRate)) / 100);
  const shiftStrokeOffset =
    ringCircumference * (1 - Math.min(100, Math.max(0, shiftCoveragePercent)) / 100);

  const orderedDashboardSections = useMemo(() => {
    const defaultOrder = ["hero", "kpis", "sites", "alerts", "quick_actions"];
    const customOrder = effectiveDesign?.dashboardSectionOrder;
    if (!Array.isArray(customOrder) || customOrder.length === 0) return defaultOrder;
    const seen = new Set<string>();
    const list: string[] = [];
    for (const k of customOrder) {
      if (defaultOrder.includes(k) && !seen.has(k)) {
        seen.add(k);
        list.push(k);
      }
    }
    for (const k of defaultOrder) {
      if (!seen.has(k)) list.push(k);
    }
    return list;
  }, [effectiveDesign?.dashboardSectionOrder]);

  if (!isApprovedActiveUser) {
    const guestServiceCards: {
      id: ExecutiveTab;
      title: string;
      desc: string;
      icon: React.ElementType;
    }[] = [
      {
        id: "site_handover",
        title: "استلام وتسليم الموقع بالكاميرا",
        desc: "توثيق عمليات الاستلام والتسليم بالتصوير المباشر والوقت الفعلي.",
        icon: Camera,
      },
      {
        id: "attendance",
        title: "سجل الحضور والانصراف",
        desc: "متابعة تسجيل الحضور والانصراف التلقائي وساعات المناوبة.",
        icon: Clock,
      },
      {
        id: "shifts",
        title: "الورديات والجولات الأمنية",
        desc: "استعراض جدول الورديات المعتمدة وتوزيع الأفراد الميداني.",
        icon: CalendarDays,
      },
      {
        id: "fire_extinguishers",
        title: "معدات السلامة والطفايات",
        desc: "فحص جاهزية طفايات الحريق ومعدات الإطفاء ومخارج الطوارئ.",
        icon: FireExtinguisher,
      },
      {
        id: "circulars",
        title: "التعاميم الرسمية",
        desc: "الاطلاع على التعليمات والتعاميم التشغيلية المعتمدة.",
        icon: FileText,
      },
      {
        id: "incidents",
        title: "الحوادث والمخاطر الميدانية",
        desc: "رفع ومتابعة بلاغات السلامة والحوادث الأمنية.",
        icon: ShieldAlert,
      },
    ];

    const handleRefreshPending = async () => {
      setCheckingPending(true);
      setPendingStatusNotice(null);
      const res = await checkPendingRegistrationStatus();
      setCheckingPending(false);
      if (res.message) {
        setPendingStatusNotice(res.message);
      }
    };

    return (
      <div
        dir="rtl"
        className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 font-sans overflow-y-auto transition-colors"
      >
        <div className="p-3 sm:p-5 lg:p-6 space-y-4 max-w-[1440px] mx-auto">
          {/* 1. Welcome Hero Strip with Direct Registration & Login CTAs */}
          <section className="rounded-3xl border border-[#cadce9] dark:border-cyan-500/30 bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white p-5 sm:p-7 shadow-lg overflow-hidden relative">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center relative z-10">
              <div className="lg:col-span-8 space-y-3 text-right">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold">
                  <ShieldCheck className="w-4 h-4 text-cyan-300" />
                  <span>{sharedSettings?.departmentName || branding.departmentName || "إدارة الأمن والسلامة"}</span>
                </div>
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-snug">
                  مرحباً بكم في {sharedSettings?.systemName || branding.systemName || "منظومة رَصِين للأمن والسلامة"}
                </h2>
                <p className="text-xs sm:text-sm text-cyan-100/90 leading-relaxed max-w-2xl">
                  منصة موحدة لإدارة العمليات الميدانية، استلام وتسليم المواقع بالكاميرا المباشرة، ومتابعة الحضور والانضباط والسلامة.
                  {sharedSettings?.allowSelfRegistration !== false
                    ? " يمكنك إنشاء حسابك الجديد باسم المستخدم وكلمة المرور وإرسال طلب التفعيل للمدير، وتظل الخدمات مقفلة حتى الموافقة على الحساب."
                    : " يرجى تسجيل الدخول بحسابك المعتمد من الإدارة للوصول إلى كافة خدمات المنصة."}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openAuthModal("owner_login")}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-l from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 border border-amber-300/60 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    <Crown className="w-4 h-4" />
                    <span>دخول مركز المالك</span>
                  </button>
                  {sharedSettings?.allowSelfRegistration !== false && (
                    <button
                      type="button"
                      onClick={() => openAuthModal("register")}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] border border-cyan-300/50 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إنشاء حساب جديد</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-cyan-300/35 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-cyan-300" />
                    <span>دخول الموظفين والمدراء</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-4">
                <div className="rounded-2xl overflow-hidden border border-cyan-400/30 shadow-md h-44 bg-[#061a30] relative">
                  <img
                    src="/assets/building_banner_pure.png"
                    alt={sharedSettings?.organizationName || branding.organizationName || "منظومة رَصِين"}
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#061a30]/90 via-[#061a30]/25 to-transparent flex flex-col justify-end p-3 text-right">
                    <span className="text-xs font-black text-white">
                      {sharedSettings?.organizationName || branding.organizationName || "منظومة رَصِين"}
                    </span>
                    <span className="text-[11px] text-cyan-200 font-semibold">
                      {sharedSettings?.slogan || branding.slogan || "معاً .. لبيئة عمل آمنة ومستدامة"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Pending Activation Status Card (When user registered from this device) */}
          {pendingRegistration && (
            <section
              aria-label="حالة طلب تفعيل الحساب"
              className={`rounded-2xl border p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                pendingRegistration.status === "active"
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/40"
                  : pendingRegistration.status === "rejected"
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    pendingRegistration.status === "active"
                      ? "bg-emerald-600 text-white"
                      : pendingRegistration.status === "rejected"
                      ? "bg-rose-600 text-white"
                      : "bg-amber-500 text-white"
                  }`}
                >
                  {pendingRegistration.status === "active" ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-0.5 text-right">
                  <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                    {pendingRegistration.status === "active"
                      ? `تمت الموافقة على حسابك (@${pendingRegistration.username})`
                      : pendingRegistration.status === "rejected"
                      ? `لم يتم اعتماد طلب الحساب (@${pendingRegistration.username})`
                      : `طلب تفعيل حسابك (@${pendingRegistration.username}) بانتظار موافقة المدير`}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {pendingStatusNotice ||
                      (pendingRegistration.status === "active"
                        ? "يمكنك الآن تسجيل الدخول باسم المستخدم وكلمة المرور للوصول إلى جميع خدماتك."
                        : "لا يُسمح باستخدام أي خدمات داخل التطبيق حتى تتم الموافقة على حسابك وتفعيله من قِبل المدير.")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {pendingRegistration.status === "active" ? (
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    تسجيل الدخول الآن
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRefreshPending}
                    disabled={checkingPending}
                    className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingPending ? "animate-spin" : ""}`} />
                    <span>{checkingPending ? "جارٍ التحديث..." : "تحديث حالة الطلب"}</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* 3. Locked Services Overview Cards (Direct Click Prompts Auth Modal) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>أقسام وخدمات منظومة رَصِين</span>
              </h3>
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                <span>تُفتح الخدمات فور تسجيل الدخول بحساب معتمد</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {guestServiceCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onNavigate(card.id)}
                    className="text-right rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] hover:border-[#0891b2] dark:hover:border-cyan-400 p-4 shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3 group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center text-[#0891b2] dark:text-cyan-300 shrink-0 group-hover:scale-105 transition-transform">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 text-[10px] font-bold border border-slate-200 dark:border-[#184468]">
                        <Lock className="w-3 h-3" />
                        <span>يتطلب تفعيل المدير</span>
                      </span>
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-[#0a2540] dark:text-white group-hover:text-[#0891b2] dark:group-hover:text-cyan-300 transition-colors">
                        {card.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  const heroSectionEl = (
        <section
          key="hero"
          aria-label="حالة الأمن الآن"
          className="rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 app-surface-card px-3.5 py-2.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => safeNavigate("radar", "attendance")}
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border cursor-pointer transition-transform hover:scale-105 ${
                securityStatusNow.tone === "critical"
                  ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-300"
                  : securityStatusNow.tone === "warning"
                  ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-300"
                  : securityStatusNow.tone === "stable"
                  ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-300"
                  : "bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300 dark:border-cyan-500/40 text-cyan-700 dark:text-cyan-300"
              }`}
              title="حالة الأمن الآن"
            >
              {securityStatusNow.tone === "critical" ? (
                <AlertOctagon className="w-5 h-5" />
              ) : securityStatusNow.tone === "warning" ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
                  حالة الأمن الآن:
                </span>
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  {securityStatusNow.label}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5 tabular-nums">
                {securityStatusNow.detail}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
            <span className="text-slate-800 dark:text-white font-bold">
              {branding.organizationName}
            </span>
            {activeBranch.name && activeBranch.name !== branding.organizationName && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  {activeBranch.name}
                </span>
              </>
            )}
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
              التصوير المباشر بالكاميرا
            </span>
            {lastRefreshedAt && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  تحديث {lastRefreshedAt}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => loadDashboardData(false)}
              disabled={loading}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#e4f3fa] hover:bg-[#d2ecf8] dark:bg-[#0d2c4b] dark:hover:bg-[#123960] border border-cyan-300/60 dark:border-cyan-500/30 text-[#0369a1] dark:text-cyan-200 font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
          </div>
        </section>
  );

  const kpisSectionEl = (
        <section
          key="kpis"
          aria-label="إحصائيات الأفراد والحضور"
          className="grid grid-cols-2 xl:grid-cols-4 gap-3"
        >
          {/* Card 1: إجمالي الأفراد */}
          <button
            type="button"
            onClick={() => safeNavigate(isManager ? "employees" : "attendance", "attendance")}
            className="text-right rounded-2xl border border-sky-300/80 dark:border-sky-400/40 bg-gradient-to-br from-white to-sky-50/70 dark:from-[#0a2744] dark:to-[#071c33] p-4 shadow-xs hover:border-sky-500 dark:hover:border-sky-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
          >
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-sky-100 block">
                إجمالي الأفراد
              </span>
              <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {attendanceStats.totalForce}
              </div>
              <span className="text-[11px] text-sky-700 dark:text-sky-300 font-semibold block mt-0.5 tabular-nums">
                {attendanceStats.totalForce === 0
                  ? "لا توجد بيانات"
                  : `مجدول اليوم: ${attendanceStats.totalScheduledToday}`}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-sky-100 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0 group-hover:scale-105 transition-transform">
              <Users className="w-6 h-6" />
            </div>
          </button>

          {/* Card 2: على رأس العمل */}
          <button
            type="button"
            onClick={() => safeNavigate("radar", "attendance")}
            className="text-right rounded-2xl border border-emerald-300/80 dark:border-emerald-400/45 bg-gradient-to-br from-white to-emerald-50/70 dark:from-[#062d2c] dark:to-[#061f24] p-4 shadow-xs hover:border-emerald-500 dark:hover:border-emerald-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
          >
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-emerald-100 block">
                على رأس العمل
              </span>
              <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-emerald-700 dark:text-white mt-1">
                {onDutyCount}
              </div>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold block mt-0.5 tabular-nums">
                {attendanceStats.totalForce === 0
                  ? "بانتظار تسجيل الموظفين"
                  : `حضور اليوم: ${attendanceStats.presentToday}`}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:scale-105 transition-transform">
              <UserCheck className="w-6 h-6" />
            </div>
          </button>

          {/* Card 3: الغائبون */}
          <button
            type="button"
            onClick={() => safeNavigate("attendance")}
            className="text-right rounded-2xl border border-rose-300/80 dark:border-rose-400/45 bg-gradient-to-br from-white to-rose-50/70 dark:from-[#3a1222] dark:to-[#240d1a] p-4 shadow-xs hover:border-rose-500 dark:hover:border-rose-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
          >
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-rose-100 block">
                الغائبون
              </span>
              <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-rose-700 dark:text-white mt-1">
                {attendanceStats.absentCount}
              </div>
              <span className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold block mt-0.5 tabular-nums">
                {attendanceStats.totalForce === 0
                  ? "لا توجد بيانات"
                  : attendanceStats.absentCount > 0
                  ? "غير مسجل بالبصمة"
                  : "لا يوجد غياب اليوم"}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/35 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0 group-hover:scale-105 transition-transform">
              <UserX className="w-6 h-6" />
            </div>
          </button>

          {/* Card 4: المتأخرون */}
          <button
            type="button"
            onClick={() => safeNavigate("attendance")}
            className="text-right rounded-2xl border border-fuchsia-300/80 dark:border-fuchsia-400/40 bg-gradient-to-br from-white to-fuchsia-50/70 dark:from-[#331331] dark:to-[#1f0d24] p-4 shadow-xs hover:border-fuchsia-500 dark:hover:border-fuchsia-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
          >
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-fuchsia-100 block">
                المتأخرون
              </span>
              <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-fuchsia-700 dark:text-white mt-1">
                {attendanceStats.lateCount}
              </div>
              <span className="text-[11px] text-fuchsia-700 dark:text-fuchsia-300 font-semibold block mt-0.5 tabular-nums">
                {attendanceStats.totalForce === 0
                  ? "لا توجد بيانات"
                  : attendanceStats.lateCount > 0
                  ? "تأخير مسجل اليوم"
                  : "انضباط تام بالمواعيد"}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-fuchsia-100 dark:bg-fuchsia-500/15 border border-fuchsia-200 dark:border-fuchsia-400/35 flex items-center justify-center text-fuchsia-600 dark:text-fuchsia-300 shrink-0 group-hover:scale-105 transition-transform">
              <Clock className="w-6 h-6" />
            </div>
          </button>
        </section>
  );

  const sitesSectionEl = (
        <section key="sites" className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Right Panel (RTL): حالة المواقع الثلاثة (3 cols) */}
          <div className="lg:col-span-3 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 app-surface-card p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>حالة المواقع</span>
              </h2>
              <button
                type="button"
                onClick={() => safeNavigate("site_handover", "radar")}
                className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
              >
                الإدارة
              </button>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {threeSiteStatuses.map((site) => (
                <button
                  key={site.key}
                  type="button"
                  onClick={() => safeNavigate("site_handover", "radar")}
                  className="w-full text-right rounded-xl border border-slate-200 dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:border-cyan-500 dark:hover:border-cyan-400/60 p-2 flex items-center justify-between gap-2.5 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        site.statusTone === "ok"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : site.statusTone === "warn"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          : site.statusTone === "info"
                          ? "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {site.statusTone === "warn" ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : site.statusTone === "ok" ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {site.name}
                      </div>
                      <div
                        className={`text-[11px] font-bold truncate ${
                          site.statusTone === "ok"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : site.statusTone === "warn"
                            ? "text-rose-600 dark:text-rose-400"
                            : site.statusTone === "info"
                            ? "text-cyan-700 dark:text-cyan-300"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {site.statusLabel}
                      </div>
                    </div>
                  </div>

                  <div className="w-16 h-11 rounded-lg overflow-hidden border border-slate-200 dark:border-cyan-500/20 bg-slate-200 dark:bg-[#06182c] shrink-0 flex items-center justify-center">
                    <img
                      src={site.thumb}
                      alt={site.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Center Panel (RTL): مركز استلام وتسليم المواقع (التصوير المباشر) (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-[#cadce9] dark:border-cyan-500/30 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>مركز استلام وتسليم المواقع (التصوير المباشر)</span>
              </h2>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-semibold text-slate-600 dark:text-cyan-200 tabular-nums">
                  {sseConnected ? "تحديث مباشر" : "متصل"}
                </span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => safeNavigate("site_handover", "radar")}
                  className="font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  فتح سجل الاستلام والتسليم
                </button>
              </div>
            </div>

            {/* Summary KPI Bar + Latest Live Camera Verified Records */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-2">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                  مكتملة (تم التسليم)
                </span>
                <strong className="text-base font-black font-mono text-emerald-600 dark:text-emerald-300">
                  {siteReport?.summary.completedCount ?? 0}
                </strong>
              </div>
              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-2">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                  العمليات الناقصة
                </span>
                <strong className="text-base font-black font-mono text-amber-600 dark:text-amber-300">
                  {siteReport?.summary.incompleteCount ?? 0}
                </strong>
              </div>
              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-2">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                  تأخر في التسليم
                </span>
                <strong
                  className={`text-base font-black font-mono ${
                    (siteReport?.summary.delayedCount ?? 0) > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {siteReport?.summary.delayedCount ?? 0}
                </strong>
              </div>
            </div>

            <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[170px] pl-0.5">
              {siteHandovers.length === 0 ? (
                <div className="h-full min-h-[135px] rounded-xl border border-dashed border-slate-200 dark:border-[#184468] bg-slate-50/70 dark:bg-[#061628] p-3 flex flex-col items-center justify-center text-center">
                  <Camera className="w-6 h-6 text-[#0891b2] dark:text-cyan-300 mb-1.5" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    التوثيق بالكاميرا المباشرة جاهز
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    تظهر هنا عمليات استلام وتسليم المواقع بالصور المباشرة وأوقاتها ومدة البقاء فور تسجيلها من الموظفين.
                  </p>
                </div>
              ) : (
                siteHandovers.slice(0, 4).map((ho) => (
                  <button
                    key={ho.id}
                    type="button"
                    onClick={() => safeNavigate("site_handover", "radar")}
                    className="w-full text-right px-2.5 py-2 rounded-xl border border-slate-100 dark:border-[#143554] bg-[#f7fbfe] dark:bg-[#0b243f] hover:border-cyan-400 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ho.photo ? (
                        <img
                          src={ho.photo}
                          alt={ho.employeeName}
                          className="w-10 h-10 rounded-lg object-cover border border-cyan-400/40 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-cyan-500/15 flex items-center justify-center text-[#0891b2] dark:text-cyan-300 shrink-0">
                          <Camera className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ho.employeeName} · {ho.actionType === "takeover" ? "استلام الموقع" : "تسليم الموقع"}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-300 truncate flex items-center gap-2">
                          <span className="font-mono" dir="ltr">
                            {ho.time} • {ho.date}
                          </span>
                          {ho.durationFormatted && (
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-0.5">
                              <Timer className="w-3 h-3" />
                              {ho.durationFormatted}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                        ho.operationStatus === "تم التسليم"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                          : ho.operationStatus === "لم يتم التسليم"
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                          : "bg-cyan-100 dark:bg-cyan-950/60 text-[#0369a1] dark:text-cyan-300"
                      }`}
                    >
                      {ho.operationStatus || (ho.actionType === "takeover" ? "تم الاستلام" : "تم التسليم")}
                    </span>
                  </button>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => safeNavigate("site_handover", "radar")}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#e4f3fa] hover:bg-[#d2ecf8] dark:bg-[#0d2e4e] dark:hover:bg-[#133b63] border border-cyan-300/70 dark:border-cyan-500/35 text-[#0369a1] dark:text-cyan-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>استلام / تسليم والتقرير اليومي</span>
            </button>
          </div>

          {/* Left Panel (RTL): الدوائر التحليلية (نسبة الالتزام + تغطية الورديات) (3 cols) */}
          <div className="lg:col-span-3 flex flex-col gap-3.5 justify-between">
            {/* Gauge 1: نسبة الالتزام بالحضور */}
            <button
              type="button"
              onClick={() => safeNavigate("attendance")}
              className="flex-1 text-right rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs hover:border-cyan-500 dark:hover:border-cyan-400/60 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554] w-full">
                <span className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                  <span>نسبة الالتزام بالحضور</span>
                </span>
                <ChevronLeft className="w-4 h-4 text-slate-400" />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2.5 w-full">
                <div className="text-right">
                  <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {attendanceStats.presentToday} من {attendanceStats.totalScheduledToday || attendanceStats.totalForce}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-300 block mt-0.5">
                    {attendanceStats.totalForce === 0 ? "لا توجد بيانات" : "بصمة حضور اليوم"}
                  </span>
                </div>

                <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 92 92">
                    <circle
                      cx="46"
                      cy="46"
                      r={ringRadius}
                      className="stroke-slate-200 dark:stroke-[#103050] fill-none"
                      strokeWidth="8"
                    />
                    <circle
                      cx="46"
                      cy="46"
                      r={ringRadius}
                      className="stroke-emerald-500 fill-none transition-all duration-300"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={attendanceStrokeOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {attendanceStats.attendanceRate}%
                  </span>
                </div>
              </div>
            </button>

            {/* Gauge 2: تغطية الورديات */}
            <button
              type="button"
              onClick={() => safeNavigate("shifts")}
              className="flex-1 text-right rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs hover:border-cyan-500 dark:hover:border-cyan-400/60 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554] w-full">
                <span className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                  <span>تغطية الورديات</span>
                </span>
                <ChevronLeft className="w-4 h-4 text-slate-400" />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2.5 w-full">
                <div className="text-right">
                  <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {attendanceStats.totalForce === 0
                      ? "لا توجد بيانات"
                      : shiftCoveragePercent >= 100
                      ? "تغطية مكتملة"
                      : scheduledEmployeesCount > 0
                      ? `${scheduledEmployeesCount} مجدولين`
                      : `${shifts.length} ورديات`}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-300 block mt-0.5 tabular-nums">
                    {shifts.length} ورديات معرفة
                  </span>
                </div>

                <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 92 92">
                    <circle
                      cx="46"
                      cy="46"
                      r={ringRadius}
                      className="stroke-slate-200 dark:stroke-[#103050] fill-none"
                      strokeWidth="8"
                    />
                    <circle
                      cx="46"
                      cy="46"
                      r={ringRadius}
                      className="stroke-cyan-500 dark:stroke-emerald-400 fill-none transition-all duration-300"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={shiftStrokeOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {shiftCoveragePercent}%
                  </span>
                </div>
              </div>
            </button>
          </div>
        </section>
  );

  const alertsSectionEl = (
        <section key="alerts" className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Panel 1 (Right in RTL): حالة الورديات اليوم (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 app-surface-card p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>حالة الورديات اليوم</span>
              </h2>
              <button
                type="button"
                onClick={() => safeNavigate("shifts")}
                className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
              >
                التفاصيل
              </button>
            </div>

            <div className="space-y-2 flex-1 flex flex-col justify-center">
              {shiftCardsData.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا توجد بيانات
                </div>
              ) : (
                shiftCardsData.slice(0, 4).map((sh) => {
                  const { Icon, color, bg } = getShiftIcon(sh.name, sh.startTime);
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => safeNavigate("shifts")}
                      className="w-full text-right rounded-xl border border-slate-200 dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:border-cyan-500 dark:hover:border-cyan-400/60 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center shrink-0`}>
                          <Icon className={`w-4 h-4 ${color}`} />
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {sh.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-[11px]">
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
                          {sh.startTime} - {sh.endTime}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                          {sh.displayCount} أفراد
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Panel 2 (Center in RTL): التنبيهات والبلاغات (الحوادث والمخاطر والبصمة والاستئذانات) (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                <span>التنبيهات والبلاغات</span>
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => safeNavigate("fingerprint_corrections")}
                  className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer tabular-nums"
                >
                  بصمة ({pendingFingerprintCount})
                </button>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => safeNavigate("leave_permissions")}
                  className="text-teal-700 dark:text-teal-300 hover:underline cursor-pointer tabular-nums"
                >
                  استئذان ({pendingLeaveCount})
                </button>
              </div>
            </div>

            <div className="space-y-2 flex-1 flex flex-col justify-center">
              {unifiedFeed.length === 0 ? (
                <div className="py-6 text-center flex flex-col items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    لا توجد بيانات
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    لا توجد بلاغات أو مخاطر أو طلبات معلقة حالياً.
                  </p>
                </div>
              ) : (
                unifiedFeed.map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => safeNavigate(row.targetTab)}
                      className="w-full text-right rounded-xl border border-slate-200 dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:border-cyan-500 dark:hover:border-cyan-400/60 px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${row.iconBg}`} />
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-md border shrink-0 ${row.tagStyle}`}
                        >
                          {row.tag}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {row.title}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {row.time}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Panel 3 (Left in RTL): مؤشرات الأداء الأمني KPI (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>مؤشرات الأداء الأمني (KPI)</span>
              </h2>
              <button
                type="button"
                onClick={() => safeNavigate(isManager ? "reports" : "attendance", "attendance")}
                className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
              >
                عرض التقرير
              </button>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {kpiItems.map((kpi) => (
                <button
                  key={kpi.id}
                  type="button"
                  onClick={() => safeNavigate(kpi.targetTab, "attendance")}
                  title={`${kpi.label}: ${kpi.detail}`}
                  className="w-full text-right group cursor-pointer rounded-lg p-1 -m-1 hover:bg-slate-50 dark:hover:bg-[#0c2742] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-bold text-slate-800 dark:text-slate-100 group-hover:text-[#0891b2] dark:group-hover:text-cyan-300 transition-colors">
                      {kpi.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {kpi.detail}
                      </span>
                      <span className="font-mono tabular-nums font-black text-slate-900 dark:text-white">
                        {kpi.value}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-[#0e2d4a] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-cyan-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, kpi.value))}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
  );

  const quickActionsSectionEl = (
        <section
          key="quick_actions"
          aria-label="اختصارات سريعة"
          className="rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 app-surface-card p-3.5 shadow-xs"
        >
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-[#143554]">
            <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>اختصارات سريعة</span>
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              انتقال فوري للأقسام حسب صلاحيات الحساب
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2">
            {quickShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => safeNavigate(item.id)}
                  className="relative min-h-[74px] rounded-xl border border-slate-200 dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#e4f3fa] dark:hover:bg-[#113558] hover:border-cyan-500 dark:hover:border-cyan-400/60 p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer group"
                >
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="absolute top-1.5 left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                  <Icon className="w-5 h-5 text-[#0891b2] dark:text-cyan-300 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
  );

  const enabledCustomFeatures = (effectiveDesign?.features?.customFeatures || []).filter(
    (feat) => feat.enabled && feat.showOnDashboard !== false
  );

  const showOperationalDirective = Boolean(
    effectiveDesign?.appSettings?.showDirectiveOnDashboard &&
      effectiveDesign?.appSettings?.operationalDirectiveBody?.trim()
  );

  const sectionMap: Record<string, React.ReactNode> = {
    hero: heroSectionEl,
    kpis: kpisSectionEl,
    sites: sitesSectionEl,
    alerts: alertsSectionEl,
    quick_actions:
      effectiveDesign?.features?.enableQuickActionsBar === false ? null : quickActionsSectionEl,
  };

  return (
    <div
      dir="rtl"
      className="flex-1 app-canvas-bg text-slate-900 dark:text-slate-100 font-sans overflow-y-auto transition-colors"
    >
      <div className="p-3 sm:p-4 lg:p-5 space-y-3.5 max-w-[1440px] mx-auto">
        {showOperationalDirective && (
          <section
            aria-label="التوجيه التشغيلي للتطبيق"
            className="rounded-2xl border border-cyan-300/70 dark:border-cyan-500/35 bg-cyan-50/80 dark:bg-[#082440] px-4 py-3 text-right space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-black text-[#0a2540] dark:text-cyan-200">
              <FileText className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
              <span>
                {effectiveDesign?.appSettings?.operationalDirectiveTitle || "توجيهات تشغيلية معتمدة"}
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {effectiveDesign?.appSettings?.operationalDirectiveBody}
            </p>
          </section>
        )}

        {chatEnabled && canAccessTab(user, "employee_chat") && user?.role !== "owner" && (
          <section aria-label="شات الموظفين الجماعي">
            <button
              type="button"
              onClick={() => safeNavigate("employee_chat")}
              className="w-full text-right rounded-2xl border border-[#cadce9] dark:border-cyan-500/30 app-surface-card hover:border-[#0891b2] dark:hover:border-cyan-400 px-4 py-3 shadow-xs transition-all cursor-pointer flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-11 h-11 rounded-2xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-5 h-5" />
                  {chatUnreadCount > 0 && (
                    <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums font-black flex items-center justify-center border-2 border-white dark:border-[#081d33]">
                      {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white">
                      {chatSummary?.chatTitle || "شات الموظفين"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        chatIsOpen
                          ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {chatIsOpen ? "مفتوح للمشاركة" : "مغلق — للقراءة فقط"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    {chatSummary?.lastMessage
                      ? `${chatSummary.lastMessage.senderName}: ${
                          chatSummary.lastMessage.text || "أرسل مرفقاً"
                        }`
                      : "المحادثة الجماعية المباشرة لجميع الموظفين تحت إشراف المدير"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {chatUnreadCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold tabular-nums">
                    {chatUnreadCount} غير مقروءة
                  </span>
                )}
                <ChevronLeft className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              </div>
            </button>
          </section>
        )}

        {orderedDashboardSections.map((key) => sectionMap[key] || null)}

        {enabledCustomFeatures.length > 0 && (
          <section
            aria-label="الخصائص الإضافية المعتمدة للتطبيق"
            className="rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 app-surface-card p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>خصائص وإجراءات التطبيق المعتمدة</span>
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {enabledCustomFeatures.length} خاصية نشطة
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {enabledCustomFeatures.map((feat) => {
                const targetTab = (feat.targetTab || "") as ExecutiveTab;
                const canJump = Boolean(targetTab && canAccessTab(user, targetTab));
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => {
                      if (canJump) safeNavigate(targetTab);
                    }}
                    className={`text-right rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] p-3 transition-all flex items-start justify-between gap-2 ${
                      canJump
                        ? "hover:border-[#0891b2] dark:hover:border-cyan-400 cursor-pointer"
                        : "cursor-default"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-[#0a2540] dark:text-white truncate">
                          {feat.title}
                        </span>
                        {feat.badgeText && (
                          <span className="text-[10px] font-bold text-[#0891b2] dark:text-cyan-300 shrink-0">
                            · {feat.badgeText}
                          </span>
                        )}
                      </div>
                      {feat.description && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {feat.description}
                        </p>
                      )}
                    </div>
                    {canJump && (
                      <ChevronLeft className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
