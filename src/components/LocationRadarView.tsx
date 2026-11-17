import React, { useState, useEffect } from "react";
import {
  Camera,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  FileText,
  Building,
  Bell,
  Check,
  X,
  Fingerprint,
  ShieldAlert,
  Eye,
  MessageSquareWarning,
  Image as ImageIcon,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import {
  BranchLocation,
  ShiftHandover,
  RadarNotification,
  ShiftType,
  RadarExitAlert,
} from "../types";
import { useSyncRefresh } from "../utils/syncBus";
import {
  LiveCameraCaptureModal,
  LiveCameraCapturePayload,
} from "./LiveCameraCaptureModal";
import { OFFICIAL_HANDOVER_SIGN } from "../constants/officialHandoverSign";

type PendingCameraTask =
  | { type: "direct_takeover" }
  | { type: "initiate_handover" }
  | { type: "confirm_takeover"; handoverId: string };

export const LocationRadarView: React.FC<{
  isManager: boolean;
  focusExitAlertsSignal?: number;
  onExitAlertsUpdated?: () => void;
}> = ({ isManager, focusExitAlertsSignal, onExitAlertsUpdated }) => {
  const { user } = useAuth();
  const { branding } = useSettings();

  // Branches, Handovers, Notifications & Alerts State
  const [branches, setBranches] = useState<BranchLocation[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("branch-jeddah-hq");
  const [loading, setLoading] = useState(true);

  const [handovers, setHandovers] = useState<ShiftHandover[]>([]);
  const [notifications, setNotifications] = useState<RadarNotification[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [exitAlerts, setExitAlerts] = useState<RadarExitAlert[]>([]);
  const [pendingExitCount, setPendingExitCount] = useState<number>(0);
  const [exitAlertsFilter, setExitAlertsFilter] = useState<"all" | "pending_review" | "closed">("all");
  const [reviewingAlertId, setReviewingAlertId] = useState<string | null>(null);
  const [reviewSeverity, setReviewSeverity] = useState<"بسيطة" | "متوسطة" | "جسيمة">("متوسطة");
  const [reviewAmountSar, setReviewAmountSar] = useState<number>(0);
  const [reviewNote, setReviewNote] = useState<string>("");
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);

  // Active Sub-Tab
  const [activeSubTab, setActiveSubTab] = useState<
    "radar_action" | "pending_takeovers" | "audit_log" | "exit_alerts" | "notifications"
  >(focusExitAlertsSignal ? "exit_alerts" : "radar_action");

  useEffect(() => {
    if (focusExitAlertsSignal && focusExitAlertsSignal > 0) {
      setActiveSubTab("exit_alerts");
    }
  }, [focusExitAlertsSignal]);

  // Shift Handover Form State
  const [targetReceiverId, setTargetReceiverId] = useState<string>("");
  const [selectedShiftType, setSelectedShiftType] = useState<ShiftType>("morning");
  const [selectedShiftName, setSelectedShiftName] = useState<string>("الوردية الصباحية (أ)");
  const [handoverNotes, setHandoverNotes] = useState<string>(
    "تم التحقق من سلامة الموقع وكافة الأجهزة والمنافذ والمفاتيح."
  );
  const [checklist, setChecklist] = useState({
    perimeterSecured: true,
    keysHandedOver: true,
    walkieTalkiesCharged: true,
    emergencyExitsClear: true,
    camerasFunctional: true,
  });

  // Live Direct Camera Modal Task
  const [cameraTask, setCameraTask] = useState<PendingCameraTask | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Cancel confirmation modal (no window.confirm)
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Photo Inspection & Manager Review Modal
  const [inspectedHandover, setInspectedHandover] = useState<ShiftHandover | null>(null);
  const [handoverReviewNote, setHandoverReviewNote] = useState("");
  const [handoverReviewSaving, setHandoverReviewSaving] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null
  );

  const showToast = (type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const currentBranch = branches.find((b) => b.id === selectedBranchId) ||
    branches[0] || {
      id: "branch-jeddah-hq",
      name: branding.organizationName || "الموقع الرسمي المعتمد للمنشأة",
      code: "RSN-HQ-01",
      district: "الموقع المعتمد",
      city: "المملكة العربية السعودية",
      lat: 21.5433,
      lng: 39.1728,
      radiusMeters: 50,
    };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [branchesRes, handoversRes, usersRes, notifsRes, exitAlertsRes] = await Promise.all([
        fetch("/api/radar/branches", { cache: "no-store" }),
        fetch("/api/radar/handovers", { cache: "no-store" }),
        fetch("/api/employees", { cache: "no-store" }),
        fetch(
          `/api/radar/notifications?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(
            user?.id || ""
          )}`,
          {
            cache: "no-store",
            headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
          }
        ),
        user?.id
          ? fetch(
              `/api/radar/exit-alerts?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(
                user?.id || ""
              )}`,
              {
                cache: "no-store",
                headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
              }
            )
          : Promise.resolve(null),
      ]);

      const branchesData = branchesRes.ok ? await branchesRes.json() : {};
      const handoversData = handoversRes.ok ? await handoversRes.json() : {};
      const usersData = usersRes.ok ? await usersRes.json() : {};
      const notifsData = notifsRes.ok ? await notifsRes.json() : {};
      const exitAlertsData = exitAlertsRes && exitAlertsRes.ok ? await exitAlertsRes.json() : null;

      if (branchesData.branches) {
        setBranches(branchesData.branches);
        if (branchesData.defaultBranchId) {
          setSelectedBranchId((prev) => prev || branchesData.defaultBranchId);
        }
      }
      if (handoversData.handovers) {
        setHandovers(handoversData.handovers);
      }
      const employeeList = usersData.employees || usersData.users || [];
      if (Array.isArray(employeeList)) {
        setEmployees(employeeList.filter((u: any) => u.status === "active"));
      }
      if (notifsData.notifications) {
        setNotifications(notifsData.notifications);
      }
      if (exitAlertsData && Array.isArray(exitAlertsData.alerts)) {
        setExitAlerts(exitAlertsData.alerts);
        setPendingExitCount(Number(exitAlertsData.pendingCount || 0));
      }
    } catch {
      if (!silent) showToast("error", "فشل جلب بيانات الاستلام والتسليم.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useSyncRefresh(
    ["radar", "branches", "security_posts", "settings", "employees", "site_handovers", "notifications"],
    () => {
      void loadData(true);
    },
    true
  );

  useEffect(() => {
    void loadData(false);

    const interval = setInterval(() => {
      void loadData(true);
    }, 15000);

    let es: EventSource | null = null;
    if (user?.id && user.status === "active" && !user.isArchived) {
      try {
        es = new EventSource(
          `/api/radar/stream?userId=${encodeURIComponent(user.id)}&role=${encodeURIComponent(user.role)}`
        );
        es.addEventListener("branch_location_updated", (ev: MessageEvent) => {
          try {
            const parsed = JSON.parse(ev.data || "{}");
            const updatedBranch = parsed?.branch;
            if (updatedBranch) {
              setBranches((prev) =>
                prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b))
              );
            }
          } catch {
            // ignore
          }
        });
      } catch {
        // ignore
      }
    }

    return () => {
      es?.close();
      clearInterval(interval);
    };
  }, [user?.id, user?.role, user?.status, user?.isArchived]);

  // Derive latest takeover & handover timestamps automatically (read-only)
  const formatPartyDateTime = (
    party?: { time?: string; date?: string; capturedAt?: string; timeZone?: string } | null,
    fallbackIso?: string
  ) => {
    if (!party) return null;
    if (party.timeZone && party.date && party.time) {
      return { date: party.date, time: party.time.slice(0, 5) };
    }
    const iso = party.capturedAt || fallbackIso;
    if (iso) {
      const dt = new Date(iso);
      if (!Number.isNaN(dt.getTime())) {
        const parts = new Intl.DateTimeFormat("en-US", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).formatToParts(dt);
        const map: Record<string, string> = {};
        for (const p of parts) {
          if (p.type !== "literal") map[p.type] = p.value;
        }
        const hour = map.hour === "24" ? "00" : map.hour || "00";
        return {
          date: `${map.year}-${map.month}-${map.day}`,
          time: `${hour}:${map.minute || "00"}`,
        };
      }
    }
    const dateStr = party.date || "";
    const timeStr = (party.time || "").slice(0, 5);
    if (!dateStr && !timeStr) return null;
    return { date: dateStr || "--", time: timeStr || "--:--" };
  };

  const latestTakeoverItem = handovers.find((h) => h.takeoverUser && h.status === "completed") || null;
  const latestHandoverItem =
    handovers.find((h) => h.handoverUser && h.handoverUser.userId && h.id) || null;

  const latestTakeoverTime = latestTakeoverItem
    ? formatPartyDateTime(
        latestTakeoverItem.takeoverUser,
        latestTakeoverItem.completedAt || latestTakeoverItem.createdAt
      )
    : null;
  const latestHandoverTime = latestHandoverItem
    ? formatPartyDateTime(latestHandoverItem.handoverUser, latestHandoverItem.createdAt)
    : null;

  // Open Live Direct Camera for Direct Shift Takeover
  const handleStartDirectTakeover = () => {
    if (!user) return;
    setCameraTask({ type: "direct_takeover" });
  };

  // Open Live Direct Camera for Shift Handover Initiation
  const handleStartInitiateHandover = () => {
    if (!user) return;
    if (!targetReceiverId) {
      showToast("error", "يرجى اختيار الموظف المستلم من القائمة أولاً.");
      return;
    }
    setCameraTask({ type: "initiate_handover" });
  };

  // Open Live Direct Camera for Confirming a Pending Takeover
  const handleStartConfirmTakeover = (handoverId: string) => {
    if (!user) return;
    setCameraTask({ type: "confirm_takeover", handoverId });
  };

  // Handle Verified Live Camera Capture Confirmation
  const handleCameraCaptureConfirmed = async (payload: LiveCameraCapturePayload) => {
    if (!user || !cameraTask) return;
    setActionLoading(true);
    try {
      if (cameraTask.type === "direct_takeover") {
        const res = await fetch("/api/radar/takeover-direct", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            branchId: currentBranch.id,
            shiftType: selectedShiftType,
            shiftName: selectedShiftName,
            userId: user.id,
            photo: payload.photo,
            captureSource: payload.captureSource,
            capturedAt: payload.capturedAt,
            timeZone: payload.timeZone,
            timezoneOffsetMinutes: payload.timezoneOffsetMinutes,
            notes: handoverNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل استلام الوردية.");
        showToast("success", data.message || "تم استلام الوردية وتوثيق الصورة المباشرة بنجاح.");
      } else if (cameraTask.type === "initiate_handover") {
        const res = await fetch("/api/radar/handovers/initiate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            branchId: currentBranch.id,
            shiftType: selectedShiftType,
            shiftName: selectedShiftName,
            handoverUserId: user.id,
            takeoverUserId: targetReceiverId,
            notes: handoverNotes,
            checklist,
            photo: payload.photo,
            captureSource: payload.captureSource,
            capturedAt: payload.capturedAt,
            timeZone: payload.timeZone,
            timezoneOffsetMinutes: payload.timezoneOffsetMinutes,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل تسليم الوردية.");
        showToast("success", data.message || "تم تسليم الوردية بالتصوير المباشر بنجاح.");
        setActiveSubTab("audit_log");
      } else if (cameraTask.type === "confirm_takeover") {
        const res = await fetch(`/api/radar/handovers/${cameraTask.handoverId}/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            takeoverUserId: user.id,
            photo: payload.photo,
            captureSource: payload.captureSource,
            capturedAt: payload.capturedAt,
            timeZone: payload.timeZone,
            timezoneOffsetMinutes: payload.timezoneOffsetMinutes,
            notes: "تم تأكيد الاستلام وتوثيق العملية بالتصوير المباشر.",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل تأكيد الاستلام.");
        showToast("success", data.message || "تم تأكيد استلام الوردية وتوثيق الصورة بنجاح.");
      }

      setCameraTask(null);
      void loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حفظ العملية.");
    } finally {
      setActionLoading(false);
    }
  };

  // Cancel Pending Handover via inline confirmation modal
  const handleConfirmCancelHandover = async () => {
    if (!cancelConfirmId || !user) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/radar/handovers/${cancelConfirmId}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل إلغاء الطلب.");
      showToast("info", "تم إلغاء الطلب بنجاح.");
      setCancelConfirmId(null);
      void loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل إلغاء الطلب.");
    } finally {
      setCancelling(false);
    }
  };

  // Manager Review on Shift Handover Photos
  const handleManagerHandoverReview = async (status: "approved" | "flagged") => {
    if (!user || !isManager || !inspectedHandover) return;
    setHandoverReviewSaving(true);
    try {
      const res = await fetch(`/api/radar/handovers/${inspectedHandover.id}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          reviewStatus: status,
          reviewNote: handoverReviewNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر حفظ مراجعة المدير.");

      showToast("success", data.message || "تم اعتماد مراجعة المدير للصور بنجاح.");
      setInspectedHandover(data.handover || null);
      setHandoverReviewNote("");
      void loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ المراجعة.");
    } finally {
      setHandoverReviewSaving(false);
    }
  };

  // Supervisor Review on Exit Alert (keeps historical alert review working)
  const handleReviewExitAlert = async (
    alertId: string,
    decision: "confirm_violation" | "dismiss"
  ) => {
    if (!isManager || !user) {
      showToast("error", "صلاحية مراجعة التنبيهات مخصصة للمدير فقط.");
      return;
    }

    setReviewSubmitting(true);
    try {
      const res = await fetch(`/api/radar/exit-alerts/${alertId}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          decision,
          severity: reviewSeverity,
          amountSar: reviewAmountSar,
          supervisorNote: reviewNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل مراجعة التنبيه.");

      showToast("success", data.message);
      setReviewingAlertId(null);
      setReviewNote("");
      setReviewAmountSar(0);
      setReviewSeverity("متوسطة");
      void loadData(true);
      onExitAlertsUpdated?.();
    } catch (err: any) {
      showToast("error", err?.message || "تعذر إتمام مراجعة التنبيه.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const pendingHandovers = handovers.filter((h) => {
    if (h.status !== "pending_takeover") return false;
    if (isManager) return true;
    return h.takeoverUser?.userId === user?.id || h.handoverUser.userId === user?.id;
  });

  const filteredExitAlerts = exitAlerts.filter((al) => {
    if (exitAlertsFilter === "pending_review") return al.status === "pending_review";
    if (exitAlertsFilter === "closed") return al.status !== "pending_review";
    return true;
  });

  const activeCameraActionLabel =
    cameraTask?.type === "direct_takeover"
      ? "استلام الوردية"
      : cameraTask?.type === "initiate_handover"
      ? "تسليم الوردية"
      : "تأكيد استلام الوردية";

  return (
    <div
      className="bg-[#eef5fa] dark:bg-[#051424] min-h-full p-4 md:p-6 space-y-6 max-w-7xl mx-auto font-sans text-slate-900 dark:text-slate-100 transition-colors"
      dir="rtl"
    >
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl border text-sm font-semibold transition-all ${
            toast.type === "success"
              ? "bg-[#0a2540] border-cyan-400 text-white"
              : toast.type === "error"
              ? "bg-red-700 border-red-400 text-white"
              : "bg-slate-800 border-slate-600 text-white"
          }`}
        >
          {toast.type === "success" && <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />}
          {toast.type === "error" && <AlertTriangle className="w-5 h-5 text-red-200 shrink-0" />}
          {toast.type === "info" && <Bell className="w-5 h-5 text-cyan-300 shrink-0" />}
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="mr-2 text-white/70 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 rounded-2xl p-5 md:p-6 shadow-sm relative overflow-hidden text-white">
        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
                <Camera className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg md:text-2xl font-black tracking-tight text-white flex flex-wrap items-center gap-2">
                  <span>مركز استلام وتسليم الورديات (التصوير المباشر)</span>
                  <span className="px-2.5 py-0.5 text-xs bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 rounded-lg font-bold">
                    كاميرا مباشرة إلزامية
                  </span>
                </h1>
                <p className="text-xs md:text-sm text-cyan-200/90 mt-0.5">
                  توثيق استلام وتسليم الورديات بالتقاط صورة مباشرة بالكاميرا فقط (يُمنع اختيار صور من المعرض) مع تسجيل الوقت والتاريخ تلقائياً
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs">
              <Building className="w-4 h-4 text-cyan-300" />
              <span className="text-cyan-100">الموقع المعتمد:</span>
              <span className="text-white font-bold">{currentBranch.name}</span>
            </div>

            <button
              onClick={() => void loadData(false)}
              disabled={loading}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-cyan-300" : ""}`} />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveSubTab("radar_action")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSubTab === "radar_action"
                ? "bg-[#0891b2] text-white font-black shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>استلام وتسليم الوردية</span>
          </button>

          <button
            onClick={() => setActiveSubTab("pending_takeovers")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all relative cursor-pointer ${
              activeSubTab === "pending_takeovers"
                ? "bg-[#0891b2] text-white font-black shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>ورديات بانتظار الاستلام</span>
            {pendingHandovers.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] bg-red-600 text-white rounded-md font-mono tabular-nums font-bold">
                {pendingHandovers.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab("audit_log")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSubTab === "audit_log"
                ? "bg-[#0891b2] text-white font-black shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>سجل الصور والاستلام والتسليم</span>
            <span className="text-[10px] opacity-80 font-mono tabular-nums">({handovers.length})</span>
          </button>

          {exitAlerts.length > 0 && (
            <button
              onClick={() => setActiveSubTab("exit_alerts")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all relative cursor-pointer ${
                activeSubTab === "exit_alerts"
                  ? "bg-[#0891b2] text-white font-black shadow-xs"
                  : pendingExitCount > 0
                  ? "bg-red-600/90 text-white hover:bg-red-600 border border-red-400"
                  : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>التنبيهات السابقة</span>
              {pendingExitCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] bg-white text-red-700 rounded-md font-mono tabular-nums font-black">
                  {pendingExitCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => setActiveSubTab("notifications")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all relative cursor-pointer ${
              activeSubTab === "notifications"
                ? "bg-[#0891b2] text-white font-black shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>إشعارات الإدارة الفورية</span>
            {notifications.filter((n) => !n.read).length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] bg-cyan-400 text-slate-950 rounded-md font-mono tabular-nums font-black">
                {notifications.filter((n) => !n.read).length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Sub-Tab 1: Shift Takeover & Handover via Live Direct Camera */}
      {activeSubTab === "radar_action" && (
        <div className="space-y-5">
          {/* Compact Auto-Recorded Takeover & Handover Time Summary Box */}
          <div className="bg-white dark:bg-[#081d33] border border-cyan-300/70 dark:border-cyan-500/30 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white">
                    ملخص وقت الاستلام والتسليم (تلقائي حسب وقت التقاط الصورة)
                  </h2>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    تُسجل الساعة والدقيقة والتاريخ تلقائياً لحظة التصوير المباشر دون إمكانية التعديل اليدوي
                  </p>
                </div>
              </div>

              {branches.length > 1 && (
                <select
                  value={currentBranch.id}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                    وقت الاستلام:
                  </span>
                  <strong className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white truncate block mt-0.5">
                    {latestTakeoverItem?.takeoverUser?.userName || "لم يُسجل استلام بعد"}
                  </strong>
                  {latestTakeoverItem && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      {latestTakeoverItem.shiftName}
                    </span>
                  )}
                </div>
                <div className="text-left font-mono tabular-nums shrink-0" dir="ltr">
                  {latestTakeoverTime ? (
                    <>
                      <strong className="text-base sm:text-lg font-black text-[#0891b2] dark:text-cyan-300 block leading-tight">
                        {latestTakeoverTime.time}
                      </strong>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                        {latestTakeoverTime.date}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-bold text-slate-400">--:--</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                    وقت التسليم:
                  </span>
                  <strong className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white truncate block mt-0.5">
                    {latestHandoverItem?.handoverUser?.userName || "لم يُسجل تسليم بعد"}
                  </strong>
                  {latestHandoverItem && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      {latestHandoverItem.shiftName}
                    </span>
                  )}
                </div>
                <div className="text-left font-mono tabular-nums shrink-0" dir="ltr">
                  {latestHandoverTime ? (
                    <>
                      <strong className="text-base sm:text-lg font-black text-[#0891b2] dark:text-cyan-300 block leading-tight">
                        {latestHandoverTime.time}
                      </strong>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                        {latestHandoverTime.date}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-bold text-slate-400">--:--</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Direct Shift Takeover Card */}
            <div className="lg:col-span-6 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      استلام الوردية الآن (تصوير مباشر)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      يفتح الكاميرا المباشرة ويسجل الوقت تلقائياً ويرسل الصورة للمدير للمراجعة
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/30 text-[#0891b2] dark:text-cyan-300 shrink-0">
                  تصوير مباشر
                </span>
              </div>

              {/* Shift Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: "morning" as ShiftType, name: "الوردية الصباحية (أ)", time: "07:00 - 15:00" },
                  { id: "evening" as ShiftType, name: "الوردية المسائية (ب)", time: "15:00 - 23:00" },
                  { id: "night" as ShiftType, name: "الوردية الليلية (ج)", time: "23:00 - 07:00" },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedShiftType(s.id);
                      setSelectedShiftName(s.name);
                    }}
                    className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                      selectedShiftType === s.id
                        ? "bg-[#0891b2] text-white border-[#0891b2] font-black shadow-xs"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:bg-cyan-50 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <div className="text-xs font-bold">{s.name}</div>
                    <div className="text-[10px] opacity-80 font-mono tabular-nums mt-0.5">
                      {s.time}
                    </div>
                  </button>
                ))}
              </div>

              {/* Official Sign Verification Policy Notice */}
              <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-3 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-3">
                <div className="w-16 h-12 rounded-lg bg-white border border-rose-200 dark:border-rose-400/40 overflow-hidden shrink-0">
                  <img
                    src={OFFICIAL_HANDOVER_SIGN.imageUrl}
                    alt={OFFICIAL_HANDOVER_SIGN.titleAr}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-[#0a2540] dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                    <span>اللوحة الرسمية المعتمدة لتصوير الاستلام والتسليم: {OFFICIAL_HANDOVER_SIGN.titleAr}</span>
                  </div>
                  <p className="leading-relaxed">
                    التوثيق يتم بالتقاط صورة حقيقية مباشرة بكاميرا الجوال للوحة الموضحة — يُمنع اختيار أو إرفاق أي صور من المعرض نهائياً.
                  </p>
                </div>
              </div>

              {/* Direct Takeover Button */}
              <button
                type="button"
                onClick={handleStartDirectTakeover}
                disabled={actionLoading}
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-xs bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white active:scale-[0.99] cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-5 h-5 shrink-0" />
                <span>استلام {selectedShiftName} (فتح الكاميرا المباشرة)</span>
              </button>
            </div>

            {/* Shift Handover Form */}
            <div className="lg:col-span-6 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    تسليم الوردية لموظف مستلم (تصوير مباشر)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    يفتح الكاميرا المباشرة عند التسليم، ثم يفتحها المستلم عند تأكيد الاستلام
                  </p>
                </div>
              </div>

              {/* Select Receiver Employee */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                  <span>اسم الموظف المستلم (من قائمة الموظفين):</span>
                  <span className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-bold">
                    إلزامي
                  </span>
                </label>
                <select
                  value={targetReceiverId}
                  onChange={(e) => setTargetReceiverId(e.target.value)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 transition-colors"
                >
                  <option value="">-- اختر الموظف المستلم من الفريق --</option>
                  {employees
                    .filter((e) => e.id !== user?.id)
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId} - {emp.title || "فرد أمن"})
                      </option>
                    ))}
                </select>
              </div>

              {/* Security Handover Checklist */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  قائمة التحقق الأمنية للتسليم:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {[
                    { key: "perimeterSecured", label: "محيط المبنى والبوابات مؤمنة" },
                    { key: "keysHandedOver", label: "مفاتيح المكاتب وغرفة التحكم سُلّمت" },
                    { key: "walkieTalkiesCharged", label: "أجهزة اللاسلكي مشحونة وتعمل" },
                    { key: "emergencyExitsClear", label: "مسارات ومخارج الطوارئ سالكة" },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2]/50 cursor-pointer select-none text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={(checklist as any)[item.key]}
                        onChange={(e) =>
                          setChecklist({ ...checklist, [item.key]: e.target.checked })
                        }
                        className="rounded accent-[#0891b2]"
                      />
                      <span className="text-slate-700 dark:text-slate-200 font-medium">
                        {item.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Handover Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  ملاحظات الاستلام والتسليم والعهدة:
                </label>
                <textarea
                  rows={2}
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="أدخل أي ملاحظات خاصة بالوردية أو العهد المسلمة..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 transition-colors"
                />
              </div>

              {/* Initiate Handover Button */}
              <button
                type="button"
                onClick={handleStartInitiateHandover}
                disabled={actionLoading || !targetReceiverId}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-xs ${
                  targetReceiverId
                    ? "bg-[#0891b2] hover:bg-[#0284c7] text-white active:scale-[0.99] cursor-pointer"
                    : "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#163d61] cursor-not-allowed"
                }`}
              >
                <Camera className="w-5 h-5 shrink-0" />
                <span>
                  {targetReceiverId
                    ? "بدء تسليم الوردية (فتح الكاميرا المباشرة)"
                    : "اختر الموظف المستلم أولاً"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Pending Takeovers */}
      {activeSubTab === "pending_takeovers" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div>
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>الورديات المعلقة بانتظار تأكيد الاستلام بالكاميرا</span>
                <span className="px-2.5 py-0.5 text-xs bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 rounded-lg font-mono tabular-nums font-bold">
                  {pendingHandovers.length} معلقة
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                لا يكتمل التسليم إلا بعد التقاط الموظف المستلم صورة مباشرة بالكاميرا وتوثيق وقت الاستلام تلقائياً
              </p>
            </div>

            <button
              onClick={() => void loadData(false)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
              <span>تحديث القائمة</span>
            </button>
          </div>

          {pendingHandovers.length === 0 ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                لا توجد ورديات معلقة حالياً
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                كافة الورديات مستلمة وموثقة بالكامل، أو لم يقم أي زميل ببدء عملية تسليم موجهة إليك.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingHandovers.map((h) => {
                const isTargetReceiver = h.takeoverUser?.userId === user?.id || isManager;
                const handoverDt = formatPartyDateTime(h.handoverUser, h.createdAt);
                return (
                  <div
                    key={h.id}
                    className="bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 shadow-xs space-y-4 relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono tabular-nums text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35">
                          {h.code}
                        </span>
                        <h3 className="text-base font-black text-slate-900 dark:text-white">
                          {h.shiftName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{h.branchName}</p>
                      </div>

                      <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35">
                        بانتظار تأكيد المستلم
                      </span>
                    </div>

                    {/* Parties & Auto Time */}
                    <div className="grid grid-cols-2 gap-3 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-3 rounded-xl">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] block">
                          الموظف المسلّم:
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {h.handoverUser.userName}
                        </span>
                        {handoverDt && (
                          <span
                            className="text-[10px] text-[#0891b2] dark:text-cyan-300 block font-mono tabular-nums font-semibold"
                            dir="ltr"
                          >
                            وقت التسليم: {handoverDt.time} • {handoverDt.date}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] block">
                          الموظف المستلم المعين:
                        </span>
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          {h.takeoverUser?.userName || "غير محدد"}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono tabular-nums">
                          {h.takeoverUser?.employeeId}
                        </span>
                      </div>
                    </div>

                    {/* Handover Live Photo Preview */}
                    {h.handoverUser.photo && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedHandover(h);
                            setHandoverReviewNote(h.managerReviewNote || "");
                          }}
                          className="w-16 h-16 rounded-xl overflow-hidden border border-cyan-400/50 bg-black cursor-pointer relative"
                          title="عرض صورة التسليم المباشرة"
                        >
                          <img
                            src={h.handoverUser.photo}
                            alt="صورة التسليم"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[9px] text-cyan-200 text-center">
                            مباشرة
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Notes */}
                    {h.notes && (
                      <div className="text-xs bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-300">
                        <span className="text-slate-500 dark:text-slate-400 font-bold block text-[10px] mb-0.5">
                          ملاحظات التسليم:
                        </span>
                        {h.notes}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="pt-3 border-t border-slate-100 dark:border-[#163d61] flex flex-wrap items-center justify-between gap-2">
                      {(h.handoverUser.userId === user?.id || isManager) && (
                        <button
                          type="button"
                          onClick={() => setCancelConfirmId(h.id)}
                          className="px-3 py-2 rounded-xl text-xs font-bold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                        >
                          إلغاء الطلب
                        </button>
                      )}

                      {isTargetReceiver && (
                        <button
                          type="button"
                          onClick={() => handleStartConfirmTakeover(h.id)}
                          disabled={actionLoading}
                          className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs bg-[#0891b2] hover:bg-[#0284c7] text-white cursor-pointer disabled:opacity-60"
                        >
                          <Camera className="w-4 h-4" />
                          <span>تأكيد واستلام الوردية (تصوير مباشر)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 3: Full Audit Log with Photos & Manager Review */}
      {activeSubTab === "audit_log" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div>
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>سجل صور وعمليات استلام وتسليم الورديات</span>
                <span className="px-2.5 py-0.5 text-xs bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-lg font-mono tabular-nums font-bold">
                  {handovers.length} سجل موثق
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                جميع العمليات موثقة بالصور المباشرة وأوقات الاستلام والتسليم المسجلة تلقائياً
              </p>
            </div>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
              <span>طباعة / تصدير السجل</span>
            </button>
          </div>

          <div className="space-y-3">
            {handovers.length === 0 ? (
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد عمليات مسجلة حتى الآن.
              </div>
            ) : (
              handovers.map((item) => {
                const handoverDt = formatPartyDateTime(item.handoverUser, item.createdAt);
                const takeoverDt = formatPartyDateTime(
                  item.takeoverUser,
                  item.completedAt || item.createdAt
                );
                const reviewStatus = item.managerReviewStatus || "pending";
                const hasAnyPhoto = Boolean(
                  item.handoverUser.photo || item.takeoverUser?.photo
                );

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums font-bold text-xs text-[#0891b2] dark:text-cyan-300 px-2 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-500/30">
                          {item.code}
                        </span>
                        <strong className="text-sm font-black text-slate-900 dark:text-white">
                          {item.shiftName}
                        </strong>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          • {item.branchName}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.status === "completed" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>مكتمل وموثق</span>
                          </span>
                        )}
                        {item.status === "pending_takeover" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                            <Clock className="w-3 h-3" />
                            <span>بانتظار التأكيد</span>
                          </span>
                        )}
                        {item.status === "cancelled" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30">
                            <X className="w-3 h-3" />
                            <span>ملغى</span>
                          </span>
                        )}

                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${
                            reviewStatus === "approved"
                              ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/35"
                              : reviewStatus === "flagged"
                              ? "text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-500/35"
                              : "text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-500/35"
                          }`}
                        >
                          {reviewStatus === "approved"
                            ? "معتمد من المدير"
                            : reviewStatus === "flagged"
                            ? "توجد ملاحظة مراجعة"
                            : "بانتظار مراجعة المدير"}
                        </span>
                      </div>
                    </div>

                    {/* Compact Read-Only Parties + Auto Takeover / Handover Times + Photos */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* Handover Party (التسليم) */}
                      <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-3 flex items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                            المسلّم (التسليم)
                          </span>
                          <div className="font-black text-slate-900 dark:text-white flex items-center gap-1 truncate">
                            <UserCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                            <span>{item.handoverUser.userName}</span>
                          </div>
                          {handoverDt && (
                            <div className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 tabular-nums">
                              وقت التسليم:{" "}
                              <span className="font-mono" dir="ltr">
                                {handoverDt.time} • {handoverDt.date}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.handoverUser.photo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedHandover(item);
                                setHandoverReviewNote(item.managerReviewNote || "");
                              }}
                              className="w-14 h-14 rounded-lg overflow-hidden border border-cyan-400/50 bg-black cursor-pointer relative"
                              title="معاينة صورة التسليم"
                            >
                              <img
                                src={item.handoverUser.photo}
                                alt="صورة التسليم"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-cyan-200 text-center">
                                مباشرة
                              </span>
                            </button>
                          ) : (
                            <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 dark:border-[#184468] flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-4 h-4 opacity-50" />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Takeover Party (الاستلام) */}
                      <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-3 flex items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                            المستلم (الاستلام)
                          </span>
                          {item.takeoverUser ? (
                            <>
                              <div className="font-black text-slate-900 dark:text-white flex items-center gap-1 truncate">
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>{item.takeoverUser.userName}</span>
                              </div>
                              {takeoverDt ? (
                                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                  وقت الاستلام:{" "}
                                  <span className="font-mono" dir="ltr">
                                    {takeoverDt.time} • {takeoverDt.date}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-amber-600 dark:text-amber-300 font-bold">
                                  بانتظار تصوير المستلم
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 italic">بانتظار تحديد مستلم</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.takeoverUser?.photo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedHandover(item);
                                setHandoverReviewNote(item.managerReviewNote || "");
                              }}
                              className="w-14 h-14 rounded-lg overflow-hidden border border-cyan-400/50 bg-black cursor-pointer relative"
                              title="معاينة صورة الاستلام"
                            >
                              <img
                                src={item.takeoverUser.photo}
                                alt="صورة الاستلام"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-cyan-200 text-center">
                                مباشرة
                              </span>
                            </button>
                          ) : (
                            <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 dark:border-[#184468] flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-4 h-4 opacity-50" />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <p className="text-slate-600 dark:text-slate-300 truncate max-w-xl">
                        {item.notes || "لا توجد ملاحظات إضافية"}
                      </p>

                      {hasAnyPhoto && (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedHandover(item);
                            setHandoverReviewNote(item.managerReviewNote || "");
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isManager ? "معاينة ومراجعة الصور" : "عرض الصور والتفاصيل"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Historical Alerts Review (Only shown when alerts exist) */}
      {activeSubTab === "exit_alerts" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
                  <span>سجل التنبيهات السابقة</span>
                  <span className="px-2.5 py-0.5 text-xs bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-lg font-mono tabular-nums font-bold">
                    {pendingExitCount} بانتظار المراجعة
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "all" as const, label: `الكل (${exitAlerts.length})` },
                  { id: "pending_review" as const, label: "بانتظار المراجعة" },
                  { id: "closed" as const, label: "مغلقة" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setExitAlertsFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      exitAlertsFilter === f.id
                        ? "bg-[#0891b2] text-white border-[#0891b2]"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredExitAlerts.map((alert) => {
            const isPending = alert.status === "pending_review";
            const isReviewOpen = reviewingAlertId === alert.id;

            return (
              <div
                key={alert.id}
                className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468]">
                      {alert.code}
                    </span>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {alert.employeeName} ({alert.employeeId})
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-[#0891b2] dark:text-cyan-300">
                    {alert.violationStatus}
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-4">
                  <span>
                    التاريخ والوقت: {alert.date} — {alert.exitTime}
                  </span>
                  <span className="flex items-center gap-1">
                    <Fingerprint className="w-3.5 h-3.5 text-[#0891b2]" />
                    <span>{alert.fingerprintStatus}</span>
                  </span>
                </div>

                {isManager && isPending && (
                  <div className="pt-2 border-t border-slate-100 dark:border-[#163d61]">
                    {!isReviewOpen ? (
                      <button
                        type="button"
                        onClick={() => setReviewingAlertId(alert.id)}
                        className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
                      >
                        مراجعة وإغلاق التنبيه
                      </button>
                    ) : (
                      <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <select
                            value={reviewSeverity}
                            onChange={(e) => setReviewSeverity(e.target.value as any)}
                            className="bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 font-bold"
                          >
                            <option value="بسيطة">بسيطة</option>
                            <option value="متوسطة">متوسطة</option>
                            <option value="جسيمة">جسيمة</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            value={reviewAmountSar}
                            onChange={(e) => setReviewAmountSar(Number(e.target.value))}
                            className="bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 font-mono"
                            placeholder="الجزاء بالريال (اختياري)"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="ملاحظة المراجعة..."
                          className="w-full bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReviewingAlertId(null)}
                            className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-[#06182c] text-xs font-bold cursor-pointer"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            disabled={reviewSubmitting}
                            onClick={() => void handleReviewExitAlert(alert.id, "dismiss")}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            إغلاق بدون مخالفة
                          </button>
                          <button
                            type="button"
                            disabled={reviewSubmitting}
                            onClick={() => void handleReviewExitAlert(alert.id, "confirm_violation")}
                            className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                          >
                            اعتماد مخالفة
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Tab 5: Instant Notifications Feed */}
      {activeSubTab === "notifications" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div>
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>مركز الإشعارات الفورية لاستلام وتسليم الورديات</span>
                <span className="px-2.5 py-0.5 text-xs bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-lg font-mono tabular-nums font-bold">
                  {notifications.length} إشعار
                </span>
              </h2>
            </div>

            <button
              onClick={() => {
                fetch("/api/radar/notifications/mark-read", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ role: user?.role || "", userId: user?.id || "" }),
                }).then(() => void loadData(true));
              }}
              className="px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              تعليم الكل كمقروء
            </button>
          </div>

          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-2xl border shadow-xs flex items-start gap-3 transition-all ${
                  !n.read
                    ? "bg-cyan-50/70 dark:bg-cyan-500/10 border-[#0891b2]/45 dark:border-cyan-400/40"
                    : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-cyan-500/20 opacity-85"
                }`}
              >
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300">
                  <Bell className="w-5 h-5" />
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-slate-900 dark:text-white">{n.title}</h4>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {new Date(n.timestamp).toLocaleTimeString("ar-SA", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {n.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-semibold">
                    <span>الموظف: {n.employeeName}</span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>الموقع: {n.branchName}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Direct Camera Capture Modal */}
      <LiveCameraCaptureModal
        isOpen={cameraTask !== null}
        actionLabel={activeCameraActionLabel}
        employeeName={user?.name || "الموظف"}
        employeeId={user?.employeeId}
        submitting={actionLoading}
        onClose={() => setCameraTask(null)}
        onConfirmCapture={handleCameraCaptureConfirmed}
      />

      {/* Cancel Handover Confirmation Modal */}
      {cancelConfirmId && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/35 overflow-hidden">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-3.5 border-b-2 border-cyan-400/50 flex items-center justify-between">
              <h3 className="text-sm font-black">تأكيد إلغاء طلب التسليم</h3>
              <button
                type="button"
                onClick={() => setCancelConfirmId(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-200 font-semibold leading-relaxed">
                هل أنت متأكد من إلغاء طلب تسليم الوردية هذا؟
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setCancelConfirmId(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleConfirmCancelHandover()}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {cancelling ? "جارٍ الإلغاء..." : "تأكيد الإلغاء"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Handover & Takeover Photos Inspection + Manager Review Modal */}
      {inspectedHandover && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-3xl shadow-2xl border border-[#cadce9] dark:border-cyan-500/35 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-3.5 border-b-2 border-cyan-400/50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black">
                  معاينة صور استلام وتسليم الوردية ({inspectedHandover.code})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedHandover(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
              {/* Auto Times Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    وقت التسليم (تلقائي) — {inspectedHandover.handoverUser.userName}
                  </span>
                  <strong className="font-mono text-sm text-[#0891b2] dark:text-cyan-300" dir="ltr">
                    {formatPartyDateTime(
                      inspectedHandover.handoverUser,
                      inspectedHandover.createdAt
                    )?.time || "--:--"}{" "}
                    •{" "}
                    {formatPartyDateTime(
                      inspectedHandover.handoverUser,
                      inspectedHandover.createdAt
                    )?.date || "--"}
                  </strong>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    وقت الاستلام (تلقائي) —{" "}
                    {inspectedHandover.takeoverUser?.userName || "لم يُستلم بعد"}
                  </span>
                  <strong
                    className="font-mono text-sm text-emerald-700 dark:text-emerald-300"
                    dir="ltr"
                  >
                    {formatPartyDateTime(
                      inspectedHandover.takeoverUser,
                      inspectedHandover.completedAt || inspectedHandover.createdAt
                    )
                      ? `${
                          formatPartyDateTime(
                            inspectedHandover.takeoverUser,
                            inspectedHandover.completedAt || inspectedHandover.createdAt
                          )!.time
                        } • ${
                          formatPartyDateTime(
                            inspectedHandover.takeoverUser,
                            inspectedHandover.completedAt || inspectedHandover.createdAt
                          )!.date
                        }`
                      : "--:--"}
                  </strong>
                </div>
              </div>

              {/* Official Reference Sign Comparison Strip */}
              <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/35 p-2.5 flex items-center gap-3">
                <div className="w-24 h-16 rounded-lg bg-white border border-rose-200 dark:border-rose-400/40 overflow-hidden shrink-0 p-1">
                  <img
                    src={inspectedHandover.referenceSignImage || OFFICIAL_HANDOVER_SIGN.imageUrl}
                    alt={inspectedHandover.referenceSignTitle || OFFICIAL_HANDOVER_SIGN.titleAr}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-black text-rose-900 dark:text-rose-200">
                    المرجع الرسمي للوحة المطلوبة للمقارنة
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">
                    {inspectedHandover.referenceSignTitle || OFFICIAL_HANDOVER_SIGN.titleAr} — تأكد من مطابقة الصورة الملتقطة مباشرة أدناه للوحة الرسمية.
                  </p>
                </div>
              </div>

              {/* Handover & Takeover Photos Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {inspectedHandover.handoverUser.photo && (
                  <div className="space-y-1.5">
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 font-bold">
                      صورة التسليم (كاميرا مباشرة)
                    </span>
                    <div className="rounded-xl overflow-hidden bg-black border border-[#cadce9] dark:border-cyan-500/30">
                      <img
                        src={inspectedHandover.handoverUser.photo}
                        alt="صورة التسليم"
                        className="w-full max-h-[260px] object-contain"
                      />
                    </div>
                  </div>
                )}

                {inspectedHandover.takeoverUser?.photo && (
                  <div className="space-y-1.5">
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 font-bold">
                      صورة الاستلام (كاميرا مباشرة)
                    </span>
                    <div className="rounded-xl overflow-hidden bg-black border border-[#cadce9] dark:border-cyan-500/30">
                      <img
                        src={inspectedHandover.takeoverUser.photo}
                        alt="صورة الاستلام"
                        className="w-full max-h-[260px] object-contain"
                      />
                    </div>
                  </div>
                )}
              </div>

              {inspectedHandover.notes && (
                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block mb-1">
                    ملاحظات الوردية:
                  </span>
                  <p className="text-slate-800 dark:text-slate-100">{inspectedHandover.notes}</p>
                </div>
              )}

              {inspectedHandover.managerReviewedBy && (
                <div className="bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    قرار مراجعة المدير:{" "}
                    {inspectedHandover.managerReviewStatus === "approved"
                      ? "معتمد"
                      : "ملاحظة مراجعة"}{" "}
                    — بواسطة {inspectedHandover.managerReviewedBy}
                  </div>
                  {inspectedHandover.managerReviewNote && (
                    <p className="text-slate-700 dark:text-slate-200">
                      {inspectedHandover.managerReviewNote}
                    </p>
                  )}
                </div>
              )}

              {isManager && (
                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-cyan-300/60 dark:border-cyan-500/35 rounded-xl p-3.5 space-y-3">
                  <label className="block font-black text-[#0a2540] dark:text-white">
                    مراجعة المدير لصور الاستلام والتسليم:
                  </label>
                  <textarea
                    rows={2}
                    value={handoverReviewNote}
                    onChange={(e) => setHandoverReviewNote(e.target.value)}
                    placeholder="أضف ملاحظة المراجعة للموظفين (اختياري)..."
                    className="w-full rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] p-2.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={handoverReviewSaving}
                      onClick={() => void handleManagerHandoverReview("flagged")}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <MessageSquareWarning className="w-4 h-4" />
                      <span>تسجيل ملاحظة مراجعة</span>
                    </button>
                    <button
                      type="button"
                      disabled={handoverReviewSaving}
                      onClick={() => void handleManagerHandoverReview("approved")}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {handoverReviewSaving ? "جارٍ الحفظ..." : "اعتماد الصور والعملية"}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
