import React, { useState, useEffect, useRef } from "react";
import {
  Radar,
  MapPin,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Users,
  Navigation,
  Compass,
  Sliders,
  RefreshCw,
  ArrowRightLeft,
  Key,
  Radio,
  FileText,
  Building,
  Bell,
  Lock,
  Check,
  X,
  ExternalLink,
  ChevronDown,
  Info,
  Fingerprint,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BranchLocation, ShiftHandover, RadarNotification, ShiftType, RadarExitAlert } from "../types";
import { SatelliteTrackingMap } from "./SatelliteTrackingMap";
import { isPrimaryManagerUser } from "../utils/permissions";

export const LocationRadarView: React.FC<{
  isManager: boolean;
  focusExitAlertsSignal?: number;
  onExitAlertsUpdated?: () => void;
}> = ({ isManager, focusExitAlertsSignal, onExitAlertsUpdated }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isPrimaryManager = isPrimaryManagerUser(user);

  // Branches & Settings State
  const [branches, setBranches] = useState<BranchLocation[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("branch-jeddah-hq");
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmSaveConfigOpen, setConfirmSaveConfigOpen] = useState(false);

  // Handovers, Notifications & Smart Exit Alerts State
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
  const [activeSubTab, setActiveSubTab] = useState<"radar_action" | "pending_takeovers" | "audit_log" | "exit_alerts" | "manager_config" | "notifications">(
    focusExitAlertsSignal ? "exit_alerts" : "radar_action"
  );

  useEffect(() => {
    if (focusExitAlertsSignal && focusExitAlertsSignal > 0) {
      setActiveSubTab("exit_alerts");
    }
  }, [focusExitAlertsSignal]);

  // Automatic Live GPS & Radar State (No hardcoded inside-branch default!)
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<"detecting" | "live" | "simulated" | "error">("detecting");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [lastGpsTime, setLastGpsTime] = useState<string | null>(null);
  const [locationMode, setLocationMode] = useState<"browser_gps" | "inside_4m" | "gate_45m" | "outside_350m">("browser_gps");
  const watchIdRef = useRef<number | null>(null);

  // Primary Manager Edit State
  const [editableRadius, setEditableRadius] = useState<number>(50);
  const [editableLat, setEditableLat] = useState<number>(21.5433);
  const [editableLng, setEditableLng] = useState<number>(39.1728);
  const [editableDistrict, setEditableDistrict] = useState<string>("الموقع المعتمد");
  const [editableName, setEditableName] = useState<string>("الموقع الرسمي المعتمد للمنشأة");

  // Shift Handover Modal / Form State
  const [targetReceiverId, setTargetReceiverId] = useState<string>("");
  const [selectedShiftType, setSelectedShiftType] = useState<ShiftType>("morning");
  const [selectedShiftName, setSelectedShiftName] = useState<string>("وردية الصباح (أ)");
  const [handoverNotes, setHandoverNotes] = useState<string>("تم استلام وتسليم الموقع، والتأكد من سلامة كافة الأجهزة والمنافذ والمفاتيح بالكامل.");
  const [checklist, setChecklist] = useState({
    perimeterSecured: true,
    keysHandedOver: true,
    walkieTalkiesCharged: true,
    emergencyExitsClear: true,
    camerasFunctional: true,
  });

  // Action Loading & Toast Feedback
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Show Toast Helper
  const showToast = (type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  // Selected branch object (Single official pinned facility anchor)
  const currentBranch = branches.find((b) => b.id === selectedBranchId) || branches[0] || {
    id: "branch-jeddah-hq",
    name: branding.organizationName || "الموقع الرسمي المعتمد للمنشأة",
    code: "RSN-HQ-01",
    district: "الموقع المعتمد",
    city: "المملكة العربية السعودية",
    lat: 21.5433,
    lng: 39.1728,
    radiusMeters: 50,
  };

  // Haversine Client Calculation
  const calculateDistance = (
    c1: { lat: number; lng: number },
    c2: { lat: number; lng: number }
  ) => {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(c2.lat - c1.lat);
    const dLng = toRad(c2.lng - c1.lng);
    const lat1 = toRad(c1.lat);
    const lat2 = toRad(c2.lat);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  // Update distance automatically whenever userCoords or currentBranch changes
  useEffect(() => {
    if (currentBranch && userCoords) {
      const d = calculateDistance(userCoords, { lat: currentBranch.lat, lng: currentBranch.lng });
      setDistanceMeters(d);
    } else {
      setDistanceMeters(null);
    }
  }, [userCoords, currentBranch]);

  // Sync Manager Edit fields when currentBranch changes
  useEffect(() => {
    if (currentBranch) {
      setEditableRadius(currentBranch.radiusMeters || 50);
      setEditableLat(currentBranch.lat || 21.5433);
      setEditableLng(currentBranch.lng || 39.1728);
      setEditableDistrict(currentBranch.district || "الموقع المعتمد");
      setEditableName(currentBranch.name || branding.organizationName || "الموقع الرسمي المعتمد للمنشأة");
    }
  }, [currentBranch]);

  // Fetch all initial data
  const loadData = async () => {
    try {
      setLoading(true);
      const [branchesRes, handoversRes, usersRes, notifsRes, exitAlertsRes] = await Promise.all([
        fetch("/api/radar/branches"),
        fetch("/api/radar/handovers"),
        fetch("/api/employees"),
        fetch(`/api/radar/notifications?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
          headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
        }),
        user?.id
          ? fetch(`/api/radar/exit-alerts?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
              headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
            })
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
    } catch (e: any) {
      console.error("Error loading radar data:", e);
      showToast("error", "فشل جلب بيانات الرادار والفروع.");
    } finally {
      setLoading(false);
    }
  };

  // Stop active GPS watcher
  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  // Start automatic continuous GPS tracking
  const startAutoGpsTracking = (notifyOnSuccess = false) => {
    if (!navigator.geolocation) {
      setGpsStatus("error");
      setGpsError("المتصفح لا يدعم تحديد الموقع الجغرافي GPS.");
      setGpsLoading(false);
      return;
    }

    stopGpsWatch();
    setGpsLoading(true);
    setGpsError(null);
    if (gpsStatus !== "live") setGpsStatus("detecting");

    const onSuccess = (pos: GeolocationPosition) => {
      setUserCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      });
      setGpsStatus("live");
      setGpsError(null);
      setGpsLoading(false);
      setLastGpsTime(
        new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
      if (notifyOnSuccess) {
        showToast("success", "تم التقاط وتحديث إحداثيات GPS التلقائية بنجاح.");
      }
    };

    const onError = (err: GeolocationPositionError) => {
      setGpsLoading(false);
      setGpsStatus("error");
      if (err.code === 1) {
        setGpsError("تم رفض صلاحية الموقع (GPS). يرجى السماح بالوصول للموقع لحساب وجودك داخل النطاق تلقائياً.");
      } else {
        setGpsError("تعذر التقاط إشارة GPS حالياً. يرجى تفعيل خدمة الموقع وإعادة المحاولة.");
      }
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus("live");
        setGpsError(null);
        setGpsLoading(false);
        setLastGpsTime(
          new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        );
      },
      (err) => {
        if (!userCoords) {
          onError(err);
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  useEffect(() => {
    loadData();
    startAutoGpsTracking(false);

    // Refresh branches (in case manager changed radius) & notifications every 15 seconds
    const interval = setInterval(() => {
      fetch("/api/radar/branches")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.branches) setBranches(d.branches);
        })
        .catch(() => {});

      fetch(`/api/radar/notifications?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
        headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.notifications) setNotifications(d.notifications);
        })
        .catch(() => {});

      if (user?.id) {
        fetch(`/api/radar/exit-alerts?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
          headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && Array.isArray(d.alerts)) {
              setExitAlerts(d.alerts);
              setPendingExitCount(Number(d.pendingCount || 0));
            }
          })
          .catch(() => {});
      }
    }, 15000);

    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/radar/stream");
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

    return () => {
      es?.close();
      clearInterval(interval);
      stopGpsWatch();
    };
  }, []);

  // Automatically verify geofence exit whenever an employee's GPS coordinates update inside Radar View
  useEffect(() => {
    if (!user?.id || isManager || !userCoords) return;
    fetch("/api/radar/check-exit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": user.id,
        "x-user-role": user.role,
      },
      body: JSON.stringify({
        userId: user.id,
        branchId: currentBranch.id,
        coords: userCoords,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (d.status === "outside_without_checkout" && d.alert) {
          setExitAlerts((prev) => {
            const exists = prev.some((item) => item.id === d.alert.id);
            const next = exists
              ? prev.map((item) => (item.id === d.alert.id ? d.alert : item))
              : [d.alert, ...prev];
            setPendingExitCount(next.filter((x) => x.status === "pending_review").length);
            return next;
          });
        }
      })
      .catch(() => {});
  }, [userCoords?.lat, userCoords?.lng, currentBranch.id, isManager, user?.id, user?.role]);

  // Location simulation presets (Strictly Manager-Only; Employees always use automatic browser_gps)
  const handleLocationPresetChange = (mode: "inside_4m" | "gate_45m" | "outside_350m" | "browser_gps") => {
    if (!isManager && mode !== "browser_gps") {
      showToast("error", "الموقع يُحسب تلقائياً عبر GPS ولا يمكن للموظفين تعديله أو محاكاته.");
      return;
    }

    setLocationMode(mode);
    if (!currentBranch) return;

    if (mode === "browser_gps") {
      startAutoGpsTracking(true);
      return;
    }

    stopGpsWatch();
    setGpsStatus("simulated");
    setGpsError(null);

    if (mode === "inside_4m") {
      setUserCoords({
        lat: currentBranch.lat + 0.00003,
        lng: currentBranch.lng + 0.00002,
      });
      showToast("info", "محاكاة المدير: داخل المقر الرئيسي (4 أمتار - داخل النطاق).");
    } else if (mode === "gate_45m") {
      setUserCoords({
        lat: currentBranch.lat + 0.00035,
        lng: currentBranch.lng + 0.00025,
      });
      showToast("info", "محاكاة المدير: بوابة الدخول الرئيسية (45 متراً - داخل النطاق).");
    } else if (mode === "outside_350m") {
      setUserCoords({
        lat: currentBranch.lat + 0.0028,
        lng: currentBranch.lng + 0.0022,
      });
      showToast("error", "محاكاة المدير: خارج نطاق الرادار (350 متراً - حظر تلقائي).");
    }
  };

  // Whether user is currently within radar (automatic calculation)
  const isWithinRadar = distanceMeters !== null && distanceMeters <= (currentBranch.radiusMeters || 50);

  // 1. Direct Shift Takeover (استلام الوردية الفوري)
  const handleDirectTakeover = async () => {
    if (!user) return;
    if (!userCoords || distanceMeters === null) {
      showToast("error", "جاري تحديد موقعك تلقائياً عبر GPS. يرجى تفعيل خدمة الموقع والمحاولة.");
      startAutoGpsTracking(false);
      return;
    }
    if (!isWithinRadar) {
      showToast(
        "error",
        `عذراً! لا يمكن استلام الوردية وأنت خارج نطاق الرادار (${currentBranch.radiusMeters}م). بعدك الحالي: ${distanceMeters}م.`
      );
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/radar/takeover-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: currentBranch.id,
          shiftType: selectedShiftType,
          shiftName: selectedShiftName,
          userId: user.id,
          coords: userCoords,
          notes: handoverNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message);
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل استلام الوردية.");
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Initiate Handover (بدء تسليم الوردية لموظف مستلم محدد)
  const handleInitiateHandover = async () => {
    if (!user) return;
    if (!targetReceiverId) {
      showToast("error", "يرجى اختيار الموظف المستلم من القائمة.");
      return;
    }

    if (!userCoords || distanceMeters === null) {
      showToast("error", "جاري تحديد موقعك تلقائياً عبر GPS. يرجى تفعيل خدمة الموقع والمحاولة.");
      startAutoGpsTracking(false);
      return;
    }

    if (!isWithinRadar) {
      showToast(
        "error",
        `لا يمكن تسليم الوردية من خارج نطاق الرادار (${currentBranch.radiusMeters}م). بعدك الحالي: ${distanceMeters}م.`
      );
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/radar/handovers/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: currentBranch.id,
          shiftType: selectedShiftType,
          shiftName: selectedShiftName,
          handoverUserId: user.id,
          takeoverUserId: targetReceiverId,
          notes: handoverNotes,
          checklist,
          coords: userCoords,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message);
      setActiveSubTab("audit_log");
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل بدء تسليم الوردية.");
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Confirm Pending Takeover (تأكيد واستلام الوردية المعلقة)
  const handleConfirmTakeover = async (handoverId: string) => {
    if (!user) return;
    if (!userCoords || distanceMeters === null) {
      showToast("error", "جاري تحديد موقعك تلقائياً عبر GPS. يرجى تفعيل خدمة الموقع والمحاولة.");
      startAutoGpsTracking(false);
      return;
    }
    if (!isWithinRadar) {
      showToast(
        "error",
        `لا يكتمل التسليم إلا بعد تواجدك داخل نطاق الرادار (${currentBranch.radiusMeters}م). بعدك الحالي: ${distanceMeters}م.`
      );
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/radar/handovers/${handoverId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          takeoverUserId: user.id,
          coords: userCoords,
          notes: "تم التأكيد والاستلام الميداني داخل نطاق الرادار بنجاح.",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message);
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تأكيد الاستلام.");
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Cancel Handover
  const handleCancelHandover = async (handoverId: string) => {
    if (!confirm("هل أنت متأكد من إلغاء طلب تسليم الوردية هذا؟")) return;
    try {
      const res = await fetch(`/api/radar/handovers/${handoverId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("info", "تم إلغاء الطلب بنجاح.");
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إلغاء الطلب.");
    }
  };

  // 5. Primary Manager Save Official Location & Radar Settings (requires confirmation modal)
  const handleRequestSaveRadarSettings = () => {
    if (!isPrimaryManager) {
      showToast("error", "صلاحية تعديل الموقع الرسمي ونطاق الرادار مخصصة للمدير الأساسي فقط.");
      return;
    }
    if (!Number.isFinite(editableLat) || !Number.isFinite(editableLng)) {
      showToast("error", "يرجى إدخال إحداثيات خط عرض وخط طول صالحة.");
      return;
    }
    if (!Number.isFinite(editableRadius) || editableRadius < 20 || editableRadius > 5000) {
      showToast("error", "نطاق التحقق الجغرافي يجب أن يكون بين 20 و 5000 متر.");
      return;
    }
    setConfirmSaveConfigOpen(true);
  };

  const handleConfirmSaveRadarSettings = async () => {
    if (!isPrimaryManager) {
      showToast("error", "صلاحية تعديل الموقع الرسمي ونطاق الرادار مخصصة للمدير الأساسي فقط.");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/radar/official-location", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          radiusMeters: editableRadius,
          lat: editableLat,
          lng: editableLng,
          district: editableDistrict,
          name: editableName,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message || "تم اعتماد وحفظ الموقع الجغرافي الرسمي ونطاق الرادار بنجاح.");
      setConfirmSaveConfigOpen(false);
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ إعدادات الموقع الرسمي والرادار.");
    } finally {
      setSavingSettings(false);
    }
  };

  // 6. Supervisor Review & Close / Confirm Final Violation on Exit Alert
  const handleReviewExitAlert = async (
    alertId: string,
    decision: "confirm_violation" | "dismiss"
  ) => {
    if (!isManager || !user) {
      showToast("error", "صلاحية مراجعة تنبيهات الخروج مخصصة للمشرف العام فقط.");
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
      loadData();
      onExitAlertsUpdated?.();
    } catch (err: any) {
      showToast("error", err?.message || "تعذر إتمام مراجعة تنبيه الخروج.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Filter pending handovers waiting for current user or all pending if manager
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

  const myOpenExitAlert = !isManager
    ? exitAlerts.find((al) => al.userId === user?.id && al.status === "pending_review")
    : undefined;

  // Calculate radar visualization percentage
  const radarRadius = currentBranch.radiusMeters || 50;
  // Map real distance to radar SVG coordinates: boundary ring = 125px radius out of 160 center
  const visualDistanceRatio =
    distanceMeters === null
      ? 0
      : distanceMeters <= radarRadius
      ? (distanceMeters / radarRadius) * 0.92
      : Math.min(1.06 + (distanceMeters - radarRadius) / Math.max(radarRadius * 4, 400), 1.22);
  // Default user angle: 45 degrees north-east for clean visualization
  const visualAngleRad = (45 * Math.PI) / 180;
  const userX = 160 + visualDistanceRatio * 125 * Math.cos(visualAngleRad);
  const userY = 160 - visualDistanceRatio * 125 * Math.sin(visualAngleRad);

  return (
    <div className="bg-[#eef5fa] dark:bg-[#051424] min-h-full p-4 md:p-6 space-y-6 max-w-7xl mx-auto font-sans text-slate-900 dark:text-slate-100 transition-colors">
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl border text-sm font-semibold transition-all duration-300 animate-in fade-in slide-in-from-top-4 ${
            toast.type === "success"
              ? "bg-[#0a2540] border-cyan-400 text-white"
              : toast.type === "error"
              ? "bg-red-700 border-red-400 text-white"
              : "bg-slate-800 border-slate-600 text-white"
          }`}
        >
          {toast.type === "success" && <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />}
          {toast.type === "error" && <AlertTriangle className="w-5 h-5 text-red-200 shrink-0" />}
          {toast.type === "info" && <Info className="w-5 h-5 text-cyan-300 shrink-0" />}
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="mr-2 text-white/70 hover:text-white">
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
                <Radar className="w-6 h-6 animate-spin-slow" />
              </div>
              <div>
                <h1 className="text-lg md:text-2xl font-black tracking-tight text-white flex flex-wrap items-center gap-2">
                  <span>رادار الموقع واستلام وتسليم الورديات</span>
                  <span className="px-2.5 py-0.5 text-xs bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 rounded-lg font-mono tabular-nums font-bold">
                    {currentBranch.radiusMeters}م السياج المعتمد
                  </span>
                </h1>
                <p className="text-xs md:text-sm text-cyan-200/90 mt-0.5">
                  توثيق استلام وتسليم الورديات إلكترونياً مع التحقق اللحظي من التواجد الجغرافي داخل نطاق الرادار
                </p>
              </div>
            </div>
          </div>

          {/* Official Pinned Location Badge */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs">
              <Building className="w-4 h-4 text-cyan-300" />
              <span className="text-cyan-100">الموقع الرسمي المثبّت:</span>
              <span className="text-white font-bold">
                {currentBranch.name} ({currentBranch.radiusMeters}م)
              </span>
              <span className="font-mono text-[10px] text-cyan-200 hidden sm:inline" dir="ltr">
                {currentBranch.lat.toFixed(4)}, {currentBranch.lng.toFixed(4)}
              </span>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors"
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
            <Radar className="w-4 h-4" />
            <span>رادار الموقع والاستلام/التسليم</span>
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
            <span>سجل عمليات الاستلام والتسليم</span>
            <span className="text-[10px] opacity-80 font-mono tabular-nums">({handovers.length})</span>
          </button>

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
            <span>تنبيهات الخروج بدون بصمة</span>
            {pendingExitCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] bg-white text-red-700 rounded-md font-mono tabular-nums font-black">
                {pendingExitCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab("manager_config")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSubTab === "manager_config"
                ? "bg-[#0891b2] text-white font-black shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>إعدادات الموقع الرسمي والنطاق {isPrimaryManager ? "(المدير الأساسي)" : "(للمدير الأساسي فقط)"}</span>
            {!isPrimaryManager && <Lock className="w-3 h-3 text-cyan-300" />}
          </button>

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

      {/* Prominent Employee Exit Warning inside Radar View */}
      {!isManager && myOpenExitAlert && (
        <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-400 dark:border-red-500/60 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black text-red-900 dark:text-red-200">
                تنبيه: تم رصد خروجك من نطاق الرادار دون تسجيل بصمة خروج!
              </h3>
              <p className="text-xs text-red-800 dark:text-red-300 leading-relaxed">
                رُصد خروجك من نطاق <strong>{myOpenExitAlert.branchName}</strong> الساعة{" "}
                <span className="font-mono font-bold">{myOpenExitAlert.exitTime}</span> (على بُعد{" "}
                <span className="font-mono font-bold">{myOpenExitAlert.distanceMeters}م</span>).{" "}
                {myOpenExitAlert.handoverDone
                  ? "تنبيه مهم: إتمام تسليم الوردية لا يُغني عن تسجيل بصمة الخروج الفعلية."
                  : "يرجى تسجيل بصمة الخروج الفعلية من صفحة الحضور والانصراف أو التواصل مع المشرف."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSubTab("exit_alerts")}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            عرض تفاصيل التنبيه
          </button>
        </div>
      )}

      {/* Main View: Satellite Map + 5 Security Posts + 180m Radar + Handover Actions */}
      {activeSubTab === "radar_action" && (
        <div className="space-y-6">
          <SatelliteTrackingMap
            isManager={isManager}
            branchId={selectedBranchId}
            onBranchChange={(nextBranchId) => setSelectedBranchId(nextBranchId)}
            onBranchUpdated={(updatedBranch) => {
              setBranches((prev) =>
                prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b))
              );
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Visual Radar Card */}
          <div className="lg:col-span-6 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 md:p-6 shadow-xs flex flex-col justify-between space-y-5">
            {/* Top Coordinates & Title */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                  <Radar className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white">
                    رادار النطاق الجغرافي للفرع
                  </h2>
                  <p className="text-xs text-[#0891b2] dark:text-cyan-300 font-semibold">
                    {currentBranch.name}
                  </p>
                </div>
              </div>

              {/* Coordinates Badge */}
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl px-3 py-1.5 text-right font-mono tabular-nums">
                <div className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold">
                  N, {currentBranch.lat.toFixed(4)}°
                </div>
                <div className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold">
                  {currentBranch.lng.toFixed(4)}° E
                </div>
              </div>
            </div>

            {/* Subtitle description */}
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              مبنى {branding.organizationName} محاط بنطاق جغرافي افتراضي بنصف قطر (<strong className="brand-accent-text tabular-nums">{currentBranch.radiusMeters} م</strong>).
            </p>

            {/* Dark Navy & Cyan Scope Box for the live SVG Radar visualization */}
            <div className="bg-[#05172a] border-2 border-cyan-400/50 rounded-2xl p-3 shadow-inner flex items-center justify-center relative overflow-hidden">
              <div className="relative w-full aspect-square max-w-[340px] mx-auto flex items-center justify-center">
                <svg
                  viewBox="0 0 320 320"
                  className="w-full h-full drop-shadow-[0_0_25px_rgba(34,211,238,0.18)]"
                >
                  {/* Radar Grid Circles */}
                  {/* Inner Ring 1 (60m) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="45"
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.25)"
                    strokeWidth="1.2"
                  />
                  <text
                    x="165"
                    y="120"
                    fill="rgba(34, 211, 238, 0.55)"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    60م
                  </text>

                  {/* Inner Ring 2 (120m) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="85"
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.35)"
                    strokeWidth="1.2"
                  />
                  <text
                    x="165"
                    y="80"
                    fill="rgba(34, 211, 238, 0.55)"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    120م
                  </text>

                  {/* Boundary Ring (Geofence Limit) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="125"
                    fill="rgba(6, 182, 212, 0.06)"
                    stroke="rgba(34, 211, 238, 0.8)"
                    strokeWidth="1.8"
                    strokeDasharray="4 3"
                  />
                  <text
                    x="165"
                    y="42"
                    fill="#22d3ee"
                    fontSize="9"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {currentBranch.radiusMeters}م (الحد المعتمد)
                  </text>

                  {/* Crosshairs Lines */}
                  <line
                    x1="160"
                    y1="25"
                    x2="160"
                    y2="295"
                    stroke="rgba(34, 211, 238, 0.2)"
                    strokeWidth="1"
                  />
                  <line
                    x1="25"
                    y1="160"
                    x2="295"
                    y2="160"
                    stroke="rgba(34, 211, 238, 0.2)"
                    strokeWidth="1"
                  />

                  {/* Rotating Scanner Sweep Line */}
                  <g className="origin-center animate-[spin_5s_linear_infinite]">
                    <defs>
                      <linearGradient id="radarSweep" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.8" />
                        <stop offset="70%" stopColor="#06b6d4" stopOpacity="0.2" />
                        <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {/* Sweep cone sector */}
                    <path
                      d="M 160 160 L 160 35 A 125 125 0 0 1 248 72 Z"
                      fill="url(#radarSweep)"
                      opacity="0.35"
                    />
                    {/* Sweep line edge */}
                    <line
                      x1="160"
                      y1="160"
                      x2="160"
                      y2="35"
                      stroke="#22d3ee"
                      strokeWidth="2"
                      strokeLinecap="round"
                      filter="drop-shadow(0 0 4px #06b6d4)"
                    />
                  </g>

                  {/* Center Target: Branch HQ (مقر الفرع) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="6"
                    fill="#22d3ee"
                  />
                  <circle
                    cx="160"
                    cy="160"
                    r="12"
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="1.5"
                    opacity="0.55"
                  />
                </svg>

                {/* Center Pin Label: مقر الفرع */}
                <div className="absolute top-[175px] left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                  <span className="px-2.5 py-0.5 bg-[#061a30]/95 border border-cyan-400/50 rounded-md text-[10px] font-bold text-cyan-200 shadow-lg">
                    مقر الفرع
                  </span>
                </div>

                {/* User Position Beacon on Radar (Shown once GPS is detected) */}
                {distanceMeters !== null ? (
                  <div
                    className="absolute transition-all duration-700 flex flex-col items-center pointer-events-none"
                    style={{
                      left: `${userX}px`,
                      top: `${userY}px`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    {/* Glowing beacon rings */}
                    <div className="relative flex items-center justify-center">
                      <span
                        className={`absolute w-8 h-8 rounded-full animate-ping ${
                          isWithinRadar ? "bg-emerald-400/40" : "bg-rose-400/40"
                        }`}
                      />
                      <div
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shadow-lg ${
                          isWithinRadar
                            ? "bg-emerald-400 border-white text-slate-950"
                            : "bg-rose-500 border-white text-white"
                        }`}
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                      </div>
                    </div>

                    {/* User Badge: موقعك */}
                    <div
                      className={`mt-1.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold whitespace-nowrap shadow-xl flex items-center gap-1 ${
                        isWithinRadar
                          ? "bg-emerald-950/95 border-emerald-400 text-emerald-200"
                          : "bg-rose-950/95 border-rose-400 text-rose-200"
                      }`}
                    >
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      <span className="tabular-nums">موقعك ({distanceMeters}م)</span>
                    </div>
                  </div>
                ) : (
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#061a30]/95 border border-cyan-400/50 text-cyan-200 text-[10px] font-bold flex items-center gap-1.5 shadow-lg">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>{gpsStatus === "error" ? "بانتظار تفعيل GPS" : "جاري المسح التلقائي للموقع..."}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Approved Specs Card */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">العنوان المعتمد:</span>
                <span className="text-slate-900 dark:text-white font-bold">{currentBranch.district}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">نصف قطر السياج (Geofence):</span>
                <span className="text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-bold text-sm">
                  {currentBranch.radiusMeters} متر
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">نوع التحقق:</span>
                <span className="text-[#0891b2] dark:text-cyan-300 font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>تلقائي ومستمر (GPS مباشر)</span>
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-[#163d61] flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">حالة التواجد الحالية:</span>
                {distanceMeters === null ? (
                  <span className="font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <RefreshCw className={`w-3.5 h-3.5 ${gpsLoading ? "animate-spin" : ""}`} />
                    <span>{gpsStatus === "error" ? "GPS غير مفعّل" : "جاري الحساب التلقائي..."}</span>
                  </span>
                ) : (
                  <span
                    className={`font-bold flex items-center gap-1.5 tabular-nums ${
                      isWithinRadar ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {isWithinRadar ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>داخل نطاق الرادار ({distanceMeters}م)</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>خارج نطاق الرادار ({distanceMeters}م)</span>
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>

            {/* Automatic GPS Status Bar (Employees) / Manager Test Controls */}
            {isManager ? (
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-bold flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                    <span>اختبار ومحاكاة الرادار (صلاحية المدير حسن فقط):</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                    {distanceMeters !== null ? `${distanceMeters}م` : "--"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleLocationPresetChange("browser_gps")}
                    disabled={gpsLoading}
                    className={`py-1.5 px-2 rounded-xl font-bold border transition-all text-center flex items-center justify-center gap-1 cursor-pointer ${
                      locationMode === "browser_gps"
                        ? "bg-[#0a2540] dark:bg-cyan-500 border-[#0a2540] dark:border-cyan-500 text-white dark:text-slate-950"
                        : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <Navigation className={`w-2.5 h-2.5 ${gpsLoading ? "animate-spin" : ""}`} />
                    <span>GPS التلقائي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLocationPresetChange("inside_4m")}
                    className={`py-1.5 px-2 rounded-xl font-bold border transition-all text-center cursor-pointer ${
                      locationMode === "inside_4m"
                        ? "bg-emerald-700 border-emerald-700 text-white"
                        : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960]"
                    }`}
                  >
                    اختبار داخل (4م)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLocationPresetChange("gate_45m")}
                    className={`py-1.5 px-2 rounded-xl font-bold border transition-all text-center cursor-pointer ${
                      locationMode === "gate_45m"
                        ? "bg-emerald-700 border-emerald-700 text-white"
                        : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960]"
                    }`}
                  >
                    اختبار بوابة (45م)
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLocationPresetChange("outside_350m")}
                    className={`py-1.5 px-2 rounded-xl font-bold border transition-all text-center cursor-pointer ${
                      locationMode === "outside_350m"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#123960]"
                    }`}
                  >
                    اختبار خارج (350م)
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#0891b2] dark:text-cyan-300">
                    <Lock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>تتبع GPS التلقائي (مقفل — للمدير فقط تعديل النطاق)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => startAutoGpsTracking(true)}
                    disabled={gpsLoading}
                    className="px-2.5 py-1 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${gpsLoading ? "animate-spin" : ""}`} />
                    <span>تحديث GPS</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span>
                    {userCoords
                      ? `${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(5)}`
                      : gpsError || "جاري التقاط الإحداثيات..."}
                  </span>
                  {lastGpsTime && (
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-sans font-semibold">
                      آخر رصد تلقائي: {lastGpsTime}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Handover & Takeover Action Center */}
          <div className="lg:col-span-6 space-y-6">
            {/* Operational Banner based on Radar Status */}
            <div
              className={`p-4 rounded-2xl border shadow-xs flex items-start gap-3.5 transition-all ${
                distanceMeters === null
                  ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/40 text-amber-950 dark:text-amber-200"
                  : isWithinRadar
                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/40 text-emerald-950 dark:text-emerald-200"
                  : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-500/40 text-red-950 dark:text-red-200"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  distanceMeters === null
                    ? "bg-amber-600 text-white"
                    : isWithinRadar
                    ? "bg-[#0891b2] text-white"
                    : "bg-red-600 text-white"
                }`}
              >
                {distanceMeters === null ? (
                  <Navigation className={`w-5 h-5 ${gpsLoading ? "animate-spin" : ""}`} />
                ) : isWithinRadar ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black">
                  {distanceMeters === null
                    ? gpsStatus === "error"
                      ? "تعذر تحديد موقعك عبر GPS"
                      : "جاري التحقق التلقائي من موقعك عبر GPS..."
                    : isWithinRadar
                    ? `أنت متواجد رسمياً داخل نطاق الرادار المعتمد (${currentBranch.radiusMeters}م)`
                    : "تنبيه: أنت خارج نطاق الرادار الجغرافي للفرع"}
                </h3>
                <p className="text-xs opacity-85 leading-relaxed">
                  {distanceMeters === null
                    ? gpsError ||
                      "يقوم الرادار تلقائياً بحساب المسافة بين جهازك ومقر الفرع لتحديد إمكانية الاستلام والتسليم."
                    : isWithinRadar
                    ? "يُسمح لك الآن باستلام الوردية مباشرة أو بدء تسليمها إلكترونياً. سيتم إرسال إشعار فوري للإدارة عند إتمام العملية."
                    : `المسافة الحالية عن الفرع هي ${distanceMeters} متراً. وفق سياسة الأمن والسلامة، لا يُسمح بإتمام أي عملية استلام أو تسليم إلا عند التواجد داخل نطاق الرادار المعتمد.`}
                </p>
              </div>
            </div>

            {/* Quick Direct Takeover Card */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">استلام الوردية الآن (فوري)</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      يُسجل استلامك رسمياً ويرسل إشعاراً فورياً للمدير حسن داحش محرزي
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/30 text-[#0891b2] dark:text-cyan-300 shrink-0">
                  تحقق GPS لحظي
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
                    <div className="text-[10px] opacity-80 font-mono tabular-nums mt-0.5">{s.time}</div>
                  </button>
                ))}
              </div>

              {/* Direct Takeover Button */}
              <button
                type="button"
                onClick={handleDirectTakeover}
                disabled={actionLoading || !isWithinRadar}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-xs ${
                  isWithinRadar
                    ? "bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white active:scale-[0.99] cursor-pointer"
                    : "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#163d61] cursor-not-allowed"
                }`}
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {distanceMeters === null
                    ? "بانتظار تحديد الموقع التلقائي (GPS)..."
                    : isWithinRadar
                    ? `استلام ${selectedShiftName} وتوثيق الموقع (${distanceMeters}م)`
                    : `الاستلام محظور (خارج نطاق الرادار: ${distanceMeters}م)`}
                </span>
              </button>
            </div>

            {/* Shift Handover Form */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">تسليم الوردية لموظف مستلم</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    حدد الموظف المستلم؛ ولا تكتمل العملية إلا بعد تأكيد حضوره داخل الرادار ({currentBranch.radiusMeters}م)
                  </p>
                </div>
              </div>

              {/* Select Receiver Employee */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                  <span>اسم الموظف المستلم (من قائمة الموظفين):</span>
                  <span className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-bold">إلزامي</span>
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
                      <span className="text-slate-700 dark:text-slate-200 font-medium">{item.label}</span>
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
                onClick={handleInitiateHandover}
                disabled={actionLoading || !isWithinRadar || !targetReceiverId}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-xs ${
                  isWithinRadar && targetReceiverId
                    ? "bg-[#0891b2] hover:bg-[#0284c7] text-white active:scale-[0.99] cursor-pointer"
                    : "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#163d61] cursor-not-allowed"
                }`}
              >
                <ArrowRightLeft className="w-5 h-5 shrink-0" />
                <span>
                  {distanceMeters === null
                    ? "بانتظار تحديد الموقع التلقائي (GPS)..."
                    : isWithinRadar
                    ? "بدء تسليم الوردية وإشعار المستلم والإدارة"
                    : `محظور التسليم (خارج نطاق الرادار: ${distanceMeters}م)`}
                </span>
              </button>
            </div>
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
                <span>الورديات المعلقة بانتظار تأكيد الاستلام</span>
                <span className="px-2.5 py-0.5 text-xs bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 rounded-lg font-mono tabular-nums font-bold">
                  {pendingHandovers.length} معلقة
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                لا يكتمل التسليم إلا بعد تأكيد الموظف المستلم وجوده داخل نطاق الرادار ({currentBranch.radiusMeters} متراً)
              </p>
            </div>

            <button
              onClick={loadData}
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
              <h3 className="text-base font-black text-slate-900 dark:text-white">لا توجد ورديات معلقة حالياً</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                كافة الورديات مستلمة وموثقة بالكامل، أو لم يقم أي زميل ببدء عملية تسليم موجهة إليك.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingHandovers.map((h) => {
                const isTargetReceiver = h.takeoverUser?.userId === user?.id || isManager;
                return (
                  <div
                    key={h.id}
                    className="bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 shadow-xs space-y-4 relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono tabular-nums text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35">
                          {h.code}
                        </span>
                        <h3 className="text-base font-black text-slate-900 dark:text-white">{h.shiftName}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{h.branchName}</p>
                      </div>

                      <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35">
                        بانتظار تأكيد المستلم
                      </span>
                    </div>

                    {/* Parties involved */}
                    <div className="grid grid-cols-2 gap-3 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-3 rounded-xl">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] block">الموظف المسلّم:</span>
                        <span className="font-bold text-slate-900 dark:text-white">{h.handoverUser.userName}</span>
                        <span className="text-[10px] text-[#0891b2] dark:text-cyan-300 block font-mono tabular-nums font-semibold">
                          الساعة: {h.handoverUser.time} (داخل الرادار: {h.handoverUser.distanceMeters}م)
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] block">الموظف المستلم المعين:</span>
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          {h.takeoverUser?.userName || "غير محدد"}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono tabular-nums">
                          {h.takeoverUser?.employeeId}
                        </span>
                      </div>
                    </div>

                    {/* Notes */}
                    {h.notes && (
                      <div className="text-xs bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-300">
                        <span className="text-slate-500 dark:text-slate-400 font-bold block text-[10px] mb-0.5">ملاحظات التسليم:</span>
                        {h.notes}
                      </div>
                    )}

                    {/* Radar Location Warning / Action */}
                    <div className="pt-3 border-t border-slate-100 dark:border-[#163d61] flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="text-[11px] flex items-center gap-1.5 text-slate-600 dark:text-slate-300 w-full sm:w-auto">
                        <Radar className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                        <span>
                          بعدك الحالي:{" "}
                          <strong
                            className={`tabular-nums ${
                              distanceMeters === null
                                ? "text-amber-700 dark:text-amber-300"
                                : isWithinRadar
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {distanceMeters !== null ? `${distanceMeters}م` : "جاري الرصد..."}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        {(h.handoverUser.userId === user?.id || isManager) && (
                          <button
                            type="button"
                            onClick={() => handleCancelHandover(h.id)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                          >
                            إلغاء
                          </button>
                        )}

                        {isTargetReceiver && (
                          <button
                            type="button"
                            onClick={() => handleConfirmTakeover(h.id)}
                            disabled={actionLoading || !isWithinRadar}
                            className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs ${
                              isWithinRadar
                                ? "bg-[#0891b2] hover:bg-[#0284c7] text-white cursor-pointer"
                                : "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#163d61] cursor-not-allowed"
                            }`}
                          >
                            <Check className="w-4 h-4" />
                            <span>
                              {distanceMeters === null
                                ? "بانتظار GPS..."
                                : isWithinRadar
                                ? "تأكيد واستلام الوردية الآن"
                                : `محظور (أنت على بعد ${distanceMeters}م)`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 3: Full Audit Log */}
      {activeSubTab === "audit_log" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div>
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>سجل عمليات استلام وتسليم الورديات الإلكتروني</span>
                <span className="px-2.5 py-0.5 text-xs bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-lg font-mono tabular-nums font-bold">
                  {handovers.length} سجل موثق
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                توثيق كامل بالتاريخ والوقت والموقع والإحداثيات الجغرافية لكافة مناوبات الأمن والسلامة
              </p>
            </div>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
              <span>طباعة / تصدير السجل المعتمد</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white font-bold">
                  <tr>
                    <th className="py-3 px-4">رمز العملية</th>
                    <th className="py-3 px-4">الفرع والوردية</th>
                    <th className="py-3 px-4">المسلّم (الوقت والمسافة)</th>
                    <th className="py-3 px-4">المستلم (الوقت والمسافة)</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">الملاحظات والتأكيد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {handovers.map((item) => (
                    <tr key={item.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                        {item.code}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{item.shiftName}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.branchName}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{item.handoverUser.userName}</div>
                        <div className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-semibold flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          <span>{item.handoverUser.time}</span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span>{item.handoverUser.distanceMeters}م داخل الرادار</span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {item.takeoverUser ? (
                          <>
                            <div className="font-bold text-slate-900 dark:text-white">{item.takeoverUser.userName}</div>
                            <div className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-semibold flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{item.takeoverUser.time || "قيد التأكيد"}</span>
                              {item.takeoverUser.isWithinRadar && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">•</span>
                                  <span>{item.takeoverUser.distanceMeters}م</span>
                                </>
                              )}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">بانتظار المستلم</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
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
                      </td>

                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate" title={item.notes}>
                        {item.notes || "لا توجد ملاحظات خاصة"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 3.5: Smart Geofence Exit Alerts (التنبيه الذكي لخروج الموظفين بدون بصمة) */}
      {activeSubTab === "exit_alerts" && (
        <div className="space-y-4">
          {/* Header & Policy Explanation */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
                  <span>سجل تنبيهات الخروج من الرادار بدون بصمة خروج</span>
                  <span className="px-2.5 py-0.5 text-xs bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-lg font-mono tabular-nums font-bold">
                    {pendingExitCount} بانتظار المراجعة
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  يصدر التنبيه فور مغادرة الموظف لنطاق الرادار دون تسجيل بصمة خروج فعلية — ولا يتوقف التنبيه بمجرد تسليم الوردية، ولا تُسجَّل أي مخالفة نهائية إلا بعد مراجعة المشرف والتحقق من الخروج.
                </p>
              </div>

              <button
                type="button"
                onClick={loadData}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>تحديث السجل</span>
              </button>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 flex items-center justify-between">
                <span className="font-bold text-red-900 dark:text-red-200">مفتوحة بانتظار المراجعة والتحقق</span>
                <span className="text-lg font-black font-mono tabular-nums text-red-700 dark:text-red-300">
                  {exitAlerts.filter((a) => a.status === "pending_review").length}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between">
                <span className="font-bold text-amber-900 dark:text-amber-200">مخالفات معتمدة بعد التحقق</span>
                <span className="text-lg font-black font-mono tabular-nums text-amber-800 dark:text-amber-300">
                  {exitAlerts.filter((a) => a.status === "confirmed_violation").length}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-between">
                <span className="font-bold text-[#0891b2] dark:text-cyan-200">تنبيهات مغلقة بدون مخالفة</span>
                <span className="text-lg font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">
                  {exitAlerts.filter((a) => a.status === "dismissed_closed").length}
                </span>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {[
                { id: "all" as const, label: `جميع التنبيهات (${exitAlerts.length})` },
                {
                  id: "pending_review" as const,
                  label: `بانتظار مراجعة المشرف (${exitAlerts.filter((a) => a.status === "pending_review").length})`,
                },
                {
                  id: "closed" as const,
                  label: `تمت مراجعتها وإغلاقها (${exitAlerts.filter((a) => a.status !== "pending_review").length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExitAlertsFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    exitAlertsFilter === f.id
                      ? "bg-[#0891b2] text-white border-[#0891b2]"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:bg-cyan-50 dark:hover:bg-[#123960]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alerts List */}
          {filteredExitAlerts.length === 0 ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                لا توجد تنبيهات خروج بدون بصمة ضمن هذا الفلتر
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                عند التزام الموظف بتسجيل بصمة الخروج الفعلية بعد تسليم الوردية وقبل مغادرة نطاق الرادار، يُعتبر خروجه نظامياً ولا يصدر أي تنبيه.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredExitAlerts.map((alert) => {
                const isPending = alert.status === "pending_review";
                const isConfirmed = alert.status === "confirmed_violation";
                const isReviewOpen = reviewingAlertId === alert.id;

                return (
                  <div
                    key={alert.id}
                    className={`bg-white dark:bg-[#081d33] rounded-2xl border-2 p-4 sm:p-5 shadow-xs space-y-4 ${
                      isPending
                        ? "border-red-300 dark:border-red-500/50"
                        : isConfirmed
                        ? "border-amber-300 dark:border-amber-500/50"
                        : "border-[#cadce9] dark:border-cyan-500/25"
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#184468]">
                          {alert.code}
                        </span>
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                          {alert.employeeName}
                        </h3>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          ({alert.employeeId})
                        </span>
                        {alert.handoverDone && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                            سُلّمت الوردية ({alert.handoverTime || "اليوم"}) — لم تمنع التنبيه لعدم وجود بصمة خروج
                          </span>
                        )}
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black border shrink-0 ${
                          isPending
                            ? "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/35"
                            : isConfirmed
                            ? "bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/35"
                            : "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                        }`}
                      >
                        {isPending ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : isConfirmed ? (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{alert.violationStatus}</span>
                      </span>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3.5">
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">التاريخ ووقت الخروج المرصود:</span>
                        <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                          {alert.date} — {alert.exitTime}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الموقع والمسافة عن النطاق:</span>
                        <span className="font-bold text-red-700 dark:text-red-300">
                          {alert.locationLabel}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono tabular-nums">
                          الحد المعتمد: {alert.allowedRadius}م • الإحداثيات:{" "}
                          {alert.coords.lat.toFixed(4)}, {alert.coords.lng.toFixed(4)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">حالة البصمة وسجل الدوام:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <Fingerprint className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                          <span>{alert.fingerprintStatus}</span>
                        </span>
                        {alert.checkOutRecordedLaterTime && (
                          <span className="text-[10px] text-amber-700 dark:text-amber-300 block font-bold mt-0.5">
                            تم تسجيل بصمة خروج لاحقاً الساعة {alert.checkOutRecordedLaterTime} (بانتظار قرار المشرف)
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">حالة تسليم الوردية:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {alert.handoverDone
                            ? `تم التسليم الساعة ${alert.handoverTime || "--"}`
                            : "لم يتم تسليم الوردية"}
                        </span>
                      </div>
                    </div>

                    {/* Supervisor Review Decision Summary if Already Closed */}
                    {!isPending && (
                      <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <span className="font-bold text-slate-900 dark:text-white">
                            تمت المراجعة بواسطة: {alert.reviewedBy || "المشرف العام"}
                          </span>
                          {alert.supervisorNote && (
                            <p className="text-slate-600 dark:text-slate-300">ملاحظة المشرف: {alert.supervisorNote}</p>
                          )}
                        </div>
                        {alert.reviewedAt && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            {new Date(alert.reviewedAt).toLocaleString("ar-SA")}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Supervisor Review Controls (Manager Only, Pending Review Only) */}
                    {isManager && isPending && (
                      <div className="pt-2 border-t border-slate-100 dark:border-[#163d61]">
                        {!isReviewOpen ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                              يبقى هذا التنبيه مفتوحاً لديك حتى يتم التحقق من الخروج وإغلاقه أو اعتماده كمخالفة نهائية.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingAlertId(alert.id);
                                setReviewSeverity("متوسطة");
                                setReviewAmountSar(0);
                                setReviewNote("");
                              }}
                              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
                            >
                              مراجعة التنبيه والتحقق من الخروج
                            </button>
                          </div>
                        ) : (
                          <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-black text-slate-900 dark:text-white">
                                التحقق من تنبيه الخروج واتخاذ القرار النهائي ({alert.code})
                              </h4>
                              <button
                                type="button"
                                onClick={() => setReviewingAlertId(null)}
                                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                                  درجة المخالفة (عند الاعتماد فقط):
                                </label>
                                <select
                                  value={reviewSeverity}
                                  onChange={(e) =>
                                    setReviewSeverity(
                                      e.target.value as "بسيطة" | "متوسطة" | "جسيمة"
                                    )
                                  }
                                  className="w-full bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                                >
                                  <option value="بسيطة">بسيطة (نقطتان)</option>
                                  <option value="متوسطة">متوسطة (5 نقاط)</option>
                                  <option value="جسيمة">جسيمة (10 نقاط)</option>
                                </select>
                              </div>

                              <div className="space-y-1">
                                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                                  الجزاء المالي المقترح بالريال (اختياري):
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={reviewAmountSar}
                                  onChange={(e) => setReviewAmountSar(Number(e.target.value))}
                                  className="w-full bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                                />
                              </div>
                            </div>

                            <div className="space-y-1 text-xs">
                              <label className="font-bold text-slate-700 dark:text-slate-200 block">
                                ملاحظة التحقق والمراجعة (تُحفظ في السجل الرسمي):
                              </label>
                              <textarea
                                rows={2}
                                value={reviewNote}
                                onChange={(e) => setReviewNote(e.target.value)}
                                placeholder="مثال: تم التحقق من مغادرة الموظف قبل تسجيل البصمة، أو إغلاق التنبيه بسبب عذر ميداني مقبول..."
                                className="w-full bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                disabled={reviewSubmitting}
                                onClick={() => handleReviewExitAlert(alert.id, "dismiss")}
                                className="px-4 py-2 rounded-xl bg-white dark:bg-[#06182c] hover:bg-slate-100 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                إغلاق التنبيه بدون مخالفة
                              </button>
                              <button
                                type="button"
                                disabled={reviewSubmitting}
                                onClick={() => handleReviewExitAlert(alert.id, "confirm_violation")}
                                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {reviewSubmitting
                                  ? "جاري الحفظ..."
                                  : "التحقق واعتماد المخالفة نهائياً"}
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
        </div>
      )}

      {/* Sub-Tab 4: Primary Manager Official Location Configuration */}
      {activeSubTab === "manager_config" && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-6 shadow-xs space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white">
                    إعدادات الموقع الجغرافي الرسمي ونطاق الرادار
                  </h2>
                  {isPrimaryManager ? (
                    <span className="px-2.5 py-0.5 text-xs bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-lg font-bold">
                      مصرّح: المدير الأساسي ({user?.name})
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 text-xs bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-lg font-bold flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      عرض للقراءة فقط
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  تعديل الموقع الرسمي المعتمد للمنشأة ونصف قطر التحقق بالمتر (الافتراضي 50م)، وتُعمم التعديلات بعد التأكيد مباشرة على أجهزة جميع الموظفين مع تسجيلها في سجل العمليات.
                </p>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl text-amber-900 dark:text-amber-200 text-xs text-right max-w-xs hidden sm:block">
                <strong>سياسة الأمان:</strong> التعديل محصور على المدير الأساسي فقط، ولا يُسمح لأي مدير فرعي أو مشرف أو موظف بتغيير الموقع أو النطاق.
              </div>
            </div>

            {!isPrimaryManager && (
              <div className="p-4 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-2xl flex items-center gap-3 text-xs text-red-900 dark:text-red-200 font-bold">
                <Lock className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                <span>
                  الموقع الرسمي ونطاق الرادار محميان ومقفلان: يمكنك فقط الاطلاع على الموقع المثبّت والنطاق المعتمد. صلاحية التعديل مخصصة للمدير الأساسي فقط.
                </span>
              </div>
            )}

            {/* Presets, Slider & Custom Input for Radar Radius */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Radar className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                  <span>تعديل نطاق الحضور الجغرافي بالمتر (Geofence Radius):</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="20"
                    max="5000"
                    step="1"
                    disabled={!isPrimaryManager}
                    value={editableRadius}
                    onChange={(e) => setEditableRadius(Number(e.target.value))}
                    className="w-24 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-1.5 text-center font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300 text-base focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 disabled:opacity-60"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-bold">متر</span>
                </div>
              </div>

              {/* Preset Quick Options: 50 (default), 75, 100, 150, 250 */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-1">اختيارات سريعة:</span>
                {[50, 75, 100, 150, 250].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={!isPrimaryManager}
                    onClick={() => setEditableRadius(preset)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-mono tabular-nums font-black cursor-pointer transition-colors disabled:opacity-50 ${
                      editableRadius === preset
                        ? "bg-[#0891b2] text-white border-[#0891b2]"
                        : "bg-white dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 border-[#cadce9] dark:border-[#184468]"
                    }`}
                  >
                    {preset} م{preset === 50 ? " (افتراضي)" : ""}
                  </button>
                ))}
              </div>

              {/* Slider Component */}
              <input
                type="range"
                min="20"
                max="500"
                step="5"
                disabled={!isPrimaryManager}
                value={Math.min(500, Math.max(20, editableRadius || 50))}
                onChange={(e) => setEditableRadius(Number(e.target.value))}
                className="w-full accent-[#0891b2] h-2 bg-slate-200 dark:bg-[#06182c] rounded-lg cursor-pointer disabled:opacity-50"
              />

              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span className="text-[#0891b2] dark:text-cyan-300 font-bold">50 متر (النطاق الافتراضي المعتمد)</span>
                <span>150 متر (محيط متوسط)</span>
                <span>500+ متر (رقم مخصص حتى 5000م)</span>
              </div>
            </div>

            {/* Coordinates & Official Location Info Editor */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">اسم المنشأة / الموقع الرسمي:</label>
                <input
                  type="text"
                  disabled={!isPrimaryManager}
                  value={editableName}
                  onChange={(e) => setEditableName(e.target.value)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">الوصف والعنوان المعتمد:</label>
                <input
                  type="text"
                  disabled={!isPrimaryManager}
                  value={editableDistrict}
                  onChange={(e) => setEditableDistrict(e.target.value)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">خط العرض الرسمي (Latitude):</label>
                <input
                  type="number"
                  step="0.000001"
                  disabled={!isPrimaryManager}
                  value={editableLat}
                  onChange={(e) => setEditableLat(Number(e.target.value))}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 disabled:opacity-60"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">خط الطول الرسمي (Longitude):</label>
                <input
                  type="number"
                  step="0.000001"
                  disabled={!isPrimaryManager}
                  value={editableLng}
                  onChange={(e) => setEditableLng(Number(e.target.value))}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 disabled:opacity-60"
                  dir="ltr"
                />
              </div>
            </div>

            {/* Save Button (Primary Manager ONLY) */}
            {isPrimaryManager && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#163d61] flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleRequestSaveRadarSettings}
                  disabled={savingSettings}
                  className="px-6 py-3 rounded-xl font-black text-xs bg-[#0891b2] hover:bg-[#0284c7] text-white flex items-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>حفظ واعتماد الموقع</span>
                </button>
              </div>
            )}
          </div>

          {/* Explicit Confirmation Modal */}
          {confirmSaveConfigOpen && (
            <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
              <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/35 overflow-hidden">
                <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-3.5 border-b-2 border-cyan-400/50 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-cyan-300" />
                  <h3 className="text-sm font-black">تأكيد حفظ واعتماد الموقع الرسمي</h3>
                </div>
                <div className="p-5 space-y-3 text-xs">
                  <p className="text-slate-700 dark:text-slate-200 font-semibold leading-relaxed">
                    هل أنت متأكد من اعتماد هذه الإحداثيات والنطاق كموقع رسمي وحيد للمنظومة؟ سيتم تطبيقه فوراً على جميع الموظفين وتسجيل العملية في سجل العمليات.
                  </p>
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-bold">الموقع السابق:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300" dir="ltr">
                        {currentBranch.lat.toFixed(5)}, {currentBranch.lng.toFixed(5)} ({currentBranch.radiusMeters}م)
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 dark:border-[#163d61] pt-2">
                      <span className="text-[#0891b2] dark:text-cyan-300 font-bold">الموقع الجديد:</span>
                      <span className="font-mono font-black text-[#0a2540] dark:text-white" dir="ltr">
                        {Number(editableLat).toFixed(5)}, {Number(editableLng).toFixed(5)} ({Number(editableRadius)}م)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => setConfirmSaveConfigOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={handleConfirmSaveRadarSettings}
                      className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingSettings ? "جاري الاعتماد..." : "تأكيد وحفظ واعتماد الموقع"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 5: Instant Real-Time Notifications Feed */}
      {activeSubTab === "notifications" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div>
              <h2 className="text-base md:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>مركز الإشعارات الفورية للرادار واستلام الورديات</span>
                <span className="px-2.5 py-0.5 text-xs bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 rounded-lg font-mono tabular-nums font-bold">
                  {notifications.length} إشعار
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                إشعارات لحظية تصل فوراً للإدارة عند كل عملية استلام أو تسليم أو محاولة تسجيل خارج النطاق
              </p>
            </div>

            <button
              onClick={() => {
                fetch("/api/radar/notifications/mark-read", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ role: user?.role || "", userId: user?.id || "" }),
                }).then(() => loadData());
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
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    n.type === "out_of_range_attempt" ||
                    n.type === "radar_exit_alert" ||
                    n.type === "employee_exit_warning"
                      ? "bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400"
                      : n.type === "takeover" || n.type === "handover_completed"
                      ? "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300"
                      : "bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {n.type === "out_of_range_attempt" ||
                  n.type === "radar_exit_alert" ||
                  n.type === "employee_exit_warning" ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : n.type === "takeover" || n.type === "handover_completed" ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Bell className="w-5 h-5" />
                  )}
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
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-semibold">
                      <span>الموظف: {n.employeeName}</span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>الفرع: {n.branchName}</span>
                      {n.distanceMeters !== undefined && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span>المسافة المرصودة: {n.distanceMeters}م</span>
                        </>
                      )}
                    </div>
                    {(n.type === "radar_exit_alert" || n.type === "employee_exit_warning") && (
                      <button
                        type="button"
                        onClick={() => setActiveSubTab("exit_alerts")}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        عرض تنبيهات الخروج ←
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
