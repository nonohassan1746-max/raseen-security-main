import { useCallback, useEffect, useRef, useState } from "react";
import { RadarExitAlert } from "../types";
import { useAuth } from "../context/AuthContext";

export interface RadarExitMonitorState {
  activeExitAlert: RadarExitAlert | null;
  pendingManagerCount: number;
  lastDistanceMeters: number | null;
  isOutsideWithoutCheckout: boolean;
  liveTrackingActive: boolean;
  refreshExitStatus: () => void;
}

/**
 * Monitors employee GPS position against the active branch geofence across all views.
 * - Live shift tracking (/api/radar/location-ping) runs ONLY after check-in and stops automatically after check-out.
 * - If employee checked out (checkOutTime exists), departure is compliant and NO alert is raised.
 * - Even if employee handed over their shift, lack of check-out punch triggers alerts upon exiting radar.
 * - For manager accounts, polls open unreviewed exit alerts count so header/radar badges stay live.
 */
export function useRadarExitMonitor(): RadarExitMonitorState {
  const { user } = useAuth();
  const [activeExitAlert, setActiveExitAlert] = useState<RadarExitAlert | null>(null);
  const [pendingManagerCount, setPendingManagerCount] = useState<number>(0);
  const [lastDistanceMeters, setLastDistanceMeters] = useState<number | null>(null);
  const [liveTrackingActive, setLiveTrackingActive] = useState<boolean>(false);
  const watchIdRef = useRef<number | null>(null);
  const lastPingAtRef = useRef<number>(0);

  const isManager = user?.role === "manager";
  const isEmployee = user?.role === "employee";

  const fetchAlertsStatus = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(
        `/api/radar/exit-alerts?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
        {
          headers: {
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
        }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (isManager) {
        setPendingManagerCount(Number(data.pendingCount || 0));
        setActiveExitAlert(null);
      } else {
        const openMine = (data.alerts || []).find(
          (a: RadarExitAlert) => a.status === "pending_review"
        );
        setActiveExitAlert(openMine || null);
      }
    } catch {
      // silent background check
    }
  }, [user?.id, user?.role, isManager]);

  const sendCoordinatesCheck = useCallback(
    async (lat: number, lng: number, force = false) => {
      if (!user?.id || !isEmployee) return;
      const now = Date.now();
      if (!force && now - lastPingAtRef.current < 8000) {
        return;
      }
      lastPingAtRef.current = now;

      try {
        const res = await fetch("/api/radar/check-exit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            userId: user.id,
            coords: { lat, lng },
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.distanceMeters === "number") {
          setLastDistanceMeters(data.distanceMeters);
        }
        if (typeof data.liveTrackingActive === "boolean") {
          setLiveTrackingActive(data.liveTrackingActive);
        } else if (
          data.status === "compliant_checkout" ||
          data.status === "not_on_shift"
        ) {
          setLiveTrackingActive(false);
        }
        if (data.status === "outside_without_checkout" && data.alert) {
          setActiveExitAlert(data.alert);
        } else if (data.status === "compliant_checkout") {
          setActiveExitAlert(null);
        }
      } catch {
        // ignore transient network errors
      }
    },
    [user?.id, user?.role, isEmployee]
  );

  useEffect(() => {
    if (!user?.id) {
      setActiveExitAlert(null);
      setPendingManagerCount(0);
      setLiveTrackingActive(false);
      return;
    }

    fetchAlertsStatus();
    const pollId = setInterval(fetchAlertsStatus, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && isEmployee && "geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            sendCoordinatesCheck(pos.coords.latitude, pos.coords.longitude, true);
          },
          () => {},
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
        );
      }
    };

    if (isEmployee && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          sendCoordinatesCheck(pos.coords.latitude, pos.coords.longitude, true);
        },
        () => {
          // GPS denied or unavailable
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          sendCoordinatesCheck(pos.coords.latitude, pos.coords.longitude, false);
        },
        () => {
          // ignore transient GPS failure
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );

      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      clearInterval(pollId);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [user?.id, isEmployee, fetchAlertsStatus, sendCoordinatesCheck]);

  return {
    activeExitAlert,
    pendingManagerCount,
    lastDistanceMeters,
    isOutsideWithoutCheckout: Boolean(
      activeExitAlert && activeExitAlert.status === "pending_review"
    ),
    liveTrackingActive,
    refreshExitStatus: fetchAlertsStatus,
  };
}
