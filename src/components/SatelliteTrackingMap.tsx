import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  Circle,
  Polyline,
  APILoadingStatus,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  Edit3,
  History,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Satellite,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { isPrimaryManagerUser } from "../utils/permissions";
import {
  BranchLocation,
  LiveTrackingEmployeeItem,
  LiveTrackingShiftOption,
  LocationAuditLogRecord,
  LocationBreadcrumb,
  SecurityPost,
} from "../types";
import { AlertTriangle, Lock } from "lucide-react";

interface SatelliteTrackingMapProps {
  isManager: boolean;
  branchId?: string;
  onBranchChange?: (branchId: string) => void;
  onBranchUpdated?: (branch: BranchLocation) => void;
  autoStartMinistryPlacement?: boolean;
  title?: string;
  compact?: boolean;
}

function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)));
}

const MapViewportController: React.FC<{
  targetCenter: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  onStatusChange?: (status: APILoadingStatus) => void;
  onAuthFailure?: () => void;
}> = ({ targetCenter, onStatusChange, onAuthFailure }) => {
  const map = useMap("security-satellite-map");
  const status = useApiLoadingStatus();

  useEffect(() => {
    onStatusChange?.(status);
    if (status === APILoadingStatus.AUTH_FAILURE) {
      onAuthFailure?.();
    }
  }, [status, onStatusChange, onAuthFailure]);

  useEffect(() => {
    if (!map || !targetCenter) return;
    map.panTo({ lat: targetCenter.lat, lng: targetCenter.lng });
    if (typeof targetCenter.zoom === "number") {
      map.setZoom(targetCenter.zoom);
    }
  }, [map, targetCenter]);

  return null;
};

export const SatelliteTrackingMap: React.FC<SatelliteTrackingMapProps> = ({
  isManager,
  branchId,
  onBranchChange,
  onBranchUpdated,
  autoStartMinistryPlacement = false,
  title = "خريطة الأقمار الصناعية والتتبع المباشر للمواقع الأمنية (جميع الورديات)",
}) => {
  const { user } = useAuth();

  // API Key state: env first, then /api/maps/config
  const envApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "";
  const [apiKey, setApiKey] = useState<string>(envApiKey.trim());
  const [configLoaded, setConfigLoaded] = useState<boolean>(Boolean(envApiKey.trim()));
  const [mapsSdkStatus, setMapsSdkStatus] = useState<APILoadingStatus>(
    APILoadingStatus.NOT_LOADED
  );
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

  const isPrimaryManager = isPrimaryManagerUser(user);

  // Map, 5 Security Posts & Live Employees state
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    branchId || "branch-jeddah-hq"
  );
  const [activeBranch, setActiveBranch] = useState<BranchLocation>({
    id: "branch-jeddah-hq",
    name: "الموقع الرسمي المعتمد للمنشأة",
    code: "RSN-HQ-01",
    district: "الموقع المعتمد",
    city: "المملكة العربية السعودية",
    lat: 21.5433,
    lng: 39.1728,
    radiusMeters: 50,
  });
  const [branches, setBranches] = useState<BranchLocation[]>([]);
  const [securityPosts, setSecurityPosts] = useState<SecurityPost[]>([]);
  const [availableShifts, setAvailableShifts] = useState<LiveTrackingShiftOption[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(30);
  const [employees, setEmployees] = useState<LiveTrackingEmployeeItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [mapTypeId, setMapTypeId] = useState<"hybrid" | "satellite">("hybrid");
  const [viewportTarget, setViewportTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  // Filters & Selections (All shifts, status, location)
  const [employeeFilter, setEmployeeFilter] = useState<
    "all" | "live" | "inside" | "outside" | "left"
  >("all");
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>("all");
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>("all");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  // Movement History Modal (RBAC + Retention Policy)
  const [historyModalEmp, setHistoryModalEmp] = useState<LiveTrackingEmployeeItem | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyBreadcrumbs, setHistoryBreadcrumbs] = useState<LocationBreadcrumb[]>([]);
  const [historyDateFilter, setHistoryDateFilter] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );

  // Manual Placement & Post Editing (Supervisor only)
  const [placingPostId, setPlacingPostId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editDesc, setEditDesc] = useState<string>("");
  const [editRadius, setEditRadius] = useState<number>(25);
  const [editEmployeeId, setEditEmployeeId] = useState<string>("");
  const [savingPostId, setSavingPostId] = useState<string | null>(null);

  // Standalone Official Pinned Geolocation Placement State (Primary Manager ONLY)
  const [placingMinistry, setPlacingMinistry] = useState<boolean>(
    Boolean(isPrimaryManager && autoStartMinistryPlacement)
  );
  const [draftMinistryLat, setDraftMinistryLat] = useState<string>("21.543300");
  const [draftMinistryLng, setDraftMinistryLng] = useState<string>("39.172800");
  const [savingMinistry, setSavingMinistry] = useState<boolean>(false);
  const [confirmLocationSaveOpen, setConfirmLocationSaveOpen] = useState<boolean>(false);

  // Primary Manager-only Geofence Radius Editor State (50m official default)
  const [editingGeofenceRadius, setEditingGeofenceRadius] = useState<boolean>(false);
  const [draftRadiusInput, setDraftRadiusInput] = useState<string>("50");
  const [savingRadius, setSavingRadius] = useState<boolean>(false);
  const [confirmRadiusSaveOpen, setConfirmRadiusSaveOpen] = useState<boolean>(false);

  // Location Audit Logs Modal
  const [locationAuditModalOpen, setLocationAuditModalOpen] = useState<boolean>(false);
  const [locationAuditLogs, setLocationAuditLogs] = useState<LocationAuditLogRecord[]>([]);
  const [locationAuditLoading, setLocationAuditLoading] = useState<boolean>(false);

  // Add / Delete Dynamic Security Posts State (Supervisor only)
  const [addingNewPost, setAddingNewPost] = useState<boolean>(false);
  const [newPostName, setNewPostName] = useState<string>("");
  const [newPostDesc, setNewPostDesc] = useState<string>("");
  const [newPostRadius, setNewPostRadius] = useState<number>(25);
  const [newPostMapCoords, setNewPostMapCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [creatingPost, setCreatingPost] = useState<boolean>(false);
  const [deletingPostMode, setDeletingPostMode] = useState<boolean>(false);
  const [selectedDeletePostId, setSelectedDeletePostId] = useState<string>("");
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [confirmClearBranchPosts, setConfirmClearBranchPosts] = useState<boolean>(false);
  const [clearingBranchPosts, setClearingBranchPosts] = useState<boolean>(false);

  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-user-id": user?.id || "",
      "x-user-role": user?.role || "employee",
    }),
    [user?.id, user?.role]
  );

  const showToast = useCallback(
    (type: "success" | "error" | "info", text: string) => {
      setToast({ type, text });
      setTimeout(() => setToast(null), 5000);
    },
    []
  );

  useEffect(() => {
    if (branchId && branchId !== selectedBranchId) {
      setSelectedBranchId(branchId);
    }
  }, [branchId, selectedBranchId]);

  // Fetch API key from /api/maps/config if VITE_GOOGLE_MAPS_API_KEY is not bundled
  useEffect(() => {
    if (apiKey) {
      setConfigLoaded(true);
      return;
    }
    let cancelled = false;
    fetch("/api/maps/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (d?.apiKey) {
          setApiKey(String(d.apiKey).trim());
        }
        setConfigLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setConfigLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  const fetchMapData = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `/api/radar/live-tracking?branchId=${encodeURIComponent(selectedBranchId)}`,
          { headers: authHeaders }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.branch) {
          setActiveBranch(data.branch);
        }
        if (Array.isArray(data.branches)) {
          setBranches(data.branches);
        }
        if (Array.isArray(data.securityPosts)) {
          setSecurityPosts(
            [...data.securityPosts].sort(
              (a: SecurityPost, b: SecurityPost) => a.slotNumber - b.slotNumber
            )
          );
        }
        if (Array.isArray(data.availableShifts)) {
          setAvailableShifts(data.availableShifts);
        }
        if (typeof data.retentionPolicy?.retentionDays === "number") {
          setRetentionDays(data.retentionPolicy.retentionDays);
        }
        if (Array.isArray(data.employees)) {
          setEmployees(data.employees);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedBranchId, user?.id, authHeaders]
  );

  // Initial load + periodic refresh (24/7 across all shifts)
  useEffect(() => {
    fetchMapData(false);
    const timer = setInterval(() => fetchMapData(true), 12000);
    return () => clearInterval(timer);
  }, [fetchMapData]);

  // Real-time SSE sync for instant shift transitions, movement updates, exit alerts & post updates
  useEffect(() => {
    if (!user?.id) return;
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource("/api/radar/stream");
      eventSource.addEventListener("connected", () => {
        setSseConnected(true);
      });
      const refreshSilent = () => {
        fetchMapData(true);
      };
      eventSource.addEventListener("tracking_started", (ev: MessageEvent) => {
        fetchMapData(true);
        if (!isManager) return;
        try {
          const parsed = JSON.parse(ev.data || "{}");
          if (parsed?.userName) {
            const shiftPart = parsed?.snapshot?.shiftName ? ` (${parsed.snapshot.shiftName})` : "";
            showToast("success", `بدأ التتبع المباشر تلقائياً للموظف ${parsed.userName}${shiftPart} بعد تسجيل الحضور.`);
          }
        } catch {
          //
        }
      });
      eventSource.addEventListener("tracking_stopped", (ev: MessageEvent) => {
        fetchMapData(true);
        if (!isManager) return;
        try {
          const parsed = JSON.parse(ev.data || "{}");
          if (parsed?.userName) {
            showToast("info", `توقف تتبع الموظف ${parsed.userName} بعد تسجيل الانصراف.`);
          }
        } catch {
          //
        }
      });
      eventSource.addEventListener("presence_update", refreshSilent);
      eventSource.addEventListener("exit_alert", (ev: MessageEvent) => {
        fetchMapData(true);
        if (!isManager) return;
        try {
          const parsed = JSON.parse(ev.data || "{}");
          const alert = parsed.alert;
          if (alert?.userName) {
            showToast(
              "error",
              `تنبيه عاجل: غادر الموظف ${alert.userName} نطاق العمل (${alert.distanceMeters ?? "--"}م) دون تسجيل بصمة خروج!`
            );
          }
        } catch {
          //
        }
      });
      eventSource.addEventListener("security_post_updated", (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data || "{}");
          const updated: SecurityPost | undefined = parsed.post;
          if (updated && updated.branchId === selectedBranchId) {
            setSecurityPosts((prev) =>
              prev
                .map((p) => (p.id === updated.id ? updated : p))
                .sort((a, b) => a.slotNumber - b.slotNumber)
            );
          } else {
            fetchMapData(true);
          }
        } catch {
          fetchMapData(true);
        }
      });
      eventSource.addEventListener("security_post_created", (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data || "{}");
          const created: SecurityPost | undefined = parsed.post;
          if (created && created.branchId === selectedBranchId) {
            setSecurityPosts((prev) => {
              if (prev.some((p) => p.id === created.id)) return prev;
              return [...prev, created].sort((a, b) => a.slotNumber - b.slotNumber);
            });
          } else {
            fetchMapData(true);
          }
        } catch {
          fetchMapData(true);
        }
      });
      eventSource.addEventListener("security_post_deleted", (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data || "{}");
          if (parsed?.id) {
            setSecurityPosts((prev) => prev.filter((p) => p.id !== parsed.id));
          } else {
            fetchMapData(true);
          }
        } catch {
          fetchMapData(true);
        }
      });
      eventSource.addEventListener("security_posts_cleared", (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data || "{}");
          if (!parsed?.branchId || parsed.branchId === selectedBranchId) {
            setSecurityPosts([]);
            setSelectedPostId(null);
            setPlacingPostId(null);
            setConfirmDeletePostId(null);
          } else {
            fetchMapData(true);
          }
        } catch {
          fetchMapData(true);
        }
      });
      eventSource.addEventListener("branch_location_updated", (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data || "{}");
          const updatedBranch: BranchLocation | undefined = parsed.branch;
          if (updatedBranch) {
            setBranches((prev) =>
              prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b))
            );
            if (updatedBranch.id === selectedBranchId) {
              setActiveBranch(updatedBranch);
              onBranchUpdated?.(updatedBranch);
            }
          } else {
            fetchMapData(true);
          }
        } catch {
          fetchMapData(true);
        }
      });
      eventSource.onerror = () => {
        setSseConnected(false);
      };
    } catch {
      setSseConnected(false);
    }
    return () => {
      eventSource?.close();
      setSseConnected(false);
    };
  }, [user?.id, selectedBranchId, isManager, fetchMapData, showToast, onBranchUpdated]);

  // Recenter smoothly when branch changes & sync Ministry HQ draft coordinates / radius
  useEffect(() => {
    setViewportTarget({
      lat: activeBranch.lat,
      lng: activeBranch.lng,
      zoom: 17,
      nonce: Date.now(),
    });
  }, [activeBranch.id]);

  useEffect(() => {
    if (!placingMinistry) {
      setDraftMinistryLat(activeBranch.lat.toFixed(6));
      setDraftMinistryLng(activeBranch.lng.toFixed(6));
    }
    if (!editingGeofenceRadius) {
      setDraftRadiusInput(String(activeBranch.radiusMeters || 50));
    }
  }, [activeBranch.id, activeBranch.lat, activeBranch.lng, activeBranch.radiusMeters]);

  // Load retained movement history for an employee (Supervisor / authorized RBAC)
  const openMovementHistory = async (
    emp: LiveTrackingEmployeeItem,
    dateOverride?: string
  ) => {
    setHistoryModalEmp(emp);
    const targetDate = dateOverride || emp.attendanceDate || new Date().toISOString().slice(0, 10);
    setHistoryDateFilter(targetDate);
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `/api/radar/location-history?targetUserId=${encodeURIComponent(
          emp.userId
        )}&date=${encodeURIComponent(targetDate)}`,
        { headers: authHeaders }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تحميل سجل الحركة.");
      setHistoryBreadcrumbs(data.breadcrumbs || []);
      if (typeof data.retentionDays === "number") {
        setRetentionDays(data.retentionDays);
      }
    } catch (err: any) {
      setHistoryBreadcrumbs([]);
      showToast("error", err?.message || "تعذر جلب سجل الحركة.");
    } finally {
      setHistoryLoading(false);
    }
  };

  // Save Security Post Coordinates (click on map or drag marker)
  const updateSecurityPostCoords = async (
    postId: string,
    lat: number,
    lng: number
  ) => {
    if (!isManager) return;
    setSavingPostId(postId);
    try {
      const res = await fetch(`/api/radar/security-posts/${postId}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ lat, lng }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ موقع النقطة الأمنية.");
      if (data.post) {
        setSecurityPosts((prev) =>
          prev
            .map((p) => (p.id === data.post.id ? data.post : p))
            .sort((a, b) => a.slotNumber - b.slotNumber)
        );
      }
      setPlacingPostId(null);
      setSelectedPostId(postId);
      showToast("success", data.message || "تم حفظ إحداثيات الموقع الأمني بنجاح.");
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حفظ الموقع الأمني.");
    } finally {
      setSavingPostId(null);
    }
  };

  const openEditPost = (post: SecurityPost) => {
    setEditingPostId(post.id);
    setEditName(post.name);
    setEditDesc(post.description || "");
    setEditRadius(post.postRadiusMeters || 25);
    setEditEmployeeId(post.assignedEmployeeId || "");
  };

  const handleSavePostMetadata = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!isManager) return;
    setSavingPostId(postId);
    try {
      const res = await fetch(`/api/radar/security-posts/${postId}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim(),
          postRadiusMeters: Number(editRadius) || 25,
          assignedEmployeeId: editEmployeeId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ بيانات الموقع.");
      if (data.post) {
        setSecurityPosts((prev) =>
          prev
            .map((p) => (p.id === data.post.id ? data.post : p))
            .sort((a, b) => a.slotNumber - b.slotNumber)
        );
      }
      setEditingPostId(null);
      showToast("success", data.message || "تم حفظ بيانات الموقع الأمني بنجاح.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل تحديث بيانات النقطة.");
    } finally {
      setSavingPostId(null);
    }
  };

  const handleResetPost = async (postId: string) => {
    if (!isManager) return;
    setSavingPostId(postId);
    try {
      const res = await fetch(`/api/radar/security-posts/${postId}/reset`, {
        method: "POST",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل إعادة تعيين النقطة.");
      if (data.post) {
        setSecurityPosts((prev) =>
          prev
            .map((p) => (p.id === data.post.id ? data.post : p))
            .sort((a, b) => a.slotNumber - b.slotNumber)
        );
      }
      if (selectedPostId === postId) setSelectedPostId(null);
      showToast("info", data.message || "تم مسح إحداثيات الموقع لإعادة تحديده يدوياً.");
    } catch (err: any) {
      showToast("error", err?.message || "تعذر مسح إحداثيات النقطة.");
    } finally {
      setSavingPostId(null);
    }
  };

  const startMinistryPlacement = () => {
    if (!isPrimaryManager) {
      showToast("error", "صلاحية تعديل الموقع الرسمي المعتمد مخصصة للمدير الأساسي فقط.");
      return;
    }
    setPlacingPostId(null);
    setAddingNewPost(false);
    setNewPostMapCoords(null);
    setDeletingPostMode(false);
    setEditingGeofenceRadius(false);
    setSelectedPostId(null);
    setSelectedEmployeeId(null);
    setDraftMinistryLat(activeBranch.lat.toFixed(6));
    setDraftMinistryLng(activeBranch.lng.toFixed(6));
    setPlacingMinistry(true);
  };

  const cancelMinistryPlacement = () => {
    setPlacingMinistry(false);
    setConfirmLocationSaveOpen(false);
    setDraftMinistryLat(activeBranch.lat.toFixed(6));
    setDraftMinistryLng(activeBranch.lng.toFixed(6));
  };

  const PRESET_GEOFENCE_RADII = [50, 75, 100, 150, 200];

  const startRadiusEditor = () => {
    if (!isPrimaryManager) {
      showToast("error", "صلاحية تعديل نطاق الحضور الجغرافي مخصصة للمدير الأساسي فقط.");
      return;
    }
    setPlacingMinistry(false);
    setPlacingPostId(null);
    setDraftRadiusInput(String(activeBranch.radiusMeters || 50));
    setEditingGeofenceRadius(true);
  };

  const cancelRadiusEditor = () => {
    setEditingGeofenceRadius(false);
    setConfirmRadiusSaveOpen(false);
    setDraftRadiusInput(String(activeBranch.radiusMeters || 50));
  };

  const parsedDraftRadius = useMemo(() => {
    const n = Number(draftRadiusInput);
    if (!Number.isFinite(n) || n < 20 || n > 5000) return null;
    return Math.round(n);
  }, [draftRadiusInput]);

  const effectiveMapRadiusMeters =
    isPrimaryManager && editingGeofenceRadius && parsedDraftRadius !== null
      ? parsedDraftRadius
      : activeBranch.radiusMeters;

  const openLocationAuditLogs = async () => {
    setLocationAuditModalOpen(true);
    setLocationAuditLoading(true);
    try {
      const res = await fetch("/api/radar/location-audit-logs", {
        headers: authHeaders,
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.auditLogs)) {
        setLocationAuditLogs(data.auditLogs);
      }
    } catch {
      // ignore transient error
    } finally {
      setLocationAuditLoading(false);
    }
  };

  const handleRequestApproveRadius = () => {
    if (!isPrimaryManager) return;
    if (parsedDraftRadius === null) {
      showToast(
        "error",
        "يرجى إدخال قيمة صحيحة لنصف قطر النطاق بين 20 و 5000 متر."
      );
      return;
    }
    setConfirmRadiusSaveOpen(true);
  };

  const handleConfirmApproveRadius = async () => {
    if (!isPrimaryManager || parsedDraftRadius === null) return;
    setSavingRadius(true);
    try {
      const res = await fetch(`/api/radar/official-location`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          userId: user?.id,
          radiusMeters: parsedDraftRadius,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل اعتماد تعديل نطاق الحضور الجغرافي.");
      if (data.branch) {
        setActiveBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) => (b.id === data.branch.id ? data.branch : b))
        );
        setDraftRadiusInput(String(data.branch.radiusMeters));
        onBranchUpdated?.(data.branch);
      }
      setConfirmRadiusSaveOpen(false);
      setEditingGeofenceRadius(false);
      showToast(
        "success",
        data.message ||
          `تم اعتماد نطاق الحضور الجغرافي (${parsedDraftRadius} متراً) وتطبيقه مباشرة مع ثبات الموقع الرسمي للمنشأة.`
      );
    } catch (err: any) {
      showToast("error", err?.message || "تعذر اعتماد نطاق الحضور الجغرافي.");
    } finally {
      setSavingRadius(false);
    }
  };

  const parsedDraftMinistryCoords = useMemo(() => {
    const lat = Number(draftMinistryLat);
    const lng = Number(draftMinistryLng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { lat, lng };
  }, [draftMinistryLat, draftMinistryLng]);

  const handleRequestSaveMinistryLocation = () => {
    if (!isPrimaryManager) return;
    if (!parsedDraftMinistryCoords) {
      showToast(
        "error",
        "إحداثيات المنشأة المدخلة غير صالحة. تأكد من إدخال قيم رقمية صحيحة لخط العرض وخط الطول."
      );
      return;
    }
    setConfirmLocationSaveOpen(true);
  };

  const handleConfirmSaveMinistryLocation = async () => {
    if (!isPrimaryManager || !parsedDraftMinistryCoords) return;
    setSavingMinistry(true);
    try {
      const res = await fetch(`/api/radar/official-location`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          userId: user?.id,
          lat: parsedDraftMinistryCoords.lat,
          lng: parsedDraftMinistryCoords.lng,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ واعتماد الموقع الرسمي للمنشأة.");
      if (data.branch) {
        setActiveBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) => (b.id === data.branch.id ? data.branch : b))
        );
        setDraftMinistryLat(Number(data.branch.lat).toFixed(6));
        setDraftMinistryLng(Number(data.branch.lng).toFixed(6));
        onBranchUpdated?.(data.branch);
        setViewportTarget({
          lat: data.branch.lat,
          lng: data.branch.lng,
          zoom: 18,
          nonce: Date.now(),
        });
      }
      setConfirmLocationSaveOpen(false);
      setPlacingMinistry(false);
      showToast(
        "success",
        data.message ||
          "تم حفظ واعتماد الموقع الرسمي للمنشأة وتثبيته في قاعدة البيانات لجميع الموظفين والأجهزة."
      );
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حفظ واعتماد موقع المنشأة.");
    } finally {
      setSavingMinistry(false);
    }
  };

  const handleCreateCustomPost = async (e: React.FormEvent, enterPlaceModeAfter = false) => {
    e.preventDefault();
    if (!isManager) return;
    if (!newPostName.trim()) {
      showToast("error", "يرجى إدخال اسم الموقع الجديد.");
      return;
    }
    setCreatingPost(true);
    try {
      const hasPickedCoords = Boolean(newPostMapCoords);
      const res = await fetch("/api/radar/security-posts", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          branchId: activeBranch.id,
          name: newPostName.trim(),
          description: newPostDesc.trim(),
          postRadiusMeters: Number(newPostRadius) || 25,
          ...(newPostMapCoords
            ? { lat: newPostMapCoords.lat, lng: newPostMapCoords.lng }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل إضافة الموقع الجديد.");
      if (data.post) {
        setSecurityPosts((prev) => {
          if (prev.some((p) => p.id === data.post.id)) return prev;
          return [...prev, data.post].sort((a, b) => a.slotNumber - b.slotNumber);
        });
        if (hasPickedCoords) {
          setSelectedPostId(data.post.id);
          setPlacingPostId(null);
        } else if (enterPlaceModeAfter) {
          setPlacingMinistry(false);
          setPlacingPostId(data.post.id);
        }
      }
      setNewPostName("");
      setNewPostDesc("");
      setNewPostRadius(25);
      setNewPostMapCoords(null);
      setAddingNewPost(false);
      showToast(
        "success",
        hasPickedCoords
          ? `تمت إضافة وتثبيت الموقع «${data.post?.name}» على الخريطة بنجاح.`
          : enterPlaceModeAfter
          ? `تمت إضافة «${data.post?.name}». انقر الآن على خريطة الأقمار الصناعية لتحديد نقطته.`
          : data.message || "تمت إضافة الموقع الجديد بنجاح."
      );
    } catch (err: any) {
      showToast("error", err?.message || "تعذر إضافة الموقع.");
    } finally {
      setCreatingPost(false);
    }
  };

  const handleDeleteCustomPost = async (postId: string) => {
    if (!isManager || !postId) return;
    setDeletingPostId(postId);
    try {
      const res = await fetch(`/api/radar/security-posts/${postId}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حذف الموقع.");
      setSecurityPosts((prev) => {
        const remaining = prev.filter((p) => p.id !== postId);
        if (selectedDeletePostId === postId) {
          setSelectedDeletePostId(remaining[0]?.id || "");
        }
        return remaining;
      });
      if (selectedPostId === postId) setSelectedPostId(null);
      if (placingPostId === postId) setPlacingPostId(null);
      setConfirmDeletePostId(null);
      setDeletingPostMode(false);
      showToast("info", data.message || "تم حذف الموقع المسجل بنجاح.");
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حذف الموقع.");
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleClearBranchPosts = async () => {
    if (!isManager) return;
    setClearingBranchPosts(true);
    try {
      const res = await fetch(
        `/api/radar/security-posts/branch/${encodeURIComponent(activeBranch.id)}`,
        {
          method: "DELETE",
          headers: authHeaders,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حذف المواقع المسجلة للمنشأة.");
      setSecurityPosts([]);
      setSelectedPostId(null);
      setPlacingPostId(null);
      setSelectedDeletePostId("");
      setConfirmDeletePostId(null);
      setConfirmClearBranchPosts(false);
      setDeletingPostMode(false);
      showToast(
        "info",
        data.message ||
          "تم حذف جميع المواقع المسجلة للمنشأة فقط. يمكنك الآن إضافة المواقع التي تحددها بنفسك عبر الخريطة."
      );
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حذف المواقع المسجلة للمنشأة.");
    } finally {
      setClearingBranchPosts(false);
    }
  };

  const handleBranchSelect = (nextBranchId: string) => {
    setSelectedBranchId(nextBranchId);
    setPlacingPostId(null);
    setPlacingMinistry(false);
    setAddingNewPost(false);
    setNewPostMapCoords(null);
    setDeletingPostMode(false);
    setConfirmClearBranchPosts(false);
    setSelectedPostId(null);
    setSelectedEmployeeId(null);
    onBranchChange?.(nextBranchId);
  };

  const configuredPosts = useMemo(
    () => securityPosts.filter((p) => p.isConfigured && p.lat !== null && p.lng !== null),
    [securityPosts]
  );

  // Passive helper: find nearest configured post from employee's live GPS without requiring employee input
  const getNearestPostLabel = useCallback(
    (emp: LiveTrackingEmployeeItem): { postId: string; postName: string; distance: number } | null => {
      if (emp.nearestPostId && emp.nearestPostName && typeof emp.nearestPostDistanceMeters === "number") {
        return {
          postId: emp.nearestPostId,
          postName: emp.nearestPostName,
          distance: emp.nearestPostDistanceMeters,
        };
      }
      if (!emp.coords || configuredPosts.length === 0) return null;
      let best: { postId: string; postName: string; distance: number } | null = null;
      for (const p of configuredPosts) {
        if (p.lat === null || p.lng === null) continue;
        const d = haversineDistanceMeters(emp.coords, { lat: p.lat, lng: p.lng });
        if (!best || d < best.distance) {
          best = { postId: p.id, postName: p.name, distance: d };
        }
      }
      return best;
    },
    [configuredPosts]
  );

  const placingPost = securityPosts.find((p) => p.id === placingPostId) || null;
  const selectedPost = securityPosts.find((p) => p.id === selectedPostId) || null;
  const selectedEmployee =
    employees.find((e) => e.userId === selectedEmployeeId) || null;

  const configuredPostsCount = configuredPosts.length;
  const liveEmployeesCount = employees.filter((e) => e.isLiveTracking).length;
  const insideEmployeesCount = employees.filter(
    (e) => e.coords && e.isWithinRadar && e.isLiveTracking
  ).length;
  const outsideEmployeesCount = employees.filter(
    (e) => e.coords && !e.isWithinRadar && e.isLiveTracking
  ).length;
  const leftEmployeesCount = employees.filter(
    (e) => e.attendanceStatus === "left"
  ).length;

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      // 1. Attendance / Live status filter
      if (employeeFilter === "live" && !emp.isLiveTracking) return false;
      if (employeeFilter === "inside" && !(emp.coords && emp.isWithinRadar)) return false;
      if (
        employeeFilter === "outside" &&
        !(emp.coords && !emp.isWithinRadar && emp.isLiveTracking)
      )
        return false;
      if (employeeFilter === "left" && emp.attendanceStatus !== "left") return false;

      // 2. Shift filter (works across all shifts: morning/evening/night/unassigned/overtime)
      if (selectedShiftFilter !== "all") {
        const empShiftKey = emp.shiftId || `custom:${emp.shiftName}`;
        if (empShiftKey !== selectedShiftFilter && emp.shiftName !== selectedShiftFilter) {
          return false;
        }
      }

      // 3. Location filter (inside 180m / outside / nearest security post 1..5)
      if (selectedLocationFilter !== "all") {
        if (selectedLocationFilter === "inside_branch") {
          if (!emp.coords || !emp.isWithinRadar) return false;
        } else if (selectedLocationFilter === "outside_branch") {
          if (!emp.coords || emp.isWithinRadar) return false;
        } else {
          const nearest = getNearestPostLabel(emp);
          if (!nearest || nearest.postId !== selectedLocationFilter) return false;
        }
      }

      return true;
    });
  }, [
    employees,
    employeeFilter,
    selectedShiftFilter,
    selectedLocationFilter,
    getNearestPostLabel,
  ]);

  const handleAuthFailure = useCallback(() => {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    setMapLoadError(
      "تعذر تحميل طبقة الأقمار الصناعية لخرائط جوجل (تحقق من مفتاح API أو الحصة المتاحة)."
    );
  }, []);

  return (
    <div
      className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl shadow-xs overflow-hidden text-slate-800 dark:text-slate-100"
      dir="rtl"
    >
      {/* Inline Notification Toast */}
      {toast && (
        <div
          className={`px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 border-b ${
            toast.type === "success"
              ? "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-200"
              : toast.type === "error"
              ? "bg-red-600 border-red-700 text-white"
              : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Satellite Header Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 md:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b-2 border-cyan-400/50">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <Satellite className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm md:text-base font-black text-white">{title}</h2>
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-bold">
                نطاق {activeBranch.radiusMeters}م · 24/7
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 ${
                  mapsSdkStatus === APILoadingStatus.LOADED && sseConnected
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                    : mapsSdkStatus === APILoadingStatus.AUTH_FAILURE ||
                      mapsSdkStatus === APILoadingStatus.FAILED
                    ? "bg-red-500/20 text-red-200 border border-red-400/30"
                    : "bg-white/10 text-slate-200 border border-white/15"
                }`}
              >
                <Radio
                  className={`w-3 h-3 ${
                    mapsSdkStatus === APILoadingStatus.LOADED && sseConnected
                      ? "animate-pulse"
                      : ""
                  }`}
                />
                <span>
                  {mapsSdkStatus === APILoadingStatus.LOADED
                    ? sseConnected
                      ? "تتبع GPS وخرائط Google مباشر (جميع الورديات)"
                      : "خرائط Google متصلة"
                    : mapsSdkStatus === APILoadingStatus.AUTH_FAILURE ||
                      mapsSdkStatus === APILoadingStatus.FAILED
                    ? "تعذر تحميل الخريطة"
                    : "جاري اتصال الخريطة..."}
                </span>
              </span>
            </div>
            <p className="text-[11px] text-cyan-200/90 mt-0.5">
              يعمل تلقائياً صباحاً ومساءً وليلاً لجميع الورديات فور تسجيل الحضور ويتوقف عند تسجيل الانصراف • المواقع الأمنية ({securityPosts.length})
            </p>
          </div>
        </div>

        {/* Map Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1.5 bg-white/10 border border-cyan-400/30 rounded-xl px-2.5 py-1.5 text-[11px]"
            title="الموقع الرسمي الوحيد المثبّت في قاعدة البيانات لجميع الموظفين والأجهزة"
          >
            <Building2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="font-bold text-white">الموقع الرسمي المثبّت</span>
            <span className="font-mono tabular-nums text-cyan-200 text-[10px]" dir="ltr">
              ({activeBranch.lat.toFixed(5)}, {activeBranch.lng.toFixed(5)})
            </span>
          </div>

          <div className="flex items-center bg-white/10 border border-white/15 rounded-xl p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMapTypeId("hybrid")}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                mapTypeId === "hybrid"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-cyan-100 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>قمر صناعي + مسميات</span>
            </button>
            <button
              type="button"
              onClick={() => setMapTypeId("satellite")}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                mapTypeId === "satellite"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-cyan-100 hover:text-white"
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              <span>قمر صناعي صافي</span>
            </button>
          </div>

          {isPrimaryManager ? (
            <>
              <button
                type="button"
                onClick={() =>
                  editingGeofenceRadius ? cancelRadiusEditor() : startRadiusEditor()
                }
                className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  editingGeofenceRadius
                    ? "bg-[#0891b2] text-white border-cyan-300 shadow-sm"
                    : "bg-white/10 hover:bg-white/20 text-white border-white/20"
                }`}
                title="تعديل نطاق الحضور الجغرافي بالمتر (صلاحية المدير الأساسي فقط)"
              >
                <Radar className="w-3.5 h-3.5 text-cyan-300" />
                <span>نطاق الحضور ({activeBranch.radiusMeters}م)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  placingMinistry ? cancelMinistryPlacement() : startMinistryPlacement()
                }
                className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                  placingMinistry
                    ? "bg-[#0891b2] text-white border-cyan-300 shadow-sm"
                    : "bg-cyan-500/90 hover:bg-cyan-400 text-slate-950 border-cyan-300"
                }`}
                title="فتح الخريطة لتحريك العلامة وتحديث الموقع الرسمي المعتمد (للمدير الأساسي فقط)"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>تعديل الموقع المعتمد</span>
              </button>
            </>
          ) : (
            <div className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] font-bold text-cyan-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-cyan-300" />
              <span>الموقع المعتمد محمي (للمدير الأساسي فقط)</span>
            </div>
          )}

          {isManager && (
            <button
              type="button"
              onClick={openLocationAuditLogs}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="سجل تغييرات الموقع الرسمي المعتمد في سجل العمليات"
            >
              <History className="w-3.5 h-3.5 text-cyan-300" />
              <span>سجل الموقع</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setViewportTarget({
                lat: activeBranch.lat,
                lng: activeBranch.lng,
                zoom: 17,
                nonce: Date.now(),
              })
            }
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
            title="تمركز الخريطة على الموقع الرسمي المثبّت"
          >
            <Crosshair className="w-3.5 h-3.5 text-cyan-300" />
            <span>تمركز المقر</span>
          </button>

          <button
            type="button"
            onClick={() => fetchMapData(false)}
            disabled={loading}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
            title="تحديث فوري"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Live Tracking KPI Strip across ALL Shifts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-[#cadce9] dark:divide-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] border-b border-[#cadce9] dark:border-[#163d61] text-xs">
        <div className="p-3 flex items-center justify-between">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block font-semibold">المتحضرون النشطون (كل الورديات)</span>
            <span className="text-lg font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">
              {liveEmployeesCount}
            </span>
          </div>
          <Navigation className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
        </div>

        <div className="p-3 flex items-center justify-between">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block font-semibold">
              داخل النطاق ({activeBranch.radiusMeters}م)
            </span>
            <span className="text-lg font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {insideEmployeesCount}
            </span>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
        </div>

        <div className="p-3 flex items-center justify-between">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block font-semibold">خارج النطاق أثناء الدوام</span>
            <span
              className={`text-lg font-black font-mono tabular-nums ${
                outsideEmployeesCount > 0 ? "text-red-600 dark:text-red-400" : "text-slate-400 dark:text-slate-500"
              }`}
            >
              {outsideEmployeesCount}
            </span>
          </div>
          <ShieldAlert
            className={`w-5 h-5 ${
              outsideEmployeesCount > 0 ? "text-red-600 dark:text-red-400 animate-pulse" : "text-slate-400 dark:text-slate-500"
            }`}
          />
        </div>

        <div className="p-3 flex items-center justify-between">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block font-semibold">المواقع الأمنية المفعّلة</span>
            <span className="text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-cyan-300">
              {configuredPostsCount} / {securityPosts.length}
            </span>
          </div>
          <Shield className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
        </div>
      </div>

      {/* Shift-wide Live Status Ribbon */}
      {availableShifts.length > 0 && (
        <div className="bg-white dark:bg-[#081d33] border-b border-[#cadce9] dark:border-[#163d61] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
              <span>التغطية اللحظية بالورديات:</span>
            </span>
            {availableShifts.map((sh) => {
              const isShiftSelected = selectedShiftFilter === sh.id;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() =>
                    setSelectedShiftFilter(isShiftSelected ? "all" : sh.id)
                  }
                  className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                    isShiftSelected
                      ? "bg-[#0891b2] text-white border-[#0891b2]"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2]"
                  }`}
                >
                  <span>{sh.name}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded font-mono tabular-nums text-[10px] ${
                      isShiftSelected
                        ? "bg-white/20 text-white font-black"
                        : sh.activeCheckedInCount > 0
                        ? "bg-cyan-100 dark:bg-cyan-500/20 text-[#0891b2] dark:text-cyan-300 font-black"
                        : "bg-slate-200 dark:bg-[#06182c] text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {sh.activeCheckedInCount}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
            الاحتفاظ بسجل الحركة: {retentionDays} يوماً (حسب الصلاحيات)
          </span>
        </div>
      )}

      {/* Official Pinned Geolocation Placement Panel (Primary Manager Only) */}
      {isPrimaryManager && placingMinistry && (
        <div className="bg-cyan-50 dark:bg-cyan-500/10 border-b-2 border-[#0891b2] px-4 py-3.5 space-y-3 text-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 font-bold text-[#0a2540] dark:text-white">
              <Building2 className="w-5 h-5 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <div className="text-xs sm:text-sm font-black">
                  تعديل الموقع الرسمي المعتمد للمنشأة ({activeBranch.name})
                </div>
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                  حرّك العلامة على خريطة GPS أو انقر على الموقع الجديد المطلوب (أو أدخل الإحداثيات يدوياً)، ولن يتم اعتماد الموقع الجديد إلا بعد الضغط على «حفظ واعتماد الموقع» وتأكيد العملية.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 font-bold text-[11px] shrink-0 self-start lg:self-auto">
              النطاق الجغرافي المعتمد: {activeBranch.radiusMeters}م
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                خط العرض (Latitude)
              </label>
              <input
                type="number"
                step="0.000001"
                value={draftMinistryLat}
                onChange={(e) => setDraftMinistryLat(e.target.value)}
                dir="ltr"
                className="w-40 px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                placeholder="21.543300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                خط الطول (Longitude)
              </label>
              <input
                type="number"
                step="0.000001"
                value={draftMinistryLng}
                onChange={(e) => setDraftMinistryLng(e.target.value)}
                dir="ltr"
                className="w-40 px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                placeholder="39.172800"
              />
            </div>

            {parsedDraftMinistryCoords && (
              <button
                type="button"
                onClick={() =>
                  setViewportTarget({
                    lat: parsedDraftMinistryCoords.lat,
                    lng: parsedDraftMinistryCoords.lng,
                    zoom: 18,
                    nonce: Date.now(),
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] hover:bg-slate-100 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                <span>معاينة على الخريطة</span>
              </button>
            )}

            <div className="flex items-center gap-2 mr-auto">
              <button
                type="button"
                disabled={savingMinistry || !parsedDraftMinistryCoords}
                onClick={handleRequestSaveMinistryLocation}
                className="px-4 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white font-black flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {savingMinistry ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-cyan-100" />
                )}
                <span>{savingMinistry ? "جاري الاعتماد..." : "حفظ واعتماد الموقع"}</span>
              </button>

              <button
                type="button"
                disabled={savingMinistry}
                onClick={cancelMinistryPlacement}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-200 font-bold hover:bg-slate-100 dark:hover:bg-[#123960] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Geofence Radius Control Panel (Primary Manager Only — Preserves Official Facility Location) */}
      {isPrimaryManager && editingGeofenceRadius && (
        <div className="bg-cyan-50/80 dark:bg-cyan-500/10 border-b-2 border-[#0891b2] px-4 py-3.5 space-y-3 text-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 font-bold text-[#0a2540] dark:text-white">
              <Radar className="w-5 h-5 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <div className="text-xs sm:text-sm font-black">
                  تعديل نطاق الحضور الجغرافي بالمتر ({activeBranch.name})
                </div>
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                  النطاق الافتراضي المعتمد هو 50 متراً حول الموقع الرسمي. يمكنك تغييره من قِبل المدير الأساسي فقط، ولن يُعتمد التعديل إلا بعد الضغط على «اعتماد» وتأكيد الحفظ.
                </p>
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-bold text-[11px] shrink-0 self-start lg:self-auto"
              dir="ltr"
            >
              HQ: {activeBranch.lat.toFixed(5)}, {activeBranch.lng.toFixed(5)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 ml-1">اختيارات سريعة:</span>
            {PRESET_GEOFENCE_RADII.map((presetMeters) => {
              const isSelectedPreset = parsedDraftRadius === presetMeters;
              return (
                <button
                  key={presetMeters}
                  type="button"
                  onClick={() => setDraftRadiusInput(String(presetMeters))}
                  className={`px-3 py-1.5 rounded-lg border font-mono tabular-nums text-xs font-black cursor-pointer transition-all ${
                    isSelectedPreset
                      ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                      : "bg-white dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 border-[#cadce9] dark:border-[#184468]"
                  }`}
                >
                  {presetMeters} م{presetMeters === 50 ? " (الافتراضي)" : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                أو أدخل رقم مخصص (بالمتر):
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={20}
                  max={5000}
                  step={1}
                  value={draftRadiusInput}
                  onChange={(e) => setDraftRadiusInput(e.target.value)}
                  dir="ltr"
                  className="w-32 px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] font-mono text-xs font-black text-[#0891b2] dark:text-cyan-300 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  placeholder="50"
                />
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">متر</span>
              </div>
            </div>

            <div className="flex-1 min-w-[180px] max-w-xs pb-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                <span>ضبط تدريجي (20م – 500م)</span>
                <span className="font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">
                  المعاينة: {effectiveMapRadiusMeters}م
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={500}
                step={5}
                value={Math.min(500, Math.max(20, parsedDraftRadius ?? activeBranch.radiusMeters))}
                onChange={(e) => setDraftRadiusInput(e.target.value)}
                className="w-full accent-[#0891b2] h-2 bg-cyan-200/70 dark:bg-[#06182c] rounded-lg cursor-pointer"
              />
            </div>

            {parsedDraftRadius === null && (
              <span className="text-[11px] font-bold text-red-700 dark:text-red-300 pb-1.5">
                أدخل رقماً صحيحاً بين 20 و 5000 متر
              </span>
            )}

            <div className="flex items-center gap-2 mr-auto">
              <button
                type="button"
                disabled={savingRadius || parsedDraftRadius === null}
                onClick={handleRequestApproveRadius}
                className="px-4 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white font-black flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {savingRadius ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-cyan-100" />
                )}
                <span>{savingRadius ? "جاري الاعتماد..." : "حفظ واعتماد النطاق"}</span>
              </button>

              <button
                type="button"
                disabled={savingRadius}
                onClick={cancelRadiusEditor}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-200 font-bold hover:bg-slate-100 dark:hover:bg-[#123960] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Site via Satellite Map Banner */}
      {isManager && addingNewPost && !placingMinistry && (
        <div className="bg-cyan-50 dark:bg-cyan-500/10 border-b border-cyan-300 dark:border-cyan-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#0a2540] dark:text-cyan-100">
            <MapPin className="w-4 h-4 shrink-0 text-[#0891b2] dark:text-cyan-300" />
            <span>
              {newPostMapCoords
                ? `تم تحديد نقطة الموقع الجديد (${newPostMapCoords.lat.toFixed(5)}, ${newPostMapCoords.lng.toFixed(5)}). اكتب اسم الموقع واضغط «تثبيت وحفظ» (أو انقر/اسحب الدبوس لتعديل المكان).`
                : "وضع الإضافة عن طريق الخريطة نشط: انقر مباشرة على خريطة الأقمار الصناعية لاختيار مكان الموقع الجديد."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAddingNewPost(false);
              setNewPostMapCoords(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-bold hover:bg-slate-100 dark:hover:bg-[#123960] cursor-pointer self-start sm:self-auto"
          >
            إلغاء الإضافة
          </button>
        </div>
      )}

      {/* Placement Mode Guide Banner for Existing Security Posts */}
      {isManager && placingPost && !placingMinistry && !addingNewPost && (
        <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-300 dark:border-amber-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-amber-100">
            <MapPin className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <span>
              وضع التحديد اليدوي نشط: انقر مباشرة على خريطة الأقمار الصناعية لتثبيت موقع «
              {placingPost.name}» (الموقع رقم {placingPost.slotNumber}) وحفظه تلقائياً
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPlacingPostId(null)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-bold hover:bg-slate-100 dark:hover:bg-[#123960] cursor-pointer self-start sm:self-auto"
          >
            إلغاء التحديد
          </button>
        </div>
      )}

      {/* Main Grid: Satellite Map (8 cols) + 5 Security Posts Panel (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Map Column */}
        <div className="lg:col-span-8 relative bg-[#06182c]">
          {!configLoaded ? (
            <div className="h-[480px] lg:h-[560px] flex flex-col items-center justify-center gap-3 text-slate-200 bg-[#06182c]">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
              <span className="text-xs font-bold">جاري تهيئة خريطة الأقمار الصناعية...</span>
            </div>
          ) : !apiKey ? (
            <div className="h-[480px] lg:h-[560px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#06182c] text-slate-200">
              <Satellite className="w-10 h-10 text-cyan-400" />
              <h3 className="text-sm font-black text-white">
                مفتاح خرائط جوجل (Google Maps API Key) غير متاح في بيئة التشغيل الحالية
              </h3>
              <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                لإظهار صور الأقمار الصناعية الحية وتثبيت المواقع الأمنية الخمسة، تأكد من توفر{" "}
                <code className="font-mono bg-white/10 px-1.5 py-0.5 rounded text-cyan-300">
                  VITE_GOOGLE_MAPS_API_KEY
                </code>{" "}
                وإعادة تشغيل الخادم.
              </p>
            </div>
          ) : (
            <div className="h-[480px] lg:h-[560px] w-full relative">
              {(mapLoadError || employees.filter((e) => e.coords !== null).length === 0) && (
                <div className="absolute top-3 right-3 left-3 z-20 flex flex-col items-center gap-2 pointer-events-none">
                  {mapLoadError && (
                    <div className="pointer-events-auto w-full bg-amber-50/95 border border-amber-300 text-amber-950 px-3 py-2 rounded-xl text-xs font-bold shadow">
                      {mapLoadError}
                    </div>
                  )}
                  {employees.filter((e) => e.coords !== null).length === 0 && (
                    <div className="bg-[#081d33]/92 backdrop-blur-xs border border-cyan-400/45 text-cyan-100 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2">
                      <Radio className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span>بانتظار تسجيل الموظفين — لا توجد مواقع فعلية على الخريطة حالياً</span>
                    </div>
                  )}
                </div>
              )}

              <APIProvider apiKey={apiKey} language="ar" region="SA">
                <GoogleMap
                  id="security-satellite-map"
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                  defaultCenter={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                  defaultZoom={17}
                  mapTypeId={mapTypeId}
                  gestureHandling="greedy"
                  draggableCursor={
                    placingMinistry || placingPostId || addingNewPost ? "crosshair" : undefined
                  }
                  streetViewControl={false}
                  fullscreenControl={true}
                  mapTypeControl={false}
                  style={{ width: "100%", height: "100%" }}
                  onClick={(ev) => {
                    if (!isManager) return;
                    const latLng = ev.detail.latLng;
                    if (!latLng) return;
                    if (isPrimaryManager && placingMinistry) {
                      setDraftMinistryLat(latLng.lat.toFixed(6));
                      setDraftMinistryLng(latLng.lng.toFixed(6));
                      return;
                    }
                    if (addingNewPost) {
                      setNewPostMapCoords({
                        lat: Number(latLng.lat.toFixed(6)),
                        lng: Number(latLng.lng.toFixed(6)),
                      });
                      return;
                    }
                    if (placingPostId) {
                      updateSecurityPostCoords(placingPostId, latLng.lat, latLng.lng);
                    }
                  }}
                >
                  <MapViewportController
                    targetCenter={viewportTarget}
                    onStatusChange={setMapsSdkStatus}
                    onAuthFailure={handleAuthFailure}
                  />

                  {/* Branch Geofence Circle (Live-resizes immediately during Supervisor radius preview; commits on اعتماد) */}
                  <Circle
                    center={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                    radius={effectiveMapRadiusMeters}
                    fillColor={
                      isManager && editingGeofenceRadius ? "#0284c7" : "#06b6d4"
                    }
                    fillOpacity={
                      placingMinistry ? 0.06 : editingGeofenceRadius ? 0.2 : 0.14
                    }
                    strokeColor={
                      isManager && editingGeofenceRadius ? "#38bdf8" : "#22d3ee"
                    }
                    strokeOpacity={placingMinistry ? 0.5 : 0.95}
                    strokeWeight={editingGeofenceRadius ? 3 : 2}
                  />

                  {/* Preview Official Location Marker & Geofence Circle ONLY when Primary Manager clicked "تعديل الموقع المعتمد" */}
                  {isPrimaryManager && placingMinistry && parsedDraftMinistryCoords && (
                    <>
                      <Circle
                        center={parsedDraftMinistryCoords}
                        radius={activeBranch.radiusMeters}
                        fillColor="#0891b2"
                        fillOpacity={0.16}
                        strokeColor="#22d3ee"
                        strokeOpacity={0.95}
                        strokeWeight={2}
                      />
                      <AdvancedMarker
                        position={parsedDraftMinistryCoords}
                        title="الموقع الجديد المقترح للمنشأة (اسحب للضبط)"
                        draggable={true}
                        onDragEnd={(ev) => {
                          if (!ev.latLng) return;
                          setDraftMinistryLat(ev.latLng.lat().toFixed(6));
                          setDraftMinistryLng(ev.latLng.lng().toFixed(6));
                        }}
                      >
                        <div className="flex flex-col items-center">
                          <div className="px-2.5 py-0.5 rounded-md bg-[#0891b2] text-white border border-white text-[10px] font-black shadow-lg whitespace-nowrap mb-1">
                            الموقع الجديد المقترح (اضغط حفظ واعتماد الموقع)
                          </div>
                          <Pin
                            background="#0891b2"
                            borderColor="#ffffff"
                            glyphColor="#ffffff"
                            glyphText="جديد"
                          />
                        </div>
                      </AdvancedMarker>
                    </>
                  )}

                  {/* Preview Marker & Circle when Supervisor clicks the map to add a new location */}
                  {isManager && addingNewPost && newPostMapCoords && (
                    <>
                      <Circle
                        center={newPostMapCoords}
                        radius={Number(newPostRadius) || 25}
                        fillColor="#0ea5e9"
                        fillOpacity={0.2}
                        strokeColor="#38bdf8"
                        strokeOpacity={0.95}
                        strokeWeight={2}
                      />
                      <AdvancedMarker
                        position={newPostMapCoords}
                        title="الموقع الجديد المحدد من الخريطة (اسحب للتعديل)"
                        draggable={true}
                        onDragEnd={(ev) => {
                          if (!ev.latLng) return;
                          setNewPostMapCoords({
                            lat: Number(ev.latLng.lat().toFixed(6)),
                            lng: Number(ev.latLng.lng().toFixed(6)),
                          });
                        }}
                      >
                        <div className="flex flex-col items-center">
                          <div className="px-2.5 py-0.5 rounded-md bg-sky-500 text-white border border-white text-[10px] font-black shadow-lg whitespace-nowrap mb-1">
                            {newPostName.trim() ? `جديد: ${newPostName.trim()}` : "موقع جديد (ثبّت من اللوحة)"}
                          </div>
                          <Pin
                            background="#0284c7"
                            borderColor="#ffffff"
                            glyphColor="#ffffff"
                            glyphText="+"
                          />
                        </div>
                      </AdvancedMarker>
                    </>
                  )}

                  {/* Official Pinned Facility Marker (Locked unless Primary Manager enters "تعديل الموقع المعتمد" mode) */}
                  <AdvancedMarker
                    position={{ lat: activeBranch.lat, lng: activeBranch.lng }}
                    title={
                      isPrimaryManager && placingMinistry
                        ? `${activeBranch.name} — اسحب العلامة لتحديد الموقع الجديد`
                        : `${activeBranch.name} — الموقع الرسمي المعتمد`
                    }
                    draggable={isPrimaryManager && placingMinistry}
                    onDragEnd={(ev) => {
                      if (!isPrimaryManager || !placingMinistry || !ev.latLng) return;
                      setDraftMinistryLat(ev.latLng.lat().toFixed(6));
                      setDraftMinistryLng(ev.latLng.lng().toFixed(6));
                    }}
                    onClick={() => {
                      setViewportTarget({
                        lat: activeBranch.lat,
                        lng: activeBranch.lng,
                        zoom: 17,
                        nonce: Date.now(),
                      });
                    }}
                  >
                    <div className="flex flex-col items-center">
                      <div className="px-2 py-0.5 rounded-md bg-[#0a2540] text-cyan-300 border border-[#22d3ee] text-[10px] font-black shadow-lg whitespace-nowrap mb-1">
                        {placingMinistry
                          ? `الموقع المعتمد السابق (${activeBranch.radiusMeters}م)`
                          : editingGeofenceRadius
                          ? `معاينة النطاق (${effectiveMapRadiusMeters}م)`
                          : `الموقع الرسمي المعتمد (${activeBranch.radiusMeters}م)`}
                      </div>
                      <Pin
                        background="#0a2540"
                        borderColor="#22d3ee"
                        glyphColor="#22d3ee"
                        glyphText="مقر"
                      />
                    </div>
                  </AdvancedMarker>

                  {/* 5 Security Posts (Manual Supervisor Placement) */}
                  {configuredPosts.map((post) => {
                    const isSelected = selectedPostId === post.id;
                    return (
                      <React.Fragment key={post.id}>
                        {isSelected && (
                          <Circle
                            center={{ lat: post.lat!, lng: post.lng! }}
                            radius={post.postRadiusMeters || 25}
                            fillColor="#0891b2"
                            fillOpacity={0.22}
                            strokeColor="#22d3ee"
                            strokeOpacity={0.95}
                            strokeWeight={2}
                          />
                        )}
                        <AdvancedMarker
                          position={{ lat: post.lat!, lng: post.lng! }}
                          title={`${post.slotNumber}. ${post.name}`}
                          clickable={true}
                          draggable={isManager}
                          onClick={() => {
                            setSelectedEmployeeId(null);
                            setSelectedPostId(post.id);
                          }}
                          onDragEnd={(ev) => {
                            if (!isManager || !ev.latLng) return;
                            updateSecurityPostCoords(
                              post.id,
                              ev.latLng.lat(),
                              ev.latLng.lng()
                            );
                          }}
                        >
                          <div className="flex flex-col items-center cursor-pointer">
                            <div
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black shadow-md whitespace-nowrap mb-1 border ${
                                isSelected
                                  ? "bg-[#0891b2] text-white border-white"
                                  : "bg-[#0f172a]/95 text-cyan-300 border-cyan-400/70"
                              }`}
                            >
                              <span>
                                {post.slotNumber}. {post.name}
                              </span>
                            </div>
                            <Pin
                              background={isSelected ? "#0891b2" : "#0f172a"}
                              borderColor="#22d3ee"
                              glyphColor="#ffffff"
                              glyphText={String(post.slotNumber)}
                            />
                          </div>
                        </AdvancedMarker>
                      </React.Fragment>
                    );
                  })}

                  {/* Selected Security Post InfoWindow */}
                  {selectedPost &&
                    selectedPost.isConfigured &&
                    selectedPost.lat !== null &&
                    selectedPost.lng !== null && (
                      <InfoWindow
                        position={{ lat: selectedPost.lat, lng: selectedPost.lng }}
                        onCloseClick={() => setSelectedPostId(null)}
                      >
                        <div className="p-1 text-right text-xs space-y-1.5 max-w-[240px]" dir="rtl">
                          <div className="font-black text-[#0a2540]">
                            الموقع {selectedPost.slotNumber}: {selectedPost.name}
                          </div>
                          {selectedPost.description && (
                            <div className="text-slate-600 text-[11px]">
                              {selectedPost.description}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-700 font-mono tabular-nums">
                            {selectedPost.lat.toFixed(5)}, {selectedPost.lng.toFixed(5)}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            نطاق النقطة: {selectedPost.postRadiusMeters || 25}م
                            {selectedPost.assignedEmployeeName
                              ? ` · المكلّف: ${selectedPost.assignedEmployeeName}`
                              : ""}
                          </div>
                          {isManager && (
                            <div className="space-y-1.5 pt-1 border-t border-slate-200">
                              <div className="text-[10px] text-[#0891b2] font-semibold">
                                يمكنك سحب الدبوس مباشرة على الخريطة لتعديل الموقع.
                              </div>
                              {confirmDeletePostId === selectedPost.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={deletingPostId === selectedPost.id}
                                    onClick={() => handleDeleteCustomPost(selectedPost.id)}
                                    className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    {deletingPostId === selectedPost.id
                                      ? "جاري الحذف..."
                                      : "تأكيد الحذف"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePostId(null)}
                                    className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePostId(selectedPost.id)}
                                  className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>حذف هذا الموقع</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </InfoWindow>
                    )}

                  {/* Selected Employee Live Movement Trail Polyline */}
                  {selectedEmployee && selectedEmployee.trail.length > 1 && (
                    <Polyline
                      path={selectedEmployee.trail.map((pt) => ({
                        lat: pt.lat,
                        lng: pt.lng,
                      }))}
                      strokeColor="#22d3ee"
                      strokeOpacity={0.9}
                      strokeWeight={4}
                    />
                  )}

                  {/* Live Employee GPS Markers across ALL Shifts */}
                  {filteredEmployees
                    .filter((emp) => emp.coords !== null)
                    .map((emp) => {
                      const isSel = selectedEmployeeId === emp.userId;
                      const pinBg =
                        emp.attendanceStatus === "left"
                          ? "#64748b"
                          : emp.isWithinRadar
                          ? "#059669"
                          : "#dc2626";
                      return (
                        <AdvancedMarker
                          key={emp.userId}
                          position={emp.coords!}
                          title={`${emp.userName} — ${emp.shiftName} (${emp.distanceMeters ?? "--"}م)`}
                          clickable={true}
                          onClick={() => {
                            setSelectedPostId(null);
                            setSelectedEmployeeId(emp.userId);
                          }}
                        >
                          <div className="flex flex-col items-center cursor-pointer">
                            <div
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shadow-md whitespace-nowrap mb-1 border flex items-center gap-1 ${
                                emp.attendanceStatus === "left"
                                  ? "bg-slate-800/95 text-slate-200 border-slate-500"
                                  : emp.isWithinRadar
                                  ? "bg-emerald-950/95 text-emerald-200 border-emerald-400"
                                  : "bg-red-950/95 text-red-200 border-red-400"
                              } ${isSel ? "ring-2 ring-cyan-400" : ""}`}
                            >
                              {emp.isLiveTracking && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                    emp.isWithinRadar ? "bg-emerald-400" : "bg-red-400"
                                  }`}
                                />
                              )}
                              <span>{emp.userName}</span>
                              <span className="opacity-80 text-[9px]">
                                ({emp.shiftName})
                              </span>
                              {typeof emp.distanceMeters === "number" && (
                                <span className="font-mono tabular-nums opacity-90">
                                  {emp.distanceMeters}م
                                </span>
                              )}
                            </div>
                            <Pin
                              background={pinBg}
                              borderColor="#ffffff"
                              glyphColor="#ffffff"
                              glyphText={emp.userName.slice(0, 2)}
                            />
                          </div>
                        </AdvancedMarker>
                      );
                    })}

                  {/* Selected Employee InfoWindow */}
                  {selectedEmployee && selectedEmployee.coords && (
                    <InfoWindow
                      position={selectedEmployee.coords}
                      onCloseClick={() => setSelectedEmployeeId(null)}
                    >
                      <div className="p-1 text-right text-xs space-y-1 max-w-[260px]" dir="rtl">
                        <div className="font-black text-slate-900">
                          {selectedEmployee.userName}{" "}
                          <span className="font-mono text-[10px] text-slate-500">
                            ({selectedEmployee.employeeId})
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-[#0891b2]">
                          الوردية: {selectedEmployee.shiftName}
                          {selectedEmployee.shiftTimeRange
                            ? ` (${selectedEmployee.shiftTimeRange})`
                            : ""}
                        </div>
                        <div className="text-[11px] text-slate-700">
                          الحالة الجغرافية:{" "}
                          <span
                            className={
                              selectedEmployee.isWithinRadar
                                ? "text-emerald-700 font-bold"
                                : "text-red-700 font-bold"
                            }
                          >
                            {selectedEmployee.isWithinRadar
                              ? `داخل النطاق (${selectedEmployee.distanceMeters ?? 0}م)`
                              : `خارج النطاق (${selectedEmployee.distanceMeters ?? "--"}م)`}
                          </span>
                        </div>
                        {(() => {
                          const nearest = getNearestPostLabel(selectedEmployee);
                          if (!nearest) return null;
                          return (
                            <div className="text-[11px] text-[#0891b2] font-bold">
                              أقرب موقع أمني: {nearest.postName} ({nearest.distance}م)
                            </div>
                          );
                        })()}
                        <div className="text-[10px] text-slate-600">
                          التتبع المباشر:{" "}
                          <span className="font-bold">
                            {selectedEmployee.isLiveTracking
                              ? "نشط تلقائياً أثناء الوردية"
                              : selectedEmployee.attendanceStatus === "left"
                              ? "متوقف (سجّل الانصراف)"
                              : "متوقف (لم يسجل دخول بعد)"}
                          </span>
                        </div>
                        {selectedEmployee.checkInTime && (
                          <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                            دخول: {selectedEmployee.checkInTime}
                            {selectedEmployee.checkOutTime
                              ? ` · خروج: ${selectedEmployee.checkOutTime}`
                              : ""}
                          </div>
                        )}
                        {selectedEmployee.lastUpdatedAt && (
                          <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                            آخر تحديث GPS:{" "}
                            {new Date(selectedEmployee.lastUpdatedAt).toLocaleTimeString(
                              "ar-SA",
                              { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                            )}
                          </div>
                        )}
                        {isManager && (
                          <button
                            type="button"
                            onClick={() => openMovementHistory(selectedEmployee)}
                            className="w-full mt-1.5 px-2.5 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-cyan-100" />
                            <span>عرض سجل الحركة ({selectedEmployee.trail.length})</span>
                          </button>
                        )}
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>

              {/* Floating Quick-Pin Bar on Satellite Map when relocating Facility */}
              {isPrimaryManager && placingMinistry && parsedDraftMinistryCoords && (
                <div className="absolute bottom-3 left-3 right-3 z-20 flex justify-center pointer-events-none">
                  <div className="pointer-events-auto bg-white/95 dark:bg-[#081d33]/95 backdrop-blur-xs border-2 border-[#0891b2] rounded-xl px-3 py-2 shadow-lg flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-black text-[#0a2540] dark:text-white">الموقع الجديد للمنشأة:</span>
                    <span className="font-mono text-[11px] bg-cyan-50 dark:bg-[#0b2540] text-[#0891b2] dark:text-cyan-300 px-2 py-0.5 rounded border border-cyan-200 dark:border-cyan-500/35" dir="ltr">
                      {parsedDraftMinistryCoords.lat.toFixed(6)}, {parsedDraftMinistryCoords.lng.toFixed(6)}
                    </span>
                    <button
                      type="button"
                      disabled={savingMinistry}
                      onClick={handleRequestSaveMinistryLocation}
                      className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-cyan-100" />
                      <span>{savingMinistry ? "جاري الاعتماد..." : "حفظ واعتماد الموقع"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingMinistry}
                      onClick={cancelMinistryPlacement}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}

              {/* Floating Quick-Add Bar on Satellite Map when picking a new site from map */}
              {isManager && addingNewPost && newPostMapCoords && !placingMinistry && (
                <div className="absolute bottom-3 left-3 right-3 z-20 flex justify-center pointer-events-none">
                  <form
                    onSubmit={(e) => handleCreateCustomPost(e, false)}
                    className="pointer-events-auto bg-white/95 dark:bg-[#081d33]/95 backdrop-blur-xs border-2 border-[#0891b2] rounded-xl px-3 py-2 shadow-lg flex flex-wrap items-center gap-2 text-xs"
                  >
                    <span className="font-black text-[#0a2540] dark:text-white">تثبيت موقع جديد من الخريطة:</span>
                    <span className="font-mono text-[11px] bg-cyan-50 dark:bg-[#0b2540] text-[#0891b2] dark:text-cyan-300 px-2 py-0.5 rounded border border-cyan-200 dark:border-cyan-500/35" dir="ltr">
                      {newPostMapCoords.lat.toFixed(5)}, {newPostMapCoords.lng.toFixed(5)}
                    </span>
                    <input
                      type="text"
                      required
                      value={newPostName}
                      onChange={(e) => setNewPostName(e.target.value)}
                      placeholder="اكتب اسم الموقع هنا..."
                      className="px-2.5 py-1 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs min-w-[170px] focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={creatingPost}
                      className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5 text-cyan-100" />
                      <span>{creatingPost ? "جاري الحفظ..." : "تثبيت وحفظ الموقع"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPostMapCoords(null);
                        setAddingNewPost(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Legend Strip below Map */}
          <div className="bg-[#06182c] text-slate-200 px-4 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 border-t border-[#163d61]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                <span>داخل نطاق {effectiveMapRadiusMeters}م (نشط)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                <span>خارج النطاق أثناء الدوام</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
                <span>منصرف (توقف التتبع)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22d3ee] inline-block" />
                <span>المواقع الأمنية ({securityPosts.length})</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-cyan-400 inline-block" />
                <span>مسار الحركة</span>
              </span>
            </div>
            <span className="font-mono tabular-nums text-cyan-300/80">
              {activeBranch.lat.toFixed(5)}, {activeBranch.lng.toFixed(5)}
            </span>
          </div>
        </div>

        {/* Side Panel: 5 Core Security Posts + Supervisor-Added Custom Posts */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-r border-[#cadce9] dark:border-[#163d61] bg-white dark:bg-[#081d33] flex flex-col max-h-[615px] transition-colors">
          <div className="p-3.5 border-b border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                <span>المواقع الأمنية ({configuredPostsCount}/{securityPosts.length})</span>
              </h3>
              {isManager && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setPlacingMinistry(false);
                      setPlacingPostId(null);
                      setEditingGeofenceRadius(false);
                      setDeletingPostMode(false);
                      setConfirmClearBranchPosts(false);
                      setAddingNewPost((prev) => {
                        const next = !prev;
                        if (!next) setNewPostMapCoords(null);
                        return next;
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      addingNewPost
                        ? "bg-slate-200 dark:bg-[#123960] text-slate-800 dark:text-slate-100"
                        : "bg-[#0891b2] hover:bg-[#0284c7] text-white"
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-100" />
                    <span>{addingNewPost ? "إغلاق" : "إضافة موقع من الخريطة"}</span>
                  </button>

                  {securityPosts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingNewPost(false);
                        setNewPostMapCoords(null);
                        setConfirmClearBranchPosts(false);
                        setDeletingPostMode((prev) => {
                          const next = !prev;
                          if (next) {
                            setSelectedDeletePostId((curr) =>
                              securityPosts.some((p) => p.id === curr)
                                ? curr
                                : securityPosts[0]?.id || ""
                            );
                          }
                          return next;
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        deletingPostMode
                          ? "bg-slate-200 dark:bg-[#123960] text-slate-800 dark:text-slate-100"
                          : "bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30"
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deletingPostMode ? "إغلاق" : "حذف موقع أمني"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {isManager
                ? "يمكنك إضافة أي موقع مباشرة بالنقر على خريطة الأقمار الصناعية، أو حذف أي من المواقع المسجلة للمنشأة وتحديد مواقعك بنفسك."
                : "المواقع الأمنية المعتمدة للفرع"}
            </p>

            {/* Inline Delete Security Post Box */}
            {isManager && deletingPostMode && securityPosts.length > 0 && (
              <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 space-y-2.5 text-[11px]">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const targetId = selectedDeletePostId || securityPosts[0]?.id;
                    if (targetId) handleDeleteCustomPost(targetId);
                  }}
                  className="space-y-2"
                >
                  <div className="font-black text-rose-900 dark:text-rose-200">حذف موقع مسجل للمنشأة</div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      اختر الموقع المراد حذفه
                    </label>
                    <select
                      value={selectedDeletePostId || securityPosts[0]?.id || ""}
                      onChange={(e) => setSelectedDeletePostId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#06182c] text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-rose-400"
                    >
                      {securityPosts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.slotNumber}. {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="submit"
                      disabled={Boolean(deletingPostId) || clearingBranchPosts}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{deletingPostId ? "جاري الحذف..." : "تأكيد حذف الموقع"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeletingPostMode(false);
                        setConfirmClearBranchPosts(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-slate-300 dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </form>

                {/* Clear ALL registered posts for active facility ONLY */}
                <div className="pt-2 border-t border-rose-200/80 dark:border-rose-500/25 space-y-1.5">
                  {!confirmClearBranchPosts ? (
                    <button
                      type="button"
                      disabled={clearingBranchPosts || Boolean(deletingPostId)}
                      onClick={() => setConfirmClearBranchPosts(true)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06182c] hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-300 dark:border-rose-500/35 text-rose-800 dark:text-rose-300 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف جميع المواقع المسجلة للمنشأة ({securityPosts.length})</span>
                    </button>
                  ) : (
                    <div className="p-2 rounded-lg bg-rose-100/80 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 space-y-1.5">
                      <div className="font-black text-rose-900 dark:text-rose-200 text-[10px]">
                        تأكيد حذف جميع المواقع المسجلة لهذه المنشأة فقط ({activeBranch.name})؟ لن يتأثر موقع المنشأة أو أي بيانات أخرى.
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={clearingBranchPosts}
                          onClick={handleClearBranchPosts}
                          className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          {clearingBranchPosts ? "جاري الحذف..." : "نعم، حذف كل المواقع المسجلة"}
                        </button>
                        <button
                          type="button"
                          disabled={clearingBranchPosts}
                          onClick={() => setConfirmClearBranchPosts(false)}
                          className="px-2.5 py-1 rounded bg-white dark:bg-[#06182c] border border-slate-300 dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        >
                          تراجع
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Inline Add New Security Post Form (Direct Map-Pick + Form) */}
            {isManager && addingNewPost && (
              <form
                onSubmit={(e) => handleCreateCustomPost(e, true)}
                className="p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-cyan-300 dark:border-cyan-500/35 space-y-2 text-[11px]"
              >
                <div className="font-black text-[#0891b2] dark:text-cyan-300">إضافة موقع جديد عن طريق الخريطة</div>
                <div
                  className={`p-2 rounded-lg border text-[10px] font-bold ${
                    newPostMapCoords
                      ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200"
                      : "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-500/30 text-cyan-900 dark:text-cyan-200"
                  }`}
                >
                  {newPostMapCoords ? (
                    <span dir="ltr" className="font-mono">
                      تم تحديد الإحداثيات من الخريطة: {newPostMapCoords.lat.toFixed(5)},{" "}
                      {newPostMapCoords.lng.toFixed(5)}
                    </span>
                  ) : (
                    <span>
                      انقر مباشرة على خريطة الأقمار الصناعية لتحديد مكان الموقع، أو اكتب الاسم الآن.
                    </span>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                    اسم الموقع الجديد
                  </label>
                  <input
                    type="text"
                    required
                    value={newPostName}
                    onChange={(e) => setNewPostName(e.target.value)}
                    placeholder="مثال: البوابة الشرقية أو مواقف الموظفين"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      الوصف (اختياري)
                    </label>
                    <input
                      type="text"
                      value={newPostDesc}
                      onChange={(e) => setNewPostDesc(e.target.value)}
                      placeholder="تفاصيل نقطة الحراسة"
                      className="w-full px-2 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                      النطاق (م)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={newPostRadius}
                      onChange={(e) => setNewPostRadius(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="submit"
                    disabled={creatingPost}
                    className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3 h-3 text-cyan-100" />
                    <span>
                      {creatingPost
                        ? "جاري الحفظ..."
                        : newPostMapCoords
                        ? "تثبيت وحفظ الموقع"
                        : "حفظ وتحديد على الخريطة"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingNewPost(false);
                      setNewPostMapCoords(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#163d61] p-2 space-y-1.5">
            {securityPosts.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-dashed border-[#cadce9] dark:border-[#184468] space-y-1.5">
                <div className="font-bold text-slate-700 dark:text-slate-200">
                  لا توجد مواقع مسجلة لهذه المنشأة حالياً.
                </div>
                {isManager && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    اضغط «إضافة موقع من الخريطة» ثم انقر على خريطة الأقمار الصناعية لإضافة المواقع التي تحددها بنفسك.
                  </p>
                )}
              </div>
            )}
            {securityPosts.map((post) => {
              const isPlacing = placingPostId === post.id;
              const isEditing = editingPostId === post.id;
              const isSaving = savingPostId === post.id;
              const isSelected = selectedPostId === post.id;
              const isCustomPost = Boolean(post.isCustom || post.slotNumber > 5);
              const isConfirmingDelete = confirmDeletePostId === post.id;

              return (
                <div
                  key={post.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    isPlacing
                      ? "bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-amber-500/40"
                      : isSelected
                      ? "bg-cyan-50/70 dark:bg-cyan-500/15 border-cyan-400 dark:border-cyan-400/50"
                      : "bg-white dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-500/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                          post.isConfigured
                            ? "bg-[#0a2540] dark:bg-[#06182c] text-cyan-300 border border-cyan-400/35"
                            : "bg-slate-200 dark:bg-[#123960] text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {post.slotNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{post.name}</span>
                          {isCustomPost && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-100 dark:bg-cyan-500/20 text-[#0891b2] dark:text-cyan-300 shrink-0">
                              مضاف
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {post.description || "نقطة أمنية قابلة للتحديد على الخريطة"}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                        post.isConfigured
                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                          : "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300"
                      }`}
                    >
                      {post.isConfigured ? "محفوظ" : "غير محدد"}
                    </span>
                  </div>

                  {/* Coordinates + Assigned Employee */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-600 dark:text-slate-400">
                    <span className="font-mono tabular-nums" dir="ltr">
                      {post.isConfigured && post.lat !== null && post.lng !== null
                        ? `${post.lat.toFixed(5)}, ${post.lng.toFixed(5)}`
                        : "لم تُحدد الإحداثيات بعد"}
                    </span>
                    {post.assignedEmployeeName && (
                      <span className="text-[#0891b2] dark:text-cyan-300 font-bold flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        <span>{post.assignedEmployeeName}</span>
                      </span>
                    )}
                  </div>

                  {/* Actions Row */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {post.isConfigured && post.lat !== null && post.lng !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEmployeeId(null);
                          setSelectedPostId(post.id);
                          setViewportTarget({
                            lat: post.lat!,
                            lng: post.lng!,
                            zoom: 19,
                            nonce: Date.now(),
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 text-[10px] font-bold cursor-pointer"
                      >
                        عرض بالخريطة
                      </button>
                    )}

                    {isManager && (
                      <>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => {
                            setPlacingMinistry(false);
                            setPlacingPostId(isPlacing ? null : post.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                            isPlacing
                              ? "bg-amber-600 text-white"
                              : "bg-[#0891b2] hover:bg-[#0284c7] text-white"
                          }`}
                        >
                          <MapPin className="w-3 h-3" />
                          <span>
                            {isPlacing
                              ? "انقر على الخريطة الآن..."
                              : post.isConfigured
                              ? "تحريك الموقع"
                              : "تحديد على الخريطة"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingPostId(null) : openEditPost(post)
                          }
                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>تعديل</span>
                        </button>

                        {post.isConfigured && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleResetPost(post.id)}
                            className="p-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 cursor-pointer"
                            title="مسح الإحداثيات"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}

                        {!isConfirmingDelete && (
                          <button
                            type="button"
                            disabled={deletingPostId === post.id}
                            onClick={() => setConfirmDeletePostId(post.id)}
                            className="p-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 cursor-pointer"
                            title="حذف الموقع المسجل"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Inline Delete Confirmation for Any Registered Security Post */}
                  {isManager && isConfirmingDelete && (
                    <div className="mt-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-rose-900 dark:text-rose-200">
                        تأكيد حذف «{post.name}»؟
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingPostId === post.id}
                          onClick={() => handleDeleteCustomPost(post.id)}
                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                        >
                          {deletingPostId === post.id ? "جاري الحذف..." : "تأكيد"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePostId(null)}
                          className="px-2 py-1 rounded bg-white dark:bg-[#06182c] border border-slate-300 dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Metadata Editor for Supervisor */}
                  {isManager && isEditing && (
                    <form
                      onSubmit={(e) => handleSavePostMetadata(e, post.id)}
                      className="mt-3 pt-2.5 border-t border-[#cadce9] dark:border-[#163d61] space-y-2 text-[11px]"
                    >
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                          اسم الموقع الأمني
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          required
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                          الوصف / الملاحظات
                        </label>
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                            نطاق النقطة (م)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={500}
                            value={editRadius}
                            onChange={(e) => setEditRadius(Number(e.target.value))}
                            className="w-full px-2 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-0.5">
                            الموظف المكلّف
                          </label>
                          <select
                            value={editEmployeeId}
                            onChange={(e) => setEditEmployeeId(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                          >
                            <option value="">غير مخصص</option>
                            {employees.map((emp) => (
                              <option key={emp.userId} value={emp.userId}>
                                {emp.userName}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={isSaving}
                          className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Save className="w-3 h-3" />
                          <span>{isSaving ? "جاري الحفظ..." : "حفظ البيانات"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPostId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Employee GPS Roster across All Shifts with Shift & Location Filters */}
      <div className="border-t border-[#cadce9] dark:border-[#163d61] p-4 bg-white dark:bg-[#081d33] space-y-3 transition-colors">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              المتحضرون والمراقبون على الخريطة ({filteredEmployees.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            {/* Status buttons */}
            {[
              { id: "all", label: `الكل (${employees.length})` },
              { id: "live", label: `متحضرون نشطون (${liveEmployeesCount})` },
              { id: "inside", label: `داخل النطاق (${insideEmployeesCount})` },
              { id: "outside", label: `خارج النطاق (${outsideEmployeesCount})` },
              { id: "left", label: `منصرفون (${leftEmployeesCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEmployeeFilter(f.id as any)}
                className={`px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                  employeeFilter === f.id
                    ? "bg-[#0891b2] text-white border-[#0891b2]"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61] hover:bg-cyan-50/40 dark:hover:bg-[#123960]"
                }`}
              >
                {f.label}
              </button>
            ))}

            {/* Shift filter */}
            <select
              value={selectedShiftFilter}
              onChange={(e) => setSelectedShiftFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 cursor-pointer"
              title="تصفية حسب الوردية"
            >
              <option value="all">جميع الورديات</option>
              {availableShifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name} ({sh.activeCheckedInCount} نشط)
                </option>
              ))}
            </select>

            {/* Location / Security Post filter */}
            <select
              value={selectedLocationFilter}
              onChange={(e) => setSelectedLocationFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 cursor-pointer"
              title="تصفية حسب الموقع الأمني أو النطاق"
            >
              <option value="all">جميع المواقع</option>
              <option value="inside_branch">داخل نطاق الفرع ({activeBranch.radiusMeters}م)</option>
              <option value="outside_branch">خارج نطاق الفرع</option>
              {configuredPosts.map((p) => (
                <option key={p.id} value={p.id}>
                  أقرب إلى: {p.slotNumber}. {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEmployees.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-600 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-1">
            <div className="font-bold text-[#0891b2] dark:text-cyan-300">
              {employees.length === 0
                ? "بانتظار تسجيل الموظفين"
                : "لا يوجد موظفون مطابقون للتصفية المختارة حالياً."}
            </div>
            {employees.length === 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                لا توجد بيانات حضور أو مواقع GPS مسجلة حالياً. يظهر الموظفون تلقائياً بعد إضافتهم وتسجيل حضورهم.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredEmployees.map((emp) => {
              const nearest = getNearestPostLabel(emp);
              const isSelected = selectedEmployeeId === emp.userId;
              return (
                <div
                  key={emp.userId}
                  onClick={() => {
                    setSelectedPostId(null);
                    setSelectedEmployeeId(emp.userId);
                    if (emp.coords) {
                      setViewportTarget({
                        lat: emp.coords.lat,
                        lng: emp.coords.lng,
                        zoom: 19,
                        nonce: Date.now(),
                      });
                    }
                  }}
                  className={`text-right p-3 rounded-xl border transition-all space-y-2 text-xs cursor-pointer ${
                    isSelected
                      ? "border-[#0891b2] dark:border-cyan-400 bg-cyan-50/70 dark:bg-cyan-500/15 ring-1 ring-[#0891b2] dark:ring-cyan-400"
                      : "border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:border-[#0891b2] dark:hover:border-cyan-500/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-black text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        {emp.isLiveTracking && (
                          <span
                            className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${
                              emp.isWithinRadar ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                        )}
                        <span>{emp.userName}</span>
                      </div>
                      <div className="text-[10px] font-bold text-[#0891b2] dark:text-cyan-300 truncate">
                        {emp.shiftName}
                        {emp.shiftTimeRange ? ` · ${emp.shiftTimeRange}` : ""}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {emp.employeeId}
                        {emp.checkInTime ? ` · دخول ${emp.checkInTime}` : " · لم يسجل دخول"}
                        {emp.checkOutTime ? ` · خروج ${emp.checkOutTime}` : ""}
                      </div>
                      {nearest && emp.coords && (
                        <div className="text-[10px] text-slate-700 dark:text-slate-300 font-semibold truncate">
                          أقرب موقع: {nearest.postName} ({nearest.distance}م)
                        </div>
                      )}
                    </div>

                    <span
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 tabular-nums ${
                        !emp.coords
                          ? "bg-slate-200 dark:bg-[#123960] text-slate-600 dark:text-slate-300"
                          : emp.attendanceStatus === "left"
                          ? "bg-slate-200 dark:bg-[#123960] text-slate-700 dark:text-slate-300"
                          : emp.isWithinRadar
                          ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                          : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300"
                      }`}
                    >
                      {!emp.coords
                        ? "بدون GPS"
                        : emp.attendanceStatus === "left"
                        ? "منصرف"
                        : emp.isWithinRadar
                        ? `داخل (${emp.distanceMeters ?? 0}م)`
                        : `خارج (${emp.distanceMeters ?? "--"}م)`}
                    </span>
                  </div>

                  {isManager && (
                    <div className="pt-1.5 border-t border-[#cadce9]/80 dark:border-[#163d61] flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        {emp.isLiveTracking
                          ? "تتبع مباشر نشط"
                          : emp.attendanceStatus === "left"
                          ? "توقف التتبع بالانصراف"
                          : "بانتظار تسجيل الحضور"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openMovementHistory(emp);
                        }}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] dark:hover:border-cyan-400 text-[#0891b2] dark:text-cyan-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        <span>سجل الحركة</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Retained Movement History Modal (RBAC Protected & Retention Policy) */}
      {isManager && historyModalEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/30 shadow-2xl max-w-2xl w-full overflow-hidden text-slate-900 dark:text-slate-100 flex flex-col max-h-[85vh]"
            dir="rtl"
          >
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-4 flex items-center justify-between border-b-2 border-cyan-400/50">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-cyan-300" />
                <div>
                  <h3 className="text-sm font-black">
                    سجل حركة الموظف — {historyModalEmp.userName} ({historyModalEmp.employeeId})
                  </h3>
                  <p className="text-[11px] text-cyan-200/90">
                    {historyModalEmp.shiftName} · سياسة الاحتفاظ بالبيانات: {retentionDays} يوماً (حسب صلاحيات المشرف)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalEmp(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700 dark:text-slate-300">تاريخ السجل:</label>
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    openMovementHistory(historyModalEmp, nextDate);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 font-mono text-xs focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
              <span className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
                عدد نقاط الرصد المحفوظة: {historyBreadcrumbs.length} نقطة
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {historyLoading ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0891b2] dark:text-cyan-400" />
                  <span>جاري تحميل سجل الحركة...</span>
                </div>
              ) : historyBreadcrumbs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  لا توجد نقاط حركة مسجلة لهذا الموظف في التاريخ المحدد.
                </div>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white font-bold">
                    <tr>
                      <th className="py-2 px-3">الوقت</th>
                      <th className="py-2 px-3">الحدث / المصدر</th>
                      <th className="py-2 px-3">الوردية</th>
                      <th className="py-2 px-3">المسافة عن الفرع</th>
                      <th className="py-2 px-3">النطاق ({activeBranch.radiusMeters}م)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                    {historyBreadcrumbs.map((pt) => (
                      <tr key={pt.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]">
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {new Date(pt.timestamp).toLocaleTimeString("ar-SA", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-700 dark:text-slate-300">
                          {pt.source === "checkin"
                            ? "تسجيل حضور (بدء التتبع)"
                            : pt.source === "checkout"
                            ? "تسجيل انصراف (إيقاف التتبع)"
                            : pt.source === "background_batch"
                            ? "تحديث خلفية"
                            : "رصد حركة مباشر"}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                          {pt.shiftName || historyModalEmp.shiftName}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {pt.distanceMeters}م
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              pt.isWithinRadar
                                ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                                : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300"
                            }`}
                          >
                            {pt.isWithinRadar ? "داخل النطاق" : "خارج النطاق"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal Before Saving Official Pinned Location (Primary Manager Only) */}
      {isPrimaryManager && confirmLocationSaveOpen && parsedDraftMinistryCoords && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/35 shadow-2xl max-w-md w-full overflow-hidden text-slate-900 dark:text-slate-100"
            dir="rtl"
          >
            <div className="brand-header-bg text-white px-5 py-4 flex items-center justify-between border-b-2 border-cyan-400/50">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black">تأكيد حفظ واعتماد الموقع الرسمي للمنشأة</h3>
              </div>
              <button
                type="button"
                disabled={savingMinistry}
                onClick={() => setConfirmLocationSaveOpen(false)}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">
                هل أنت متأكد من حفظ واعتماد الإحداثيات الجديدة كموقع رسمي وحيد للمنظومة؟ سيتم تطبيق هذا الموقع فوراً على كافة أجهزة الموظفين للتحقق من الحضور والانصراف والرادار وتوثيق العملية في سجل العمليات.
              </p>

              <div className="grid grid-cols-1 gap-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-500 dark:text-slate-400">الموقع السابق:</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300" dir="ltr">
                    {activeBranch.lat.toFixed(6)}, {activeBranch.lng.toFixed(6)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-[#163d61]">
                  <span className="font-bold text-[#0891b2] dark:text-cyan-300">الموقع الجديد المعتمد:</span>
                  <span className="font-mono font-black text-[#0891b2] dark:text-cyan-300" dir="ltr">
                    {parsedDraftMinistryCoords.lat.toFixed(6)}, {parsedDraftMinistryCoords.lng.toFixed(6)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-[#163d61]">
                  <span className="font-bold text-slate-500 dark:text-slate-400">النطاق الجغرافي المعتمد:</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white">
                    {activeBranch.radiusMeters} متر
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingMinistry}
                  onClick={() => setConfirmLocationSaveOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={savingMinistry}
                  onClick={handleConfirmSaveMinistryLocation}
                  className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingMinistry ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{savingMinistry ? "جاري الاعتماد..." : "تأكيد الحفظ والاعتماد"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal Before Saving Geofence Radius (Primary Manager Only) */}
      {isPrimaryManager && confirmRadiusSaveOpen && parsedDraftRadius !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/35 shadow-2xl max-w-md w-full overflow-hidden text-slate-900 dark:text-slate-100"
            dir="rtl"
          >
            <div className="brand-header-bg text-white px-5 py-4 flex items-center justify-between border-b-2 border-cyan-400/50">
              <div className="flex items-center gap-2.5">
                <Radar className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black">تأكيد تعديل النطاق الجغرافي المعتمد</h3>
              </div>
              <button
                type="button"
                disabled={savingRadius}
                onClick={() => setConfirmRadiusSaveOpen(false)}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">
                هل تؤكد تعديل نصف قطر النطاق الجغرافي حول الموقع الرسمي؟ سيُمنع تسجيل الحضور لأي موظف خارج هذا النطاق وسيُحفظ التعديل في سجل العمليات.
              </p>

              <div className="grid grid-cols-1 gap-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500 dark:text-slate-400">النطاق السابق:</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {activeBranch.radiusMeters} متر
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-[#163d61]">
                  <span className="font-bold text-[#0891b2] dark:text-cyan-300">النطاق الجديد المعتمد:</span>
                  <span className="font-mono font-black text-[#0891b2] dark:text-cyan-300">
                    {parsedDraftRadius} متر
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingRadius}
                  onClick={() => setConfirmRadiusSaveOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={savingRadius}
                  onClick={handleConfirmApproveRadius}
                  className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingRadius ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{savingRadius ? "جاري الاعتماد..." : "تأكيد الحفظ والاعتماد"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Location Change Audit Logs Modal */}
      {isManager && locationAuditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/35 shadow-2xl max-w-3xl w-full overflow-hidden text-slate-900 dark:text-slate-100 flex flex-col max-h-[85vh]"
            dir="rtl"
          >
            <div className="brand-header-bg text-white px-5 py-4 flex items-center justify-between border-b-2 border-cyan-400/50">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-cyan-300" />
                <div>
                  <h3 className="text-sm font-black">سجل تغييرات الموقع الرسمي ونطاق الرادار</h3>
                  <p className="text-[11px] text-cyan-200/90">
                    توثيق كامل للموقع السابق والجديد والتاريخ والوقت واسم المدير
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLocationAuditModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {locationAuditLoading ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0891b2]" />
                  <span>جاري تحميل سجل تغييرات الموقع...</span>
                </div>
              ) : locationAuditLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  لا توجد تغييرات مسجلة على الموقع الرسمي المعتمد حتى الآن.
                </div>
              ) : (
                locationAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                      log.actionType === "unauthorized_location_attempt"
                        ? "bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/35"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-[#0a2540] dark:text-white">
                        {log.actorName}{" "}
                        <span className="text-[10px] font-semibold text-[#0891b2] dark:text-cyan-300">
                          ({log.actorRole})
                        </span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {log.date} · {log.time}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                      {log.details}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums pt-1 text-slate-600 dark:text-slate-400">
                      {log.previousLat !== null && log.previousLng !== null && (
                        <span>
                          السابق: {log.previousLat.toFixed(6)}, {log.previousLng.toFixed(6)} (
                          {log.previousRadiusMeters ?? "--"}م)
                        </span>
                      )}
                      {log.newLat !== null && log.newLng !== null && (
                        <span className="text-[#0891b2] dark:text-cyan-300 font-bold">
                          الجديد: {log.newLat.toFixed(6)}, {log.newLng.toFixed(6)} (
                          {log.newRadiusMeters ?? "--"}م)
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
