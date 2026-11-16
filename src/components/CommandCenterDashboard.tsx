import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Circle,
  APILoadingStatus,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import {
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileClock,
  FileText,
  Fingerprint,
  FireExtinguisher,
  Flame,
  Headphones,
  MapPin,
  Minus,
  Moon,
  Plus,
  Radar,
  RefreshCw,
  Satellite,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunset,
  UserCheck,
  Users,
  UserX,
  Zap,
} from "lucide-react";
import { ExecutiveTab } from "./ExecutiveSidebar";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { canAccessTab } from "../utils/permissions";
import {
  BranchLocation,
  LiveTrackingEmployeeItem,
  SecurityPost,
  Shift,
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

const DashboardRadarMapController: React.FC<{
  center: { lat: number; lng: number };
  zoomRequest: { delta: number; nonce: number } | null;
  onStatusChange: (status: APILoadingStatus) => void;
}> = ({ center, zoomRequest, onStatusChange }) => {
  const map = useMap("dashboard-mini-radar-map");
  const status = useApiLoadingStatus();

  useEffect(() => {
    onStatusChange(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    if (!map) return;
    map.panTo(center);
  }, [map, center.lat, center.lng]);

  useEffect(() => {
    if (!map || !zoomRequest) return;
    const current = map.getZoom() ?? 17;
    const next = Math.min(20, Math.max(12, current + zoomRequest.delta));
    map.setZoom(next);
  }, [map, zoomRequest]);

  return null;
};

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
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const [loading, setLoading] = useState<boolean>(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>("");

  // Google Maps Key
  const envApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "";
  const [mapsApiKey, setMapsApiKey] = useState<string>(envApiKey.trim());
  const [mapsStatus, setMapsStatus] = useState<APILoadingStatus>(APILoadingStatus.NOT_LOADED);
  const [zoomRequest, setZoomRequest] = useState<{ delta: number; nonce: number } | null>(null);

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

  // Fetch Maps Config if not embedded in Vite env
  useEffect(() => {
    if (mapsApiKey) return;
    let cancelled = false;
    fetch("/api/maps/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.apiKey) {
          setMapsApiKey(String(d.apiKey).trim());
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mapsApiKey]);

  const loadDashboardData = useCallback(async (silent = false) => {
    if (!user?.id) return;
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
      ] = await Promise.all([
        fetch("/api/attendance").catch(() => null),
        fetch("/api/employees").catch(() => null),
        fetch("/api/radar/live-tracking").catch(() => null),
        fetch("/api/shifts").catch(() => null),
        fetch("/api/control-center/dashboard", { headers: authHeaders }).catch(() => null),
        fetch("/api/incidents").catch(() => null),
        fetch("/api/risks").catch(() => null),
        fetch("/api/inspections").catch(() => null),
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
        fetch("/api/fire-extinguishers").catch(() => null),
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
      ]);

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
      if (!silent) setLoading(false);
    }
  }, [authHeaders, user?.id, user?.role]);

  useEffect(() => {
    loadDashboardData(false);
    const pollId = setInterval(() => loadDashboardData(true), 25000);
    return () => clearInterval(pollId);
  }, [loadDashboardData]);

  // Real-time SSE listener for GPS location & security post updates
  useEffect(() => {
    const es = new EventSource("/api/radar/stream");
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    const handleLiveRefresh = () => {
      loadDashboardData(true);
    };
    es.addEventListener("location_ping", handleLiveRefresh);
    es.addEventListener("attendance_checkin", handleLiveRefresh);
    es.addEventListener("attendance_checkout", handleLiveRefresh);
    es.addEventListener("security_post_updated", handleLiveRefresh);
    es.addEventListener("branch_updated", handleLiveRefresh);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [loadDashboardData]);

  // Derived Real Metrics (Zero Dummy Data)
  const onDutyEmployees = useMemo(
    () => liveEmployees.filter((e) => e.isLiveTracking),
    [liveEmployees]
  );
  const insideZoneEmployees = useMemo(
    () => onDutyEmployees.filter((e) => e.coords && e.isWithinRadar),
    [onDutyEmployees]
  );
  const outsideZoneEmployees = useMemo(
    () => onDutyEmployees.filter((e) => e.coords && !e.isWithinRadar),
    [onDutyEmployees]
  );

  // On duty count: live tracked guards if any, otherwise checked-in today minus checked out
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
    if (outsideZoneEmployees.length > 0 || pendingExitAlerts.length > 0 || criticalOrHighIncidents.some((i) => i.severity === "حرجة")) {
      return {
        label: "تنبيه أمني نشط — يتطلب متابعة فورية",
        tone: "critical" as const,
        detail:
          outsideZoneEmployees.length > 0
            ? `${outsideZoneEmployees.length} فرد خارج النطاق الجغرافي حالياً`
            : pendingExitAlerts.length > 0
            ? `${pendingExitAlerts.length} تنبيه خروج بدون بصمة بانتظار المراجعة`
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
    if (onDutyCount > 0) {
      return {
        label: "الحالة الأمنية مستقرة ومؤمنة الآن",
        tone: "stable" as const,
        detail: `${onDutyCount} أفراد على رأس العمل داخل نطاق ${activeBranch.radiusMeters}م`,
      };
    }
    if (attendanceStats.totalForce === 0) {
      return {
        label: "بانتظار تسجيل الموظفين",
        tone: "ready" as const,
        detail: `لا توجد بيانات حضور حالياً · الورديات المعرفة: ${shifts.length} · أضف الموظفين للبدء بالرصد المباشر`,
      };
    }
    return {
      label: "النظام في حالة جاهزية — بانتظار تسجيل حضور الوردية",
      tone: "ready" as const,
      detail: `إجمالي القوة المسجلة: ${attendanceStats.totalForce} · الورديات النشطة: ${shifts.length}`,
    };
  }, [
    outsideZoneEmployees.length,
    pendingExitAlerts.length,
    criticalOrHighIncidents,
    openIncidents.length,
    urgentRisks.length,
    pendingLeaveCount,
    pendingFingerprintCount,
    onDutyCount,
    activeBranch.radiusMeters,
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
        isConfigured: Boolean(matched?.isConfigured && matched.lat !== null && matched.lng !== null),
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
      const guardsHere = onDutyEmployees.filter(
        (e) => e.nearestPostId === site.post?.id || e.nearestPostName === site.name
      );

      let statusLabel =
        attendanceStats.totalForce === 0 ? "بانتظار تسجيل الموظفين" : "بانتظار التثبيت على الخريطة";
      let statusTone: "ok" | "warn" | "info" | "muted" = "muted";

      if (hasOpenIncident || hasUrgentRisk) {
        statusLabel = "تنبيه ميداني نشط";
        statusTone = "warn";
      } else if (guardsHere.length > 0) {
        statusLabel =
          site.name.endsWith("ة") || site.name.includes("البوابة")
            ? `مؤمنة (${guardsHere.length} فرد)`
            : `مؤمن (${guardsHere.length} فرد)`;
        statusTone = "ok";
      } else if (site.isConfigured && insideZoneEmployees.length > 0) {
        statusLabel =
          site.name.endsWith("ة") || site.name.includes("البوابة") ? "مؤمنة" : "مؤمن";
        statusTone = "ok";
      } else if (site.isConfigured) {
        statusLabel =
          attendanceStats.totalForce === 0 ? "مُثبّت · لا توجد بيانات حضور" : "مُثبّت · جاهز للتغطية";
        statusTone = "info";
      }

      return {
        ...site,
        statusLabel,
        statusTone,
        guardsCount: guardsHere.length,
      };
    });
  }, [securityPosts, openIncidents, urgentRisks, onDutyEmployees, insideZoneEmployees.length, attendanceStats.totalForce]);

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
      { id: "circulars", label: "التعاميم الرسمية", icon: FileText },
      { id: "equipment", label: "معدات السلامة", icon: FireExtinguisher, badge: extinguishersCount > 0 ? extinguishersCount : undefined },
      { id: "completed_tours", label: "الجولات المنجزة", icon: ClipboardCheck },
      { id: "incidents", label: "الحوادث", icon: ShieldAlert, badge: openIncidents.length > 0 ? openIncidents.length : undefined },
      { id: "violations", label: "المخالفات", icon: AlertTriangle, badge: violationsCount > 0 ? violationsCount : undefined },
      { id: "fingerprint_corrections", label: "طلبات تعديل البصمة", icon: Fingerprint, badge: pendingFingerprintCount > 0 ? pendingFingerprintCount : undefined },
      { id: "leave_permissions", label: "استئذانات الأفراد", icon: FileClock, badge: pendingLeaveCount > 0 ? pendingLeaveCount : undefined },
      { id: "shifts", label: "الورديات", icon: CalendarDays },
      { id: "radar", label: "رادار الحضور GPS", icon: Radar },
      { id: "reports", label: "التقارير والإحصائيات", icon: BarChart3 },
      { id: "support", label: "الدعم والمساعدة", icon: Headphones },
    ];
    return items.filter((item) => canAccessTab(user, item.id)).slice(0, 10);
  }, [
    user,
    extinguishersCount,
    openIncidents.length,
    violationsCount,
    pendingFingerprintCount,
    pendingLeaveCount,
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

  return (
    <div
      dir="rtl"
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 font-sans overflow-y-auto transition-colors"
    >
      <div className="p-3 sm:p-4 lg:p-5 space-y-3.5 max-w-[1440px] mx-auto">
        {/* ============================================================== */}
        {/* 1. لوحة حالة الأمن الآن (Security Status Now Strip)            */}
        {/* ============================================================== */}
        <section
          aria-label="حالة الأمن الآن"
          className="rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] px-3.5 py-2.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-2.5"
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
              نطاق {activeBranch.radiusMeters}م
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

        {/* ============================================================== */}
        {/* 2. بطاقات إحصائيات الحضور والغياب والتأخير (4 KPI Cards)      */}
        {/* ============================================================== */}
        <section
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
                  : `داخل النطاق: ${insideZoneEmployees.length}`}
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

        {/* ============================================================== */}
        {/* 3. MIDDLE ROW: حالة المواقع الثلاثة + الرادار GPS + الدوائر    */}
        {/* ============================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Right Panel (RTL): حالة المواقع الثلاثة (3 cols) */}
          <div className="lg:col-span-3 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>حالة المواقع</span>
              </h2>
              <button
                type="button"
                onClick={() => safeNavigate("radar", "site_handover")}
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
                  onClick={() => safeNavigate("radar", "site_handover")}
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
                        <MapPin className="w-3.5 h-3.5" />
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

          {/* Center Panel (RTL): الرادار الأمني - التتبع المباشر GPS (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-[#cadce9] dark:border-cyan-500/30 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#143554]">
              <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <Radar className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>الرادار الأمني - التتبع المباشر (GPS)</span>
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
                  onClick={() => safeNavigate("radar")}
                  className="font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  فتح الخريطة الكاملة
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 flex-1 items-stretch">
              {/* Live Employee Locations List */}
              <div className="md:col-span-5 flex flex-col justify-between gap-2">
                <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[210px] pl-0.5">
                  {liveEmployees.filter((e) => e.isLiveTracking || e.coords !== null).length === 0 ? (
                    <div className="h-full min-h-[160px] rounded-xl border border-dashed border-slate-200 dark:border-[#184468] bg-slate-50/70 dark:bg-[#061628] p-3 flex flex-col items-center justify-center text-center">
                      <Satellite className="w-6 h-6 text-[#0891b2] dark:text-cyan-300 mb-1.5" />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        بانتظار تسجيل الموظفين
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {attendanceStats.totalForce === 0
                          ? "لا توجد بيانات مواقع فعلية حالياً. يظهر الأفراد تلقائياً بعد إضافتهم وتسجيل حضورهم."
                          : "لا يوجد أفراد نشطون بالبصمة حالياً. يظهر موقع كل موظف تلقائياً فور تسجيل الحضور."}
                      </p>
                    </div>
                  ) : (
                    liveEmployees
                      .filter((e) => e.isLiveTracking || e.coords !== null)
                      .slice(0, 5)
                      .map((emp) => {
                        const statusText =
                          emp.attendanceStatus === "left"
                            ? "تم الانصراف"
                            : emp.isWithinRadar
                            ? emp.nearestPostName
                              ? `في الموقع · ${emp.nearestPostName}`
                              : "في الموقع"
                            : `خارج النطاق (${emp.distanceMeters ?? "--"}م)`;

                        const isOutside = emp.isLiveTracking && emp.coords && !emp.isWithinRadar;
                        const isInside = emp.isLiveTracking && emp.isWithinRadar;

                        return (
                          <button
                            key={emp.userId}
                            type="button"
                            onClick={() => safeNavigate("radar")}
                            className="w-full text-right px-2.5 py-2 rounded-xl border border-slate-100 dark:border-[#143554] bg-[#f7fbfe] dark:bg-[#0b243f] hover:border-cyan-400 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {emp.userName}
                              </div>
                              <div
                                className={`text-[10.5px] font-semibold truncate tabular-nums ${
                                  isOutside
                                    ? "text-rose-600 dark:text-rose-400"
                                    : isInside
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {statusText}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                isOutside
                                  ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                                  : isInside
                                  ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {emp.distanceMeters !== null ? `${emp.distanceMeters}م` : "--"}
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => safeNavigate("radar", "site_handover")}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#e4f3fa] hover:bg-[#d2ecf8] dark:bg-[#0d2e4e] dark:hover:bg-[#133b63] border border-cyan-300/70 dark:border-cyan-500/35 text-[#0369a1] dark:text-cyan-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>عرض الكل</span>
                </button>
              </div>

              {/* Embedded Live Satellite / Radar Map */}
              <div className="md:col-span-7 relative rounded-xl overflow-hidden border border-slate-200 dark:border-cyan-500/30 bg-[#06182c] min-h-[215px]">
                {mapsApiKey ? (
                  <APIProvider apiKey={mapsApiKey} language="ar" region="SA">
                    <GoogleMap
                      id="dashboard-mini-radar-map"
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                      defaultCenter={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                      defaultZoom={17}
                      mapTypeId="hybrid"
                      disableDefaultUI={true}
                      gestureHandling="cooperative"
                      style={{ width: "100%", height: "100%", minHeight: "215px" }}
                    >
                      <DashboardRadarMapController
                        center={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                        zoomRequest={zoomRequest}
                        onStatusChange={setMapsStatus}
                      />

                      <Circle
                        center={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                        radius={activeBranch.radiusMeters}
                        fillColor="#06b6d4"
                        fillOpacity={0.18}
                        strokeColor="#22d3ee"
                        strokeOpacity={0.95}
                        strokeWeight={2}
                      />

                      {/* Branch HQ Marker */}
                      <AdvancedMarker
                        position={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                        title={activeBranch.name}
                        onClick={() => safeNavigate("radar")}
                      >
                        <div className="w-9 h-9 rounded-full bg-[#07263f]/95 border-2 border-cyan-300 text-cyan-200 flex items-center justify-center shadow-lg">
                          <Building2 className="w-4 h-4" />
                        </div>
                      </AdvancedMarker>

                      {/* Configured Security Posts */}
                      {securityPosts
                        .filter((p) => p.isConfigured && p.lat !== null && p.lng !== null)
                        .map((post) => (
                          <AdvancedMarker
                            key={post.id}
                            position={{ lat: post.lat!, lng: post.lng! }}
                            title={post.name}
                            onClick={() => safeNavigate("radar")}
                          >
                            <div className="px-1.5 py-0.5 rounded bg-[#06182c]/90 border border-amber-400/70 text-amber-300 text-[9px] font-bold shadow">
                              {post.name}
                            </div>
                          </AdvancedMarker>
                        ))}

                      {/* Real Live Employee Markers */}
                      {liveEmployees
                        .filter((e) => e.coords !== null && e.isLiveTracking)
                        .map((emp) => (
                          <AdvancedMarker
                            key={emp.userId}
                            position={emp.coords!}
                            title={`${emp.userName} (${emp.distanceMeters ?? "--"}م)`}
                            onClick={() => safeNavigate("radar")}
                          >
                            <div
                              className={`w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow-md ${
                                emp.isWithinRadar ? "bg-emerald-500" : "bg-rose-600"
                              }`}
                            >
                              <Users className="w-3.5 h-3.5 text-white" />
                            </div>
                          </AdvancedMarker>
                        ))}
                    </GoogleMap>
                  </APIProvider>
                ) : (
                  <div className="h-full min-h-[215px] flex flex-col items-center justify-center p-4 text-center text-slate-200 bg-[#06182c]">
                    <div className="w-24 h-24 rounded-full border border-cyan-400/40 bg-cyan-500/10 flex items-center justify-center relative mb-2">
                      <div className="w-14 h-14 rounded-full border border-cyan-400/60 bg-cyan-500/15 flex items-center justify-center">
                        <Building2 className="w-6 h-6 text-cyan-300" />
                      </div>
                    </div>
                    <span className="text-xs font-bold text-white">
                      مركز الرادار ({activeBranch.radiusMeters}م)
                    </span>
                    <span className="text-[10.5px] font-mono tabular-nums text-cyan-300 mt-0.5" dir="ltr">
                      {activeBranch.lat.toFixed(5)}, {activeBranch.lng.toFixed(5)}
                    </span>
                  </div>
                )}

                {/* Waiting for Employees Map Banner when no live GPS positions exist */}
                {onDutyEmployees.filter((e) => e.coords !== null).length === 0 && (
                  <div className="absolute top-2.5 right-2.5 left-2.5 z-10 pointer-events-none flex justify-center">
                    <div className="bg-[#06182c]/90 backdrop-blur-xs border border-cyan-400/50 text-cyan-100 px-3 py-1.5 rounded-xl shadow-lg flex items-center gap-2 text-[11px] font-bold">
                      <Radar className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span>بانتظار تسجيل الموظفين</span>
                    </div>
                  </div>
                )}

                {/* Zoom + / - Controls */}
                {mapsApiKey && mapsStatus === APILoadingStatus.LOADED && (
                  <div className="absolute bottom-2.5 left-2.5 z-10 flex flex-col rounded-xl overflow-hidden border border-cyan-400/40 bg-[#06182c]/90 text-white shadow-lg">
                    <button
                      type="button"
                      onClick={() => setZoomRequest({ delta: 1, nonce: Date.now() })}
                      title="تكبير الخريطة"
                      aria-label="تكبير الخريطة"
                      className="w-8 h-8 flex items-center justify-center hover:bg-cyan-500/25 border-b border-cyan-400/25 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomRequest({ delta: -1, nonce: Date.now() })}
                      title="تصغير الخريطة"
                      aria-label="تصغير الخريطة"
                      className="w-8 h-8 flex items-center justify-center hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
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

        {/* ============================================================== */}
        {/* 4. BOTTOM ROW: حالة الورديات اليوم + التنبيهات والبلاغات + KPI */}
        {/* ============================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Panel 1 (Right in RTL): حالة الورديات اليوم (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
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

        {/* ============================================================== */}
        {/* 5. اختصارات سريعة للأقسام المهمة (Quick Shortcuts Bar)         */}
        {/* ============================================================== */}
        <section
          aria-label="اختصارات سريعة"
          className="rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 bg-white dark:bg-[#081d33] p-3.5 shadow-xs"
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

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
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
      </div>
    </div>
  );
};
