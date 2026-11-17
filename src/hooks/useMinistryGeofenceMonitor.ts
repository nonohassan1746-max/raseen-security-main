import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  MinistryGeofenceConfig,
  MinistryGeofenceEmployeeState,
  MinistryGeofenceStatus,
} from "../types";
import {
  acquireSingleGeofenceFix,
  detectDevicePlatform,
  isRunningStandalonePWA,
  mapGeolocationErrorToArabic,
  queryGeolocationPermissionState,
} from "../utils/geofencePlatformAudit";
import { useSyncRefresh } from "../utils/syncBus";

const CONSENT_STORAGE_KEY = "raseen_ministry_geofence_consent_v1";

export interface MinistryGeofenceMonitorSnapshot {
  config: MinistryGeofenceConfig | null;
  myState: MinistryGeofenceEmployeeState | null;
  withinShiftHours: boolean;
  shiftName: string;
  scheduledStart: string;
  scheduledEnd: string;
  monitoringActive: boolean;
  currentStatus: MinistryGeofenceStatus | "idle";
  consentGranted: boolean;
  permissionState: "granted" | "prompt" | "denied" | "unknown";
  lastHeartbeatAt: string | null;
  grantConsentAndVerifyNow: () => Promise<boolean>;
  sendImmediateVerificationPing: () => Promise<void>;
  refreshMonitorStatus: () => Promise<void>;
}

function getClientTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.toUpperCase() !== "UTC" ? tz : "Asia/Riyadh";
  } catch {
    return "Asia/Riyadh";
  }
}

export function useMinistryGeofenceMonitor(): MinistryGeofenceMonitorSnapshot {
  const { user } = useAuth();
  const [config, setConfig] = useState<MinistryGeofenceConfig | null>(null);
  const [myState, setMyState] = useState<MinistryGeofenceEmployeeState | null>(null);
  const [withinShiftHours, setWithinShiftHours] = useState(false);
  const [shiftName, setShiftName] = useState("بدون وردية محددة");
  const [scheduledStart, setScheduledStart] = useState("07:00");
  const [scheduledEnd, setScheduledEnd] = useState("15:00");
  const [permissionState, setPermissionState] = useState<
    "granted" | "prompt" | "denied" | "unknown"
  >("unknown");
  const [consentGranted, setConsentGranted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONSENT_STORAGE_KEY) === "accepted";
    } catch {
      return false;
    }
  });
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastPingSentMsRef = useRef<number>(0);

  const stopWatchers = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        navigator.geolocation.clearWatch(watchIdRef.current);
      } catch {
        // ignore clearWatch errors
      }
      watchIdRef.current = null;
    }
  }, []);

  const fetchMyMonitorStatus = useCallback(async () => {
    if (!user?.id || user.role === "owner" || user.status !== "active" || user.isArchived) {
      setConfig(null);
      setMyState(null);
      setWithinShiftHours(false);
      stopWatchers();
      return;
    }

    try {
      const tz = getClientTimeZone();
      const res = await fetch(
        `/api/ministry-geofence/dashboard?userId=${encodeURIComponent(user.id)}&role=${encodeURIComponent(user.role)}&timeZone=${encodeURIComponent(tz)}`,
        {
          cache: "no-store",
          headers: {
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
        }
      );
      if (!res.ok) return;
      const data = await res.json();
      setConfig(data.config || null);
      setMyState(data.myState || null);
      setWithinShiftHours(Boolean(data.myShiftWindow?.withinShiftHours));
      setShiftName(data.myShiftWindow?.shiftName || "بدون وردية محددة");
      setScheduledStart(data.myShiftWindow?.scheduledStart || "07:00");
      setScheduledEnd(data.myShiftWindow?.scheduledEnd || "15:00");

      if (!data.myState?.monitoringActive || !data.myShiftWindow?.withinShiftHours) {
        stopWatchers();
      }
    } catch {
      // silent background check
    }
  }, [user?.id, user?.role, stopWatchers]);

  const submitPingPayload = useCallback(
    async (payload: {
      locationAvailable: boolean;
      coords: { lat: number; lng: number } | null;
      accuracyMeters?: number | null;
      unavailableReason?: string | null;
    }) => {
      if (!user?.id || user.role === "owner" || user.status !== "active" || user.isArchived) return;
      try {
        const res = await fetch("/api/ministry-geofence/ping", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            userId: user.id,
            coords: payload.coords,
            accuracyMeters: payload.accuracyMeters ?? null,
            locationAvailable: payload.locationAvailable,
            unavailableReason: payload.unavailableReason ?? null,
            devicePlatform: detectDevicePlatform(),
            isStandalonePWA: isRunningStandalonePWA(),
            timeZone: getClientTimeZone(),
            timezoneOffsetMinutes: new Date().getTimezoneOffset(),
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        setLastHeartbeatAt(new Date().toISOString());
        if (data.state !== undefined) {
          setMyState(data.state);
        }
        if (data.monitoringActive === false) {
          stopWatchers();
        }
      } catch {
        // network unreachable - server staleness rule handles unavailable state safely
      }
    },
    [user?.id, user?.role, stopWatchers]
  );

  const sendImmediateVerificationPing = useCallback(async () => {
    if (!user?.id) return;
    const fix = await acquireSingleGeofenceFix(10000);
    const perm = await queryGeolocationPermissionState();
    setPermissionState(perm);
    if (fix.ok && fix.coords) {
      lastPingSentMsRef.current = Date.now();
      await submitPingPayload({
        locationAvailable: true,
        coords: fix.coords,
        accuracyMeters: fix.accuracyMeters,
      });
    } else {
      lastPingSentMsRef.current = Date.now();
      await submitPingPayload({
        locationAvailable: false,
        coords: null,
        unavailableReason: fix.unavailableReason || "الموقع غير متاح حالياً على الجهاز",
      });
    }
  }, [user?.id, submitPingPayload]);

  const grantConsentAndVerifyNow = useCallback(async (): Promise<boolean> => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, "accepted");
    } catch {
      // ignore storage failure
    }
    setConsentGranted(true);
    const fix = await acquireSingleGeofenceFix(12000);
    const perm = await queryGeolocationPermissionState();
    setPermissionState(perm);
    if (myState?.monitoringActive && withinShiftHours) {
      await submitPingPayload({
        locationAvailable: fix.ok,
        coords: fix.coords,
        accuracyMeters: fix.accuracyMeters,
        unavailableReason: fix.unavailableReason,
      });
    }
    return fix.ok;
  }, [myState?.monitoringActive, withinShiftHours, submitPingPayload]);

  // Initial fetch & permission state check
  useEffect(() => {
    void fetchMyMonitorStatus();
    void queryGeolocationPermissionState().then((perm) => {
      setPermissionState(perm);
      if (perm === "granted") setConsentGranted(true);
    });
  }, [fetchMyMonitorStatus]);

  useSyncRefresh(
    ["ministry_geofence", "attendance", "settings", "shifts", "schedules"],
    () => {
      void fetchMyMonitorStatus();
    },
    Boolean(user?.id && user.role !== "owner" && user.status === "active" && !user.isArchived)
  );

  // Shift-only active verification watcher (strictly stops when checked out, outside shift, or in employee view while trial-locked)
  const shouldRunMonitoring = Boolean(
    user?.id &&
      user.role !== "owner" &&
      user.status === "active" &&
      !user.isArchived &&
      config?.enabled &&
      (!config?.isTrialOnly || user.role === "manager") &&
      myState?.monitoringActive &&
      withinShiftHours &&
      !myState?.checkOutTime &&
      (consentGranted || permissionState === "granted")
  );

  useEffect(() => {
    if (!shouldRunMonitoring) {
      stopWatchers();
      return;
    }

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const nowMs = Date.now();
          if (nowMs - lastPingSentMsRef.current < 15000) return;
          lastPingSentMsRef.current = nowMs;
          void submitPingPayload({
            locationAvailable: true,
            coords: {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
            },
            accuracyMeters: Number.isFinite(pos.coords.accuracy)
              ? Math.round(pos.coords.accuracy)
              : null,
          });
        },
        (err) => {
          const nowMs = Date.now();
          if (nowMs - lastPingSentMsRef.current < 20000) return;
          lastPingSentMsRef.current = nowMs;
          const mapped = mapGeolocationErrorToArabic(err);
          void submitPingPayload({
            locationAvailable: false,
            coords: null,
            unavailableReason: mapped.reason,
          });
        },
        {
          enableHighAccuracy: true,
          maximumAge: 15000,
          timeout: 15000,
        }
      );
    } else {
      void submitPingPayload({
        locationAvailable: false,
        coords: null,
        unavailableReason: "المتصفح لا يدعم خدمة تحديد الموقع",
      });
    }

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void sendImmediateVerificationPing();
      }
    }, 30000);

    const handleWakeReverify = () => {
      if (document.visibilityState === "visible") {
        void fetchMyMonitorStatus();
        void sendImmediateVerificationPing();
      }
    };

    document.addEventListener("visibilitychange", handleWakeReverify);
    window.addEventListener("focus", handleWakeReverify);
    window.addEventListener("online", handleWakeReverify);

    return () => {
      stopWatchers();
      window.clearInterval(heartbeatTimer);
      document.removeEventListener("visibilitychange", handleWakeReverify);
      window.removeEventListener("focus", handleWakeReverify);
      window.removeEventListener("online", handleWakeReverify);
    };
  }, [
    shouldRunMonitoring,
    stopWatchers,
    submitPingPayload,
    sendImmediateVerificationPing,
    fetchMyMonitorStatus,
  ]);

  return {
    config,
    myState,
    withinShiftHours,
    shiftName,
    scheduledStart,
    scheduledEnd,
    monitoringActive: Boolean(myState?.monitoringActive && withinShiftHours && !myState?.checkOutTime),
    currentStatus: myState ? myState.status : "idle",
    consentGranted,
    permissionState,
    lastHeartbeatAt,
    grantConsentAndVerifyNow,
    sendImmediateVerificationPing,
    refreshMonitorStatus: fetchMyMonitorStatus,
  };
}
