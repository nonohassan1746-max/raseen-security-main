import React, { useState, useEffect, useRef } from "react";
import {
  MapPin,
  Radar,
  CheckCircle2,
  XCircle,
  Navigation,
  Clock,
  Calendar,
  UserCheck,
  ShieldCheck,
  Sliders,
  RefreshCw,
  ArrowRightLeft,
  ChevronLeft,
  Search,
  Check,
  AlertTriangle,
  Crosshair,
  BellRing,
  Building2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BranchLocation, SiteHandoverRecord } from "../types";
import { isPrimaryManagerUser } from "../utils/permissions";

interface SiteHandoverViewProps {
  onBack?: () => void;
}

export const SiteHandoverView: React.FC<SiteHandoverViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isPrimaryManager = isPrimaryManagerUser(user);

  const [branches, setBranches] = useState<BranchLocation[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [handovers, setHandovers] = useState<SiteHandoverRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<"takeover" | "handover" | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Live GPS state
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"detecting" | "ready" | "error">("detecting");
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Notes & quick safety checklist
  const [notes, setNotes] = useState("");
  const [checklist, setChecklist] = useState({
    perimeterSecured: true,
    keysHandedOver: true,
    walkieTalkiesCharged: true,
    emergencyExitsClear: true,
    camerasFunctional: true,
  });

  // Primary Manager geofence config panel
  const [showManagerConfig, setShowManagerConfig] = useState(false);
  const [editLat, setEditLat] = useState<string>("");
  const [editLng, setEditLng] = useState<string>("");
  const [editRadius, setEditRadius] = useState<string>("50");
  const [savingConfig, setSavingConfig] = useState(false);
  const [confirmSaveModalOpen, setConfirmSaveModalOpen] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const calculateHaversineMeters = (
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

  const fetchData = async () => {
    try {
      setLoading(true);
      const [branchesRes, handoversRes] = await Promise.all([
        fetch("/api/radar/branches"),
        fetch(`/api/site-handovers?role=${user?.role || ""}&userId=${user?.id || ""}`),
      ]);

      const branchesData = branchesRes.ok ? await branchesRes.json() : {};
      const handoversData = handoversRes.ok ? await handoversRes.json() : {};

      const branchList: BranchLocation[] = branchesData.branches || handoversData.branches || [];
      setBranches(branchList);

      if (branchList.length > 0 && !selectedBranchId) {
        const defaultId = branchesData.defaultBranchId || branchList[0].id;
        setSelectedBranchId(defaultId);
      }

      if (Array.isArray(handoversData.handovers)) {
        setHandovers(handoversData.handovers);
      }
    } catch {
      showToast("error", "تعذر تحميل بيانات استلام وتسليم الموقع.");
    } finally {
      setLoading(false);
    }
  };

  const watchIdRef = useRef<number | null>(null);

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const detectLiveGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus("error");
      setGpsError("المتصفح الحالي لا يدعم خدمة تحديد الموقع GPS.");
      return;
    }

    stopGpsWatch();
    setGpsStatus("detecting");
    setGpsError(null);

    const onSuccess = (pos: GeolocationPosition) => {
      setUserCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      });
      setGpsStatus("ready");
      setGpsError(null);
    };

    const onError = (err: GeolocationPositionError) => {
      setGpsStatus("error");
      if (err.code === 1) {
        setGpsError("تم رفض صلاحية الموقع الجغرافي. يرجى تفعيل GPS للمتصفح للسماح بالاستلام والتسليم.");
      } else {
        setGpsError("تعذر التقاط إشارة GPS الدقيقة حالياً. يرجى المحاولة مرة أخرى.");
      }
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });

    watchIdRef.current = navigator.geolocation.watchPosition(
      onSuccess,
      (err) => {
        if (!userCoords) onError(err);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  useEffect(() => {
    fetchData();
    detectLiveGPS();

    const branchSync = setInterval(() => {
      fetch("/api/radar/branches")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.branches)) setBranches(d.branches);
        })
        .catch(() => {});
    }, 15000);

    return () => {
      clearInterval(branchSync);
      stopGpsWatch();
    };
  }, []);

  const currentBranch =
    branches.find((b) => b.id === selectedBranchId) ||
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

  useEffect(() => {
    if (currentBranch) {
      setEditLat(String(currentBranch.lat));
      setEditLng(String(currentBranch.lng));
      setEditRadius(String(currentBranch.radiusMeters));
    }
  }, [currentBranch.id, currentBranch.lat, currentBranch.lng, currentBranch.radiusMeters]);

  const distanceMeters =
    userCoords && currentBranch
      ? calculateHaversineMeters(userCoords, { lat: currentBranch.lat, lng: currentBranch.lng })
      : null;

  const isWithinRadar =
    distanceMeters !== null && distanceMeters <= (currentBranch?.radiusMeters || 50);

  const handleSiteAction = async (actionType: "takeover" | "handover") => {
    if (!user) return;
    if (!userCoords) {
      showToast("error", "يرجى تحديث الموقع الجغرافي (GPS) أولاً للتحقق من وجودك داخل النطاق.");
      detectLiveGPS();
      return;
    }

    if (!isWithinRadar) {
      showToast(
        "error",
        `غير مسموح بـ${actionType === "takeover" ? "استلام" : "تسليم"} الموقع خارج نطاق الرادار (${currentBranch.radiusMeters}م). بعدك الحالي ${distanceMeters}م.`
      );
      return;
    }

    try {
      setSubmitting(actionType);
      const res = await fetch("/api/site-handovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          branchId: currentBranch.id,
          actionType,
          coords: userCoords,
          notes,
          checklist,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "تعذر توثيق العملية.");
      }

      setNotes("");
      showToast("success", data.message);
      fetchData();
    } catch (err: any) {
      showToast("error", err?.message || "حدث خطأ أثناء توثيق استلام أو تسليم الموقع.");
    } finally {
      setSubmitting(null);
    }
  };

  const handleRequestSaveManagerRadar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryManager) {
      showToast("error", "صلاحية تعديل الموقع الرسمي مخصصة للمدير الأساسي فقط.");
      return;
    }

    const latNum = Number(editLat);
    const lngNum = Number(editLng);
    const radiusNum = Number(editRadius);

    if (isNaN(latNum) || isNaN(lngNum)) {
      showToast("error", "يرجى إدخال إحداثيات خط عرض وخط طول صالحة.");
      return;
    }
    if (isNaN(radiusNum) || radiusNum < 20 || radiusNum > 5000) {
      showToast("error", "نطاق الرادار يجب أن يكون بين 20 و 5000 متر.");
      return;
    }

    setConfirmSaveModalOpen(true);
  };

  const handleConfirmSaveManagerRadar = async () => {
    if (!isPrimaryManager) return;

    const latNum = Number(editLat);
    const lngNum = Number(editLng);
    const radiusNum = Number(editRadius);

    try {
      setSavingConfig(true);
      const res = await fetch("/api/radar/official-location", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          lat: latNum,
          lng: lngNum,
          radiusMeters: radiusNum,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message || "تم اعتماد وحفظ الموقع الرسمي ونطاق الرادار بنجاح.");
      setConfirmSaveModalOpen(false);
      setShowManagerConfig(false);
      fetchData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ إعدادات الموقع والرادار.");
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredHandovers = handovers.filter((h) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      h.employeeName.toLowerCase().includes(q) ||
      h.employeeId.toLowerCase().includes(q) ||
      h.branchName.toLowerCase().includes(q) ||
      h.code.toLowerCase().includes(q) ||
      h.date.includes(q)
    );
  });

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-800 dark:text-slate-100 font-sans overflow-y-auto pb-24 transition-colors" dir="rtl">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs sm:text-sm font-bold border max-w-md w-[92%] ${
            toast.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400"
              : "bg-red-700 text-white border-red-400"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <XCircle className="w-5 h-5 text-red-200 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Raseen Navy Header Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30 border-b-2 border-cyan-400/50">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-5 h-5 text-cyan-300" />
          <h1 className="text-sm sm:text-base font-black tracking-tight">استلام وتسليم الموقع</h1>
        </div>

        <button
          onClick={() => {
            fetchData();
            detectLiveGPS();
          }}
          className="p-1.5 rounded-lg text-cyan-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="تحديث موقع GPS"
        >
          <RefreshCw className={`w-5 h-5 ${gpsStatus === "detecting" ? "animate-spin text-cyan-300" : ""}`} />
        </button>
      </div>

      <div className="p-3.5 sm:p-6 max-w-5xl mx-auto space-y-4">
        {/* Branch & Live Geofence Radar Card */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs overflow-hidden">
          <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] px-4 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-400/30">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Radar className="w-6 h-6 text-cyan-300" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold">التحقق الجغرافي عبر رادار GPS</h2>
                <p className="text-[11px] text-cyan-200/90 mt-0.5">
                  لا يُسمح بتوثيق الاستلام أو التسليم إلا عند التواجد الفعلي داخل نطاق موقع العمل
                </p>
              </div>
            </div>

            {isPrimaryManager && (
              <button
                onClick={() => setShowManagerConfig(!showManagerConfig)}
                className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
              >
                <Sliders className="w-4 h-4" />
                <span>{showManagerConfig ? "إغلاق إعدادات الموقع" : "تعديل الموقع المعتمد"}</span>
              </button>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Pinned Official Location + Live Distance Indicator */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                  <span>الموقع الرسمي المثبّت للمنشأة:</span>
                </label>
                <div className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
                  <span>{currentBranch.name}</span>
                  <span className="text-[11px] font-mono text-[#0891b2] dark:text-cyan-300">
                    نطاق {currentBranch.radiusMeters}م
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                  Official Pinned GPS: {currentBranch.lat.toFixed(5)}, {currentBranch.lng.toFixed(5)}
                </p>
              </div>

              {/* Live Radar Status Box */}
              <div
                className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                  gpsStatus === "detecting"
                    ? "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200"
                    : isWithinRadar
                    ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-200"
                    : "bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-500/35 text-red-950 dark:text-red-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-black">
                    {gpsStatus === "detecting" ? (
                      <>
                        <Navigation className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                        <span>جارٍ قراءة إحداثيات GPS من جهازك...</span>
                      </>
                    ) : isWithinRadar ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>أنت داخل نطاق الموقع المسموح</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
                        <span>خارج نطاق موقع العمل (مقفل)</span>
                      </>
                    )}
                  </div>

                  <div className="text-[11px] font-medium">
                    {gpsError ? (
                      <span className="text-red-700 dark:text-red-300">{gpsError}</span>
                    ) : distanceMeters !== null ? (
                      <span className="tabular-nums">
                        المسافة الحالية: <strong className="font-mono">{distanceMeters} م</strong> • الحد المسموح:{" "}
                        <strong className="font-mono">{currentBranch.radiusMeters} م</strong>
                      </span>
                    ) : (
                      <span>في انتظار تثبيت الإحداثيات...</span>
                    )}
                  </div>
                </div>

                <button
                  onClick={detectLiveGPS}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 hover:bg-slate-50 dark:hover:bg-[#0b2540] text-xs font-bold text-[#0891b2] dark:text-cyan-300 shrink-0 cursor-pointer shadow-2xs"
                >
                  تحديث GPS
                </button>
              </div>
            </div>

            {/* Primary Manager Geofence Settings Panel */}
            {isPrimaryManager && showManagerConfig && (
              <form
                onSubmit={handleRequestSaveManagerRadar}
                className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-cyan-300/70 dark:border-cyan-500/35 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-[#163d61] pb-2.5">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white">
                      إعدادات الموقع الرسمي ونطاق الرادار (للمدير الأساسي فقط)
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      تعديل إحداثيات المنشأة الرسمية أو نصف قطر التحقق بالمتر ({currentBranch.name}) — يتطلب تأكيداً قبل الاعتماد
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">خط العرض (Latitude)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editLat}
                      onChange={(e) => setEditLat(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">خط الطول (Longitude)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editLng}
                      onChange={(e) => setEditLng(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">نطاق الرادار (بالمتر)</label>
                    <input
                      type="number"
                      min={20}
                      max={5000}
                      required
                      value={editRadius}
                      onChange={(e) => setEditRadius(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono font-bold text-[#0891b2] dark:text-cyan-300 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowManagerConfig(false)}
                    className="px-4 py-2 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#123960] cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4 text-white" />
                    <span>حفظ واعتماد الموقع</span>
                  </button>
                </div>
              </form>
            )}

            {/* Auto-captured employee/time preview */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl p-3 border border-[#cadce9] dark:border-[#163d61] grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">اسم الموظف المسجل</span>
                <strong className="text-[#0a2540] dark:text-white font-bold">{user?.name}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الرقم الوظيفي</span>
                <strong className="text-[#0891b2] dark:text-cyan-300 font-mono">{user?.employeeId}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">إحداثياتك الحالية</span>
                <strong className="text-slate-800 dark:text-slate-100 font-mono text-[11px]" dir="ltr">
                  {userCoords ? `${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)}` : "--"}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">توجيه الإشعار الفوري</span>
                <strong className="text-amber-700 dark:text-amber-300 flex items-center gap-1 text-[11px]">
                  <BellRing className="w-3.5 h-3.5 shrink-0" />
                  <span>للمدير فقط</span>
                </strong>
              </div>
            </div>

            {/* Safety Inspection Checklist */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                التحقق الميداني السريع عند الاستلام / التسليم:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {[
                  { key: "perimeterSecured", label: "محيط المبنى والبوابات مؤمنة" },
                  { key: "keysHandedOver", label: "المفاتيح والعهد مكتملة" },
                  { key: "walkieTalkiesCharged", label: "أجهزة الاتصال اللاسلكي تعمل" },
                  { key: "emergencyExitsClear", label: "مخارج الطوارئ سالكة" },
                  { key: "camerasFunctional", label: "أنظمة المراقبة والإنذار تعمل" },
                ].map((item) => {
                  const checked = checklist[item.key as keyof typeof checklist];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setChecklist((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key as keyof typeof checklist],
                        }))
                      }
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        checked
                          ? "bg-cyan-50 dark:bg-cyan-950/45 border-cyan-300 dark:border-cyan-500/40 text-[#0369a1] dark:text-cyan-200"
                          : "bg-[#f7fbfe] dark:bg-[#06182c] border-slate-200 dark:border-[#163d61] text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center ${
                          checked ? "bg-[#0891b2] text-white" : "bg-slate-200 dark:bg-[#123960] text-slate-400"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes input */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                ملاحظات الاستلام أو التسليم (اختياري):
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: الموقع سليم وتم استلام العهد والمفاتيح بالكامل..."
                className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              />
            </div>

            {/* Action Buttons: Takeover & Handover */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                onClick={() => handleSiteAction("takeover")}
                disabled={!isWithinRadar || submitting !== null}
                className={`h-12 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm ${
                  isWithinRadar
                    ? "bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white cursor-pointer active:scale-[0.99]"
                    : "bg-slate-200 dark:bg-[#0b2540] text-slate-500 dark:text-slate-500 cursor-not-allowed border border-slate-300 dark:border-[#163d61]"
                }`}
              >
                <ShieldCheck className="w-5 h-5 text-cyan-300 dark:text-white" />
                <span>{submitting === "takeover" ? "جارٍ توثيق الاستلام..." : "استلام الموقع"}</span>
              </button>

              <button
                onClick={() => handleSiteAction("handover")}
                disabled={!isWithinRadar || submitting !== null}
                className={`h-12 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm ${
                  isWithinRadar
                    ? "bg-[#0891b2] hover:bg-[#0284c7] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 cursor-pointer active:scale-[0.99]"
                    : "bg-slate-200 dark:bg-[#0b2540] text-slate-500 dark:text-slate-500 cursor-not-allowed border border-slate-300 dark:border-[#163d61]"
                }`}
              >
                <ArrowRightLeft className="w-5 h-5" />
                <span>{submitting === "handover" ? "جارٍ توثيق التسليم..." : "تسليم الموقع"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Permanent Handover History Log */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#163d61] pb-3">
            <div>
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>سجل عمليات استلام وتسليم الموقع ({handovers.length})</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                جميع السجلات محفوظة بشكل دائم مع الاسم والتاريخ والوقت والإحداثيات الجغرافية
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث باسم الموظف، الرقم، التاريخ..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">جارٍ تحميل السجلات...</div>
          ) : filteredHandovers.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#cadce9] dark:border-[#163d61] rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540]/60">
              <MapPin className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">لا توجد عمليات استلام أو تسليم مسجلة بعد</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سيظهر هنا سجل كل عملية استلام أو تسليم يتم توثيقها من داخل نطاق الرادار.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredHandovers.map((rec) => {
                const isTakeover = rec.actionType === "takeover";
                return (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50/40 dark:hover:bg-[#0f3154] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                            isTakeover
                              ? "bg-[#0a2540] dark:bg-cyan-500/20 text-white dark:text-cyan-200 border border-transparent dark:border-cyan-400/35"
                              : "bg-[#0891b2] text-white"
                          }`}
                        >
                          {isTakeover ? "استلام الموقع" : "تسليم الموقع"}
                        </span>
                        <span className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>{rec.employeeName}</span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">({rec.employeeId})</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>{rec.branchName}</span>
                        </span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{rec.date}</span>
                        </span>
                        <span className="flex items-center gap-1 font-mono tabular-nums" dir="ltr">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{rec.time}</span>
                        </span>
                      </div>

                      {rec.notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-[#06182c] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468]">
                          {rec.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-end justify-between gap-1 text-left shrink-0">
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 px-2 py-0.5 rounded-md tabular-nums">
                        داخل النطاق ({rec.distanceMeters}م / {rec.allowedRadius}م)
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                        {rec.coords.lat.toFixed(5)}, {rec.coords.lng.toFixed(5)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {/* Confirmation Modal for Official Location Update */}
      {confirmSaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/35 overflow-hidden">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-3.5 border-b-2 border-cyan-400/50 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-300" />
              <h3 className="text-sm font-black">تأكيد اعتماد الموقع الجغرافي الرسمي</h3>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-700 dark:text-slate-200 font-semibold leading-relaxed">
                هل أنت متأكد من اعتماد التغييرات التالية للموقع الرسمي للمنشأة وتعميمها على جميع أجهزة الموظفين؟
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
                    {Number(editLat).toFixed(5)}, {Number(editLng).toFixed(5)} ({Number(editRadius)}م)
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => setConfirmSaveModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={handleConfirmSaveManagerRadar}
                  className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingConfig ? "جارٍ الاعتماد..." : "تأكيد وحفظ واعتماد الموقع"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
