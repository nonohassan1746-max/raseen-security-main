import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { useSettings } from "./SettingsContext";
import {
  EmployeeChatMessage,
  EmployeeChatSettings,
  EmployeeChatSummary,
  EmployeePrivateMessage,
} from "../types";
import { invalidateApiGetCache, safeReadJson } from "../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../utils/syncBus";
import { playChatMessageSound } from "../utils/notificationSound";

export interface IncomingChatToast {
  id: string;
  kind: "group" | "private";
  peerUserId?: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderRole: string;
  previewText: string;
  createdAt: string;
}

export interface ChatWsEnvelope {
  type:
    | "chat:init"
    | "chat:presence"
    | "chat:message_created"
    | "chat:message_deleted"
    | "chat:dm_message_created"
    | "chat:dm_message_deleted"
    | "chat:dm_read"
    | "chat:status_changed"
    | "chat:config_updated"
    | "chat:pong";
  message?: EmployeeChatMessage;
  dmMessage?: EmployeePrivateMessage;
  messageId?: string;
  threadKey?: string;
  peerUserId?: string;
  readerUserId?: string;
  readAt?: string;
  onlineUserIds?: string[];
  deletedByName?: string;
  isOpen?: boolean;
  statusUpdatedAt?: string;
  statusUpdatedBy?: string;
  notifyUsers?: boolean;
  config?: EmployeeChatSettings;
  onlineCount?: number;
  unreadCount?: number;
  privateUnreadCount?: number;
  timestamp?: string;
}

type ChatEventListener = (event: ChatWsEnvelope) => void;

interface EmployeeChatContextValue {
  summary: EmployeeChatSummary | null;
  chatEnabled: boolean;
  isOpen: boolean;
  unreadCount: number;
  groupUnreadCount: number;
  privateUnreadCount: number;
  muted: boolean;
  onlineCount: number;
  onlineUserIds: string[];
  wsConnected: boolean;
  latestToast: IncomingChatToast | null;
  dismissToast: () => void;
  refreshSummary: () => Promise<void>;
  markAsRead: () => Promise<void>;
  markPrivateAsRead: (peerUserId: string) => Promise<void>;
  setActiveDmPeerId: (peerUserId: string | null) => void;
  toggleMute: (nextMuted?: boolean) => Promise<{ ok: boolean; message?: string }>;
  subscribeChatEvents: (listener: ChatEventListener) => () => void;
}

const EmployeeChatContext = createContext<EmployeeChatContextValue | undefined>(undefined);

interface EmployeeChatProviderProps {
  activeTab: string;
  children: React.ReactNode;
}

export const EmployeeChatProvider: React.FC<EmployeeChatProviderProps> = ({
  activeTab,
  children,
}) => {
  const { user } = useAuth();
  const { settings } = useSettings();
  const isApprovedActiveUser = Boolean(user && user.status === "active" && !user.isArchived);
  const canParticipate =
    isApprovedActiveUser &&
    (user?.role === "employee" || user?.role === "manager" || user?.role === "owner");

  const [summary, setSummary] = useState<EmployeeChatSummary | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [latestToast, setLatestToast] = useState<IncomingChatToast | null>(null);

  const activeTabRef = useRef<string>(activeTab);
  activeTabRef.current = activeTab;

  const activeDmPeerIdRef = useRef<string | null>(null);
  const setActiveDmPeerId = useCallback((peerUserId: string | null) => {
    activeDmPeerIdRef.current = peerUserId;
  }, []);

  const summaryRef = useRef<EmployeeChatSummary | null>(null);
  summaryRef.current = summary;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const userRef = useRef(user);
  userRef.current = user;

  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const listenersRef = useRef<Set<ChatEventListener>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const lastSummaryFetchAtRef = useRef<number>(0);

  const refreshSummary = useCallback(async () => {
    if (!canParticipate || !userRef.current?.id) {
      setSummary(null);
      return;
    }
    const now = Date.now();
    if (now - lastSummaryFetchAtRef.current < 350) return;
    lastSummaryFetchAtRef.current = now;
    try {
      invalidateApiGetCache("/api/employee-chat/summary");
      const res = await fetch("/api/employee-chat/summary", { cache: "no-store" });
      if (!res.ok) return;
      const data = await safeReadJson<EmployeeChatSummary | null>(res, null);
      if (data && typeof data === "object") {
        setSummary(data);
        if (data.lastMessage?.id) {
          seenMessageIdsRef.current.add(data.lastMessage.id);
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, [canParticipate]);

  const markAsRead = useCallback(async () => {
    if (!canParticipate || !userRef.current?.id) return;
    setSummary((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: 0,
            totalUnreadCount: prev.privateUnreadCount || 0,
          }
        : prev
    );
    try {
      const res = await fetch("/api/employee-chat/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        invalidateApiGetCache("/api/employee-chat");
      }
    } catch {
      // ignore
    }
  }, [canParticipate]);

  const markPrivateAsRead = useCallback(
    async (peerUserId: string) => {
      if (!canParticipate || !userRef.current?.id || !peerUserId) return;
      try {
        const res = await fetch("/api/employee-chat/private/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ peerUserId }),
        });
        if (res.ok) {
          const data = await safeReadJson<{ privateUnreadCount?: number }>(res, {});
          if (typeof data.privateUnreadCount === "number") {
            setSummary((prev) =>
              prev
                ? {
                    ...prev,
                    privateUnreadCount: data.privateUnreadCount,
                    totalUnreadCount: (prev.unreadCount || 0) + data.privateUnreadCount!,
                  }
                : prev
            );
          } else {
            void refreshSummary();
          }
          invalidateApiGetCache("/api/employee-chat");
        }
      } catch {
        // ignore
      }
    },
    [canParticipate, refreshSummary]
  );

  const toggleMute = useCallback(
    async (nextMuted?: boolean): Promise<{ ok: boolean; message?: string }> => {
      if (!canParticipate || !userRef.current?.id) {
        return { ok: false, message: "يجب تسجيل الدخول بحساب معتمد." };
      }
      const targetMuted =
        typeof nextMuted === "boolean"
          ? nextMuted
          : !(summaryRef.current?.muted ?? false);
      try {
        const res = await fetch("/api/employee-chat/mute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ muted: targetMuted }),
        });
        const data = await safeReadJson<any>(res, {});
        if (!res.ok) {
          return { ok: false, message: data.error || "تعذر تحديث إعداد كتم الشات." };
        }
        invalidateApiGetCache("/api/employee-chat");
        setSummary((prev) => (prev ? { ...prev, muted: targetMuted } : prev));
        syncBus.emitLocalAll(["employee_chat"]);
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, message: "تعذر الاتصال بالخادم." };
      }
    },
    [canParticipate]
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLatestToast(null);
  }, []);

  const subscribeChatEvents = useCallback((listener: ChatEventListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  // Load summary when user logs in / changes
  useEffect(() => {
    if (!canParticipate || !user?.id) {
      setSummary(null);
      setOnlineCount(0);
      setOnlineUserIds([]);
      setWsConnected(false);
      dismissToast();
      return;
    }
    void refreshSummary();
  }, [canParticipate, user?.id, refreshSummary, dismissToast]);

  // Update app icon badge if supported (includes both group & private unread messages)
  useEffect(() => {
    const groupUnread = summary?.enabled ? summary.unreadCount || 0 : 0;
    const privUnread = summary?.enabled ? summary.privateUnreadCount || 0 : 0;
    const unread = groupUnread + privUnread;
    try {
      const navAny = navigator as unknown as {
        setAppBadge?: (count?: number) => Promise<void>;
        clearAppBadge?: () => Promise<void>;
      };
      if (unread > 0 && typeof navAny.setAppBadge === "function") {
        void navAny.setAppBadge(unread);
      } else if (unread === 0 && typeof navAny.clearAppBadge === "function") {
        void navAny.clearAppBadge();
      }
    } catch {
      // ignore badge API errors on unsupported browsers
    }
  }, [summary?.enabled, summary?.unreadCount, summary?.privateUnreadCount]);

  // Sync summary only when chat configuration/settings actually change on sync bus
  useSyncRefresh(
    ["employee_chat", "settings"],
    () => {
      if (canParticipate) void refreshSummary();
    },
    canParticipate
  );

  // Dedicated real-time WebSocket connection (/ws/chat)
  useEffect(() => {
    if (!canParticipate || !user?.id || typeof window === "undefined") {
      return;
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let retryAttempt = 0;
    let disposed = false;
    let hadDisconnected = false;

    const triggerToast = (toast: IncomingChatToast) => {
      setLatestToast(toast);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setLatestToast(null);
      }, 6500);
    };

    const connect = () => {
      if (disposed || navigator.onLine === false) return;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      try {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/ws/chat?userId=${encodeURIComponent(
          user.id
        )}`;
        const socket = new WebSocket(wsUrl);
        ws = socket;

        socket.onopen = () => {
          if (disposed) {
            try {
              socket.close(1000, "disposed");
            } catch {
              // ignore
            }
            return;
          }
          retryAttempt = 0;
          setWsConnected(true);
          if (hadDisconnected) {
            hadDisconnected = false;
            void refreshSummary();
          }
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              try {
                socket.send(JSON.stringify({ type: "chat:ping" }));
              } catch {
                // ignore transient send errors
              }
            }
          }, 25000);
        };

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(String(event.data)) as ChatWsEnvelope;
            if (!payload || !payload.type) return;

            if (typeof payload.onlineCount === "number") {
              setOnlineCount(payload.onlineCount);
            }
            if (Array.isArray(payload.onlineUserIds)) {
              setOnlineUserIds(payload.onlineUserIds);
            }

            if (payload.type === "chat:init") {
              if (payload.config) {
                setSummary((prev) =>
                  prev
                    ? {
                        ...prev,
                        enabled: payload.config!.enabled,
                        isOpen: payload.config!.isOpen,
                        chatTitle: payload.config!.chatTitle,
                        supervisionNotice: payload.config!.supervisionNotice,
                        soundEnabledByDefault: payload.config!.soundEnabledByDefault,
                        unreadCount:
                          typeof payload.unreadCount === "number"
                            ? payload.unreadCount
                            : prev.unreadCount,
                        privateUnreadCount:
                          typeof payload.privateUnreadCount === "number"
                            ? payload.privateUnreadCount
                            : prev.privateUnreadCount,
                        totalUnreadCount:
                          (typeof payload.unreadCount === "number"
                            ? payload.unreadCount
                            : prev.unreadCount) +
                          (typeof payload.privateUnreadCount === "number"
                            ? payload.privateUnreadCount
                            : prev.privateUnreadCount || 0),
                      }
                    : prev
                );
              }
            } else if (payload.type === "chat:config_updated" && payload.config) {
              const nextCfg = payload.config;
              invalidateApiGetCache("/api/employee-chat");
              setSummary((prev) =>
                prev
                  ? {
                      ...prev,
                      enabled: nextCfg.enabled,
                      isOpen: nextCfg.isOpen,
                      chatTitle: nextCfg.chatTitle,
                      supervisionNotice: nextCfg.supervisionNotice,
                      soundEnabledByDefault: nextCfg.soundEnabledByDefault,
                      unreadCount: nextCfg.enabled ? prev.unreadCount : 0,
                      privateUnreadCount: nextCfg.enabled ? prev.privateUnreadCount : 0,
                      totalUnreadCount: nextCfg.enabled
                        ? (prev.unreadCount || 0) + (prev.privateUnreadCount || 0)
                        : 0,
                    }
                  : prev
              );
              void refreshSummary();
            } else if (payload.type === "chat:status_changed") {
              const nextOpen =
                typeof payload.isOpen === "boolean"
                  ? payload.isOpen
                  : payload.config?.isOpen ?? true;
              invalidateApiGetCache("/api/employee-chat");
              setSummary((prev) =>
                prev
                  ? {
                      ...prev,
                      isOpen: nextOpen,
                    }
                  : prev
              );
              if (!nextOpen) {
                dismissToast();
              }
            } else if (
              payload.type === "chat:message_deleted" ||
              payload.type === "chat:dm_message_deleted"
            ) {
              invalidateApiGetCache("/api/employee-chat");
            } else if (payload.type === "chat:message_created" && payload.message) {
              const msg = payload.message;
              const isNewId = !seenMessageIdsRef.current.has(msg.id);
              seenMessageIdsRef.current.add(msg.id);
              invalidateApiGetCache("/api/employee-chat");

              const currentUser = userRef.current;
              const currentSummary = summaryRef.current;
              const isOwn = currentUser?.id === msg.senderUserId;
              const viewingGroupChat =
                activeTabRef.current === "employee_chat" && !activeDmPeerIdRef.current;

              if (isNewId) {
                setSummary((prev) => {
                  const nextUnread =
                    viewingGroupChat || isOwn
                      ? viewingGroupChat
                        ? 0
                        : prev?.unreadCount || 0
                      : (prev?.unreadCount || 0) + 1;
                  const privUnread = prev?.privateUnreadCount || 0;
                  return prev
                    ? {
                        ...prev,
                        unreadCount: nextUnread,
                        totalUnreadCount: nextUnread + privUnread,
                        totalMessages: (prev.totalMessages || 0) + 1,
                        lastMessage: {
                          id: msg.id,
                          senderName: msg.senderName,
                          text: msg.text,
                          hasAttachments: Boolean(msg.attachments && msg.attachments.length > 0),
                          createdAt: msg.createdAt,
                        },
                      }
                    : prev;
                });

                if (viewingGroupChat && !isOwn) {
                  void markAsRead();
                }

                const canNotify =
                  payload.notifyUsers !== false &&
                  (currentSummary ? currentSummary.enabled && currentSummary.isOpen : true) &&
                  !isOwn &&
                  !currentSummary?.muted &&
                  settingsRef.current?.notificationsEnabled !== false &&
                  currentUser?.role !== "owner";

                if (canNotify) {
                  if (currentSummary?.soundEnabledByDefault !== false) {
                    playChatMessageSound();
                  }
                  if (!viewingGroupChat) {
                    const snippet = msg.text
                      ? msg.text.slice(0, 110)
                      : msg.attachments?.some((a) => a.kind === "image")
                      ? "أرسل صورة جديدة في شات الموظفين"
                      : "أرسل ملفاً مرفقاً في شات الموظفين";

                    triggerToast({
                      id: msg.id,
                      kind: "group",
                      senderName: msg.senderName,
                      senderAvatarUrl: msg.senderAvatarUrl,
                      senderRole: msg.senderRole,
                      previewText: snippet,
                      createdAt: msg.createdAt,
                    });
                  }
                }
              }
            } else if (payload.type === "chat:dm_message_created" && payload.dmMessage) {
              const dm = payload.dmMessage;
              const isNewId = !seenMessageIdsRef.current.has(dm.id);
              seenMessageIdsRef.current.add(dm.id);
              invalidateApiGetCache("/api/employee-chat");

              const currentUser = userRef.current;
              const currentSummary = summaryRef.current;
              const isOwn = currentUser?.id === dm.senderUserId;
              const viewingThisDm =
                activeTabRef.current === "employee_chat" &&
                activeDmPeerIdRef.current === dm.senderUserId;

              if (isNewId) {
                if (viewingThisDm && !isOwn) {
                  void markPrivateAsRead(dm.senderUserId);
                } else if (!isOwn) {
                  setSummary((prev) => {
                    const nextPriv = (prev?.privateUnreadCount || 0) + 1;
                    const grpUnread = prev?.unreadCount || 0;
                    return prev
                      ? {
                          ...prev,
                          privateUnreadCount: nextPriv,
                          totalUnreadCount: grpUnread + nextPriv,
                        }
                      : prev;
                  });
                }

                const canNotify =
                  (currentSummary ? currentSummary.enabled : true) &&
                  !isOwn &&
                  !currentSummary?.muted &&
                  settingsRef.current?.notificationsEnabled !== false &&
                  currentUser?.role !== "owner";

                if (canNotify) {
                  if (currentSummary?.soundEnabledByDefault !== false) {
                    playChatMessageSound();
                  }
                  if (!viewingThisDm) {
                    const snippet = dm.text
                      ? dm.text.slice(0, 110)
                      : dm.attachments?.some((a) => a.kind === "image")
                      ? "أرسل لك صورة خاصة"
                      : "أرسل لك ملفاً مرفقاً في المحادثة الخاصة";

                    triggerToast({
                      id: dm.id,
                      kind: "private",
                      peerUserId: dm.senderUserId,
                      senderName: dm.senderName,
                      senderAvatarUrl: dm.senderAvatarUrl,
                      senderRole: dm.senderRole,
                      previewText: snippet,
                      createdAt: dm.createdAt,
                    });
                  }
                }
              }
            }

            listenersRef.current.forEach((fn) => {
              try {
                fn(payload);
              } catch {
                // ignore listener errors
              }
            });
          } catch {
            // ignore invalid JSON frame
          }
        };

        socket.onclose = () => {
          setWsConnected(false);
          hadDisconnected = true;
          if (ws === socket) ws = null;
          if (pingTimer) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!disposed && navigator.onLine !== false) {
            const delay = Math.min(10000, 800 * Math.pow(1.5, retryAttempt));
            retryAttempt += 1;
            reconnectTimer = window.setTimeout(connect, delay);
          }
        };

        socket.onerror = () => {
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
            try {
              socket.close();
            } catch {
              // ignore
            }
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    const handleWakeReconnect = () => {
      if (disposed || navigator.onLine === false) return;
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        if (reconnectTimer) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        connect();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        handleWakeReconnect();
      }
    };

    const handleBeforeUnload = () => {
      disposed = true;
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      try {
        ws?.close(1000, "page unload");
      } catch {
        // ignore
      }
    };

    connect();
    window.addEventListener("online", handleWakeReconnect);
    window.addEventListener("focus", handleWakeReconnect);
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      setWsConnected(false);
      window.removeEventListener("online", handleWakeReconnect);
      window.removeEventListener("focus", handleWakeReconnect);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      try {
        ws?.close(1000, "cleanup");
      } catch {
        // ignore
      }
    };
  }, [canParticipate, user?.id, refreshSummary, markAsRead, markPrivateAsRead, dismissToast]);

  const groupUnreadCount = summary?.enabled ? summary.unreadCount || 0 : 0;
  const privateUnreadCount = summary?.enabled ? summary.privateUnreadCount || 0 : 0;
  const unreadCount = groupUnreadCount + privateUnreadCount;

  const value = useMemo<EmployeeChatContextValue>(
    () => ({
      summary,
      chatEnabled: summary ? summary.enabled : true,
      isOpen: summary ? summary.isOpen : true,
      unreadCount,
      groupUnreadCount,
      privateUnreadCount,
      muted: Boolean(summary?.muted),
      onlineCount,
      onlineUserIds,
      wsConnected,
      latestToast,
      dismissToast,
      refreshSummary,
      markAsRead,
      markPrivateAsRead,
      setActiveDmPeerId,
      toggleMute,
      subscribeChatEvents,
    }),
    [
      summary,
      unreadCount,
      groupUnreadCount,
      privateUnreadCount,
      onlineCount,
      onlineUserIds,
      wsConnected,
      latestToast,
      dismissToast,
      refreshSummary,
      markAsRead,
      markPrivateAsRead,
      setActiveDmPeerId,
      toggleMute,
      subscribeChatEvents,
    ]
  );

  return (
    <EmployeeChatContext.Provider value={value}>
      {children}
    </EmployeeChatContext.Provider>
  );
};

export function useEmployeeChat(): EmployeeChatContextValue {
  const ctx = useContext(EmployeeChatContext);
  if (!ctx) {
    return {
      summary: null,
      chatEnabled: true,
      isOpen: true,
      unreadCount: 0,
      groupUnreadCount: 0,
      privateUnreadCount: 0,
      muted: false,
      onlineCount: 0,
      onlineUserIds: [],
      wsConnected: false,
      latestToast: null,
      dismissToast: () => {},
      refreshSummary: async () => {},
      markAsRead: async () => {},
      markPrivateAsRead: async () => {},
      setActiveDmPeerId: () => {},
      toggleMute: async () => ({ ok: false }),
      subscribeChatEvents: () => () => {},
    };
  }
  return ctx;
}
