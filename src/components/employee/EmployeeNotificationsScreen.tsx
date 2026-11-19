import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, CheckCheck, FileText, RefreshCw } from "lucide-react";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { useAuth } from "../../context/AuthContext";
import { useSyncRefresh } from "../../utils/syncBus";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import { RadarNotification } from "../../types";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface EmployeeNotificationsScreenProps {
  onNavigate: (tab: ExecutiveTab) => void;
  onUnreadCountChange?: (count: number) => void;
}

export const EmployeeNotificationsScreen: React.FC<EmployeeNotificationsScreenProps> = ({
  onNavigate,
  onUnreadCountChange,
}) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<RadarNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(
        `/api/radar/notifications?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
        {
          cache: "no-store",
          headers: { "x-user-id": user.id, "x-user-role": user.role },
        }
      );
      if (res.ok) {
        const d = await safeReadJson<any>(res, {});
        const list = Array.isArray(d.notifications) ? d.notifications : [];
        setNotifications(list);
        if (typeof d.unreadCount === "number") {
          onUnreadCountChange?.(d.unreadCount);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role, onUnreadCountChange]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useSyncRefresh(
    ["notifications", "violations", "permissions", "fingerprint_corrections", "control_center", "circulars", "maintenance"],
    () => {
      void loadNotifications();
    }
  );

  const handleMarkAllRead = async () => {
    if (!user?.id) return;
    await fetch("/api/radar/notifications/mark-read", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": user.id,
        "x-user-role": user.role,
      },
      body: JSON.stringify({ role: user.role, userId: user.id }),
    }).catch(() => {});
    void loadNotifications();
  };

  const handleOpenNotif = (n: RadarNotification) => {
    if (!n.read && user?.id) {
      fetch("/api/radar/notifications/mark-read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ notificationId: n.id, role: user.role, userId: user.id }),
      }).catch(() => {});
    }

    if (n.type === "violation_issued") onNavigate("violation_monitoring");
    else if (
      n.type === "maintenance_created" ||
      n.type === "maintenance_updated" ||
      n.type === "maintenance_project" ||
      n.type === "maintenance_closed"
    ) {
      onNavigate("maintenance");
    } else if (n.type === "permission_decision") onNavigate("leave_permissions");
    else if (n.type === "fingerprint_correction_decision") onNavigate("fingerprint_corrections");
    else if (n.type === "control_task_assigned") onNavigate("control_center");
    else if (n.type === "employee_exit_warning") onNavigate("attendance");
    else onNavigate("circulars");
  };

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-3.5 space-y-3 flex-1">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-black text-[#0b5345]">
          الإشعارات والتنبيهات ({notifications.length})
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadNotifications()}
            className="h-8 px-2.5 rounded-lg bg-white border border-[#dceae6] text-[11px] font-bold text-[#0b5345] flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="h-8 px-2.5 rounded-lg bg-[#0b5345] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>قراءة الكل</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-[#e3eeeb] p-8 text-center text-xs text-slate-500">
          جارٍ تحميل الإشعارات...
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#e3eeeb] p-8 text-center space-y-2">
          <Bell className="w-8 h-8 text-[#08453a]/30 mx-auto" />
          <div className="text-xs font-black text-slate-700">لا توجد إشعارات جديدة</div>
          <button
            type="button"
            onClick={() => onNavigate("circulars")}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#08453a] text-white text-xs font-bold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>عرض التعاميم الرسمية</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleOpenNotif(n)}
              className={`w-full rounded-2xl border p-3.5 text-right transition-colors cursor-pointer ${
                n.read
                  ? "bg-white border-[#e3eeeb]"
                  : "bg-[#ebf6f3] border-[#0e7c51]/35 shadow-xs"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    n.type === "violation_issued" || n.type === "employee_exit_warning"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-[#08453a]/10 text-[#08453a]"
                  }`}
                >
                  {n.type === "violation_issued" || n.type === "employee_exit_warning" ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs font-black text-slate-900">{n.title}</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{n.message}</p>
                  <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                    {new Date(n.timestamp).toLocaleString("ar-SA")}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      </div>
      <EmployeeBottomWave />
    </div>
  );
};
