import { useCallback, useEffect, useRef, useState } from "react";
import { RadarExitAlert } from "../types";
import { useAuth } from "../context/AuthContext";
import { useSyncRefresh } from "../utils/syncBus";
import { isApiRateLimited } from "../utils/fetchSessionInterceptor";

export interface RadarExitMonitorState {
  activeExitAlert: RadarExitAlert | null;
  pendingManagerCount: number;
  lastDistanceMeters: number | null;
  isOutsideWithoutCheckout: boolean;
  liveTrackingActive: boolean;
  refreshExitStatus: () => void;
}

/**
 * Polls historical/pending exit alert counts without any GPS tracking or geolocation pings.
 */
export function useRadarExitMonitor(): RadarExitMonitorState {
  const { user } = useAuth();
  const [activeExitAlert, setActiveExitAlert] = useState<RadarExitAlert | null>(null);
  const [pendingManagerCount, setPendingManagerCount] = useState<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const lastFetchedAtRef = useRef<number>(0);

  const isManager = user?.role === "manager";
  const isOwner = user?.role === "owner";

  const fetchAlertsStatus = useCallback(async (force = false) => {
    if (!user?.id || isOwner || user.status !== "active" || user.isArchived) return;
    if (inFlightRef.current) return;
    if (!force && (isApiRateLimited() || Date.now() - lastFetchedAtRef.current < 3000)) return;
    inFlightRef.current = true;
    lastFetchedAtRef.current = Date.now();
    try {
      const res = await fetch(
        `/api/radar/exit-alerts?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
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
      if (isManager) {
        setPendingManagerCount(Number(data.pendingCount || 0));
        setActiveExitAlert(null);
      } else {
        setActiveExitAlert(null);
      }
    } catch {
      // silent background check
    } finally {
      inFlightRef.current = false;
    }
  }, [user?.id, user?.role, user?.status, user?.isArchived, isManager, isOwner]);

  useEffect(() => {
    if (!user?.id || user.status !== "active" || user.isArchived) {
      setActiveExitAlert(null);
      setPendingManagerCount(0);
      return;
    }

    void fetchAlertsStatus(true);
    const pollId = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void fetchAlertsStatus(false);
      }
    }, 45000);

    return () => {
      clearInterval(pollId);
    };
  }, [user?.id, user?.status, user?.isArchived, fetchAlertsStatus]);

  useSyncRefresh(
    ["radar", "attendance", "settings", "branches"],
    () => {
      void fetchAlertsStatus(true);
    },
    Boolean(user?.id && !isOwner && user.status === "active" && !user.isArchived)
  );

  return {
    activeExitAlert,
    pendingManagerCount,
    lastDistanceMeters: null,
    isOutsideWithoutCheckout: false,
    liveTrackingActive: false,
    refreshExitStatus: fetchAlertsStatus,
  };
}
