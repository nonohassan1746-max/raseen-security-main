import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useEmployeeChat } from "../context/EmployeeChatContext";
import { useWebPush } from "../hooks/useWebPush";
import {
  EmployeeChatAttachment,
  EmployeeChatMessage,
  EmployeeChatPeerThread,
  EmployeeChatSettings,
  EmployeeChatStateResponse,
  EmployeePrivateMessage,
  EmployeePrivateMessagesResponse,
} from "../types";
import { invalidateApiGetCache, safeReadJson } from "../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../utils/syncBus";

interface EmployeeChatViewProps {
  onBack?: () => void;
  initialDmPeerId?: string | null;
  onConsumeDmPeerId?: () => void;
}

type ChatRoomMode = "group" | "private";

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("ar-SA", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatMessageDay(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("ar-SA", {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function getDateKey(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  } catch {
    return iso.slice(0, 10);
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getInitials(name: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "م";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] || ""}${parts[1][0] || ""}`;
}

export const EmployeeChatView: React.FC<EmployeeChatViewProps> = ({
  onBack,
  initialDmPeerId,
  onConsumeDmPeerId,
}) => {
  const { user } = useAuth();
  const {
    onlineCount: liveWsOnline,
    onlineUserIds,
    wsConnected,
    muted,
    groupUnreadCount,
    privateUnreadCount,
    toggleMute,
    markAsRead,
    markPrivateAsRead,
    setActiveDmPeerId,
    subscribeChatEvents,
  } = useEmployeeChat();
  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    isIOS,
    isStandalonePWA,
    loading: pushLoading,
    statusMessage: pushStatusMsg,
    subscribeToPush,
    clearStatusMessage: clearPushMsg,
  } = useWebPush();

  const isManagerOrOwner = user?.role === "manager" || user?.role === "owner";

  const [roomMode, setRoomMode] = useState<ChatRoomMode>(
    initialDmPeerId ? "private" : "group"
  );

  // Group state
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [disabledByOwner, setDisabledByOwner] = useState<boolean>(false);
  const [config, setConfig] = useState<EmployeeChatSettings | null>(null);
  const [messages, setMessages] = useState<
    Array<EmployeeChatMessage & { pendingLocal?: boolean }>
  >([]);
  const [participantsCount, setParticipantsCount] = useState<number>(0);
  const [onlineCount, setOnlineCount] = useState<number>(0);

  // Private 1-to-1 state
  const [threadsLoading, setThreadsLoading] = useState<boolean>(false);
  const [threads, setThreads] = useState<EmployeeChatPeerThread[]>([]);
  const [threadSearch, setThreadSearch] = useState<string>("");
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(
    initialDmPeerId || null
  );
  const [dmLoading, setDmLoading] = useState<boolean>(false);
  const [dmMessages, setDmMessages] = useState<EmployeePrivateMessage[]>([]);

  // Shared composer & UI state
  const [draftText, setDraftText] = useState<string>("");
  const [pendingAttachments, setPendingAttachments] = useState<EmployeeChatAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [togglingStatus, setTogglingStatus] = useState<boolean>(false);
  const [togglingMute, setTogglingMute] = useState<boolean>(false);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<{
    id: string;
    senderName: string;
    text: string;
    isPrivate: boolean;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef<boolean>(false);
  const roomModeRef = useRef<ChatRoomMode>(roomMode);
  roomModeRef.current = roomMode;
  const selectedPeerIdRef = useRef<string | null>(selectedPeerId);
  selectedPeerIdRef.current = selectedPeerId;

  // Keep EmployeeChatContext informed about currently viewed DM peer
  useEffect(() => {
    setActiveDmPeerId(roomMode === "private" ? selectedPeerId : null);
    return () => setActiveDmPeerId(null);
  }, [roomMode, selectedPeerId, setActiveDmPeerId]);

  // Honor external deep-link / toast click into specific DM thread
  useEffect(() => {
    if (initialDmPeerId) {
      setRoomMode("private");
      setSelectedPeerId(initialDmPeerId);
      onConsumeDmPeerId?.();
    }
  }, [initialDmPeerId, onConsumeDmPeerId]);

  const showBanner = useCallback((type: "ok" | "err", text: string) => {
    setActionBanner({ type, text });
    window.setTimeout(() => {
      setActionBanner((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  const fetchChatState = useCallback(
    async (markReadOnServer = true, silent = false) => {
      if (!user?.id) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        invalidateApiGetCache("/api/employee-chat");
        const url = `/api/employee-chat/state${markReadOnServer ? "?markRead=true" : ""}`;
        const res = await fetch(url, { cache: "no-store" });
        const data = await safeReadJson<
          EmployeeChatStateResponse & { error?: string; disabledByOwner?: boolean }
        >(res, {} as any);
        if (!res.ok) {
          if (data?.disabledByOwner) setDisabledByOwner(true);
          setErrorMsg(data?.error || "تعذر تحميل محادثة شات الموظفين.");
          return;
        }
        setDisabledByOwner(false);
        setConfig(data.config);
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        setParticipantsCount(data.participantsCount || 0);
        setOnlineCount(data.onlineCount || 0);
        if (markReadOnServer) {
          void markAsRead();
        }
      } catch {
        setErrorMsg("تعذر الاتصال بخادم الشات، يرجى المحاولة مرة أخرى.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user?.id, markAsRead]
  );

  const fetchPrivateThreads = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      if (!silent) setThreadsLoading(true);
      try {
        const res = await fetch("/api/employee-chat/private/threads", { cache: "no-store" });
        if (!res.ok) return;
        const data = await safeReadJson<{ threads?: EmployeeChatPeerThread[] }>(res, {});
        if (Array.isArray(data.threads)) {
          setThreads(data.threads);
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (!silent) setThreadsLoading(false);
      }
    },
    [user?.id]
  );

  const fetchPrivateMessages = useCallback(
    async (peerId: string, silent = false) => {
      if (!user?.id || !peerId) return;
      if (!silent) setDmLoading(true);
      try {
        invalidateApiGetCache(`/api/employee-chat/private/messages/${encodeURIComponent(peerId)}`);
        const res = await fetch(
          `/api/employee-chat/private/messages/${encodeURIComponent(peerId)}?markRead=true`,
          { cache: "no-store" }
        );
        const data = await safeReadJson<
          EmployeePrivateMessagesResponse & { error?: string }
        >(res, {} as any);
        if (!res.ok) {
          if (!silent) showBanner("err", data.error || "تعذر تحميل المحادثة الخاصة.");
          return;
        }
        if (data.config) setConfig(data.config);
        setDmMessages(Array.isArray(data.messages) ? data.messages : []);
        setThreads((prev) =>
          prev.map((t) => (t.peerUserId === peerId ? { ...t, unreadCount: 0 } : t))
        );
        void markPrivateAsRead(peerId);
      } catch {
        if (!silent) showBanner("err", "تعذر الاتصال بخادم المحادثة الخاصة.");
      } finally {
        if (!silent) setDmLoading(false);
      }
    },
    [user?.id, markPrivateAsRead, showBanner]
  );

  useEffect(() => {
    void fetchChatState(roomMode === "group", false);
    void fetchPrivateThreads(false);
  }, [fetchChatState, fetchPrivateThreads]);

  // Clear group unread automatically whenever switching to group mode
  useEffect(() => {
    if (roomMode === "group" && groupUnreadCount > 0) {
      void markAsRead();
    }
  }, [roomMode, groupUnreadCount, markAsRead]);

  // Load selected DM conversation
  useEffect(() => {
    if (roomMode === "private" && selectedPeerId) {
      didInitialScrollRef.current = false;
      void fetchPrivateMessages(selectedPeerId, false);
    }
  }, [roomMode, selectedPeerId, fetchPrivateMessages]);

  // Sync config/settings updates (never triggers on chat messages)
  useSyncRefresh(
    ["employee_chat"],
    () => {
      void fetchChatState(roomModeRef.current === "group", true);
      void fetchPrivateThreads(true);
    },
    Boolean(user?.id)
  );

  // Real-time /ws/chat subscription for both Group & Private 1-to-1
  useEffect(() => {
    return subscribeChatEvents((ev) => {
      if (ev.type === "chat:message_created" && ev.message) {
        const incoming = ev.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
        if (roomModeRef.current === "group") {
          void markAsRead();
        }
      } else if (ev.type === "chat:message_deleted" && ev.messageId) {
        setMessages((prev) => prev.filter((m) => m.id !== ev.messageId));
      } else if (ev.type === "chat:dm_message_created" && ev.dmMessage) {
        const dm = ev.dmMessage;
        const myId = user?.id;
        const peerId = dm.senderUserId === myId ? dm.recipientUserId : dm.senderUserId;
        const isCurrentPeerOpen =
          roomModeRef.current === "private" && selectedPeerIdRef.current === peerId;

        if (isCurrentPeerOpen) {
          setDmMessages((prev) => {
            if (prev.some((m) => m.id === dm.id)) return prev;
            return [...prev, dm];
          });
          if (dm.senderUserId !== myId) {
            void markPrivateAsRead(peerId);
          }
        }

        // Update thread list preview + unread immediately without refetching
        setThreads((prev) => {
          const exists = prev.some((t) => t.peerUserId === peerId);
          if (!exists) {
            void fetchPrivateThreads(true);
            return prev;
          }
          const updated = prev.map((t) => {
            if (t.peerUserId !== peerId) return t;
            const nextUnread =
              isCurrentPeerOpen || dm.senderUserId === myId ? 0 : (t.unreadCount || 0) + 1;
            return {
              ...t,
              unreadCount: nextUnread,
              lastMessage: {
                id: dm.id,
                senderUserId: dm.senderUserId,
                text: dm.text,
                hasAttachments: Boolean(dm.attachments && dm.attachments.length > 0),
                createdAt: dm.createdAt,
              },
            };
          });
          return [...updated].sort((a, b) => {
            const ta = a.lastMessage?.createdAt ? Date.parse(a.lastMessage.createdAt) : 0;
            const tb = b.lastMessage?.createdAt ? Date.parse(b.lastMessage.createdAt) : 0;
            return tb - ta;
          });
        });
      } else if (ev.type === "chat:dm_message_deleted" && ev.messageId) {
        setDmMessages((prev) => prev.filter((m) => m.id !== ev.messageId));
        void fetchPrivateThreads(true);
      } else if (ev.type === "chat:dm_read" && ev.readerUserId) {
        const readAtIso = ev.readAt || new Date().toISOString();
        if (roomModeRef.current === "private" && selectedPeerIdRef.current === ev.readerUserId) {
          setDmMessages((prev) =>
            prev.map((m) =>
              m.senderUserId === user?.id && !m.readAt ? { ...m, readAt: readAtIso } : m
            )
          );
        }
      } else if (ev.type === "chat:presence" && Array.isArray(ev.onlineUserIds)) {
        const onlineSet = new Set(ev.onlineUserIds);
        setThreads((prev) =>
          prev.map((t) => ({ ...t, isOnline: onlineSet.has(t.peerUserId) }))
        );
      } else if (ev.type === "chat:status_changed") {
        const nextOpen = typeof ev.isOpen === "boolean" ? ev.isOpen : ev.config?.isOpen ?? true;
        setConfig((prev) =>
          ev.config
            ? ev.config
            : prev
            ? {
                ...prev,
                isOpen: nextOpen,
                statusUpdatedAt: ev.statusUpdatedAt,
                statusUpdatedBy: ev.statusUpdatedBy,
              }
            : prev
        );
      } else if (ev.type === "chat:config_updated" && ev.config) {
        setConfig(ev.config);
        if (!ev.config.enabled && user?.role !== "owner") {
          setDisabledByOwner(true);
        } else {
          setDisabledByOwner(false);
        }
      }
    });
  }, [subscribeChatEvents, markAsRead, markPrivateAsRead, fetchPrivateThreads, user?.id, user?.role]);

  // Smooth auto-scroll on new messages
  const activeMessageCount = roomMode === "group" ? messages.length : dmMessages.length;
  useEffect(() => {
    if (
      ((roomMode === "group" && !loading) || (roomMode === "private" && !dmLoading)) &&
      activeMessageCount > 0
    ) {
      scrollBottomRef.current?.scrollIntoView({
        behavior: didInitialScrollRef.current ? "smooth" : "auto",
      });
      didInitialScrollRef.current = true;
    }
  }, [activeMessageCount, loading, dmLoading, roomMode, selectedPeerId]);

  const handleUploadSelectedFile = async (file: File) => {
    if (!config?.enabled) {
      showBanner("err", "الشات معطّل حالياً من مركز المالك.");
      return;
    }
    if (roomMode === "group" && !config.isOpen) {
      showBanner("err", "الشات الجماعي مغلق حالياً للقراءة فقط. يمكنك استخدام الرسائل الخاصة.");
      return;
    }
    const maxMb = config.maxAttachmentSizeMb || 15;
    if (file.size > maxMb * 1024 * 1024) {
      showBanner("err", `حجم الملف يتجاوز الحد المسموح (${maxMb} ميجابايت).`);
      return;
    }
    setUploadingFile(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const res = await fetch(
        `/api/employee-chat/upload?scope=${roomMode === "private" ? "private" : "group"}`,
        {
          method: "POST",
          headers: {
            "Content-Type": file.type || "application/octet-stream",
            "x-file-name": encodeURIComponent(file.name),
            "x-chat-scope": roomMode === "private" ? "private" : "group",
          },
          body: arrayBuf,
        }
      );
      const data = await safeReadJson<{ attachment?: EmployeeChatAttachment; error?: string }>(
        res,
        {}
      );
      if (!res.ok || !data.attachment) {
        showBanner("err", data.error || "تعذر رفع المرفق.");
        return;
      }
      setPendingAttachments((prev) => [...prev, data.attachment!].slice(0, 6));
    } catch {
      showBanner("err", "حدث خطأ أثناء رفع المرفق.");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (let i = 0; i < Math.min(files.length, 4); i += 1) {
      await handleUploadSelectedFile(files[i]);
    }
    e.target.value = "";
  };

  // Optimistic Send for instant UI responsiveness on both Group and Private 1-to-1
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!config?.enabled) {
      showBanner("err", "الشات معطّل حالياً من مركز المالك.");
      return;
    }
    if (roomMode === "group" && !config.isOpen) {
      showBanner("err", "الشات الجماعي مغلق من قِبل المدير — متاح للقراءة فقط.");
      return;
    }
    if (roomMode === "private" && !selectedPeerId) {
      showBanner("err", "اختر موظفاً أو زميلاً أولاً لبدء المحادثة الخاصة.");
      return;
    }

    const text = draftText.trim();
    const attachmentsToSend = [...pendingAttachments];
    if (!text && attachmentsToSend.length === 0) return;
    if (sending || uploadingFile || !user) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    if (roomMode === "group") {
      const optimisticMsg: EmployeeChatMessage & { pendingLocal?: boolean } = {
        id: tempId,
        roomId: "employees_group",
        senderUserId: user.id,
        senderName: user.name,
        senderEmployeeId: user.employeeId,
        senderRole: user.role,
        senderTitle: user.title,
        senderAvatarUrl: user.avatarUrl || null,
        text,
        attachments: attachmentsToSend,
        createdAt: nowIso,
        pendingLocal: true,
      };
      setDraftText("");
      setPendingAttachments([]);
      setMessages((prev) => [...prev, optimisticMsg]);
      setSending(true);
      try {
        const res = await fetch("/api/employee-chat/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, attachments: attachmentsToSend }),
        });
        const data = await safeReadJson<{ chatMessage?: EmployeeChatMessage; error?: string }>(
          res,
          {}
        );
        if (!res.ok || !data.chatMessage) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          setDraftText(text);
          setPendingAttachments(attachmentsToSend);
          showBanner("err", data.error || "تعذر إرسال الرسالة.");
          return;
        }
        const persisted = data.chatMessage;
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          if (withoutTemp.some((m) => m.id === persisted.id)) return withoutTemp;
          return [...withoutTemp, persisted];
        });
        invalidateApiGetCache("/api/employee-chat");
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraftText(text);
        setPendingAttachments(attachmentsToSend);
        showBanner("err", "تعذر الاتصال بالخادم لإرسال الرسالة.");
      } finally {
        setSending(false);
      }
      return;
    }

    // Private 1-to-1 Optimistic Send
    const peer = threads.find((t) => t.peerUserId === selectedPeerId);
    const optimisticDm: EmployeePrivateMessage = {
      id: tempId,
      threadKey: [user.id, selectedPeerId!].sort().join("__"),
      senderUserId: user.id,
      senderName: user.name,
      senderEmployeeId: user.employeeId,
      senderRole: user.role,
      senderTitle: user.title,
      senderAvatarUrl: user.avatarUrl || null,
      recipientUserId: selectedPeerId!,
      recipientName: peer?.name || "",
      recipientEmployeeId: peer?.employeeId || "",
      recipientRole: peer?.role || "employee",
      text,
      attachments: attachmentsToSend,
      createdAt: nowIso,
      readAt: null,
      pendingLocal: true,
    };
    setDraftText("");
    setPendingAttachments([]);
    setDmMessages((prev) => [...prev, optimisticDm]);
    setSending(true);
    try {
      const res = await fetch("/api/employee-chat/private/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientUserId: selectedPeerId,
          text,
          attachments: attachmentsToSend,
        }),
      });
      const data = await safeReadJson<{ dmMessage?: EmployeePrivateMessage; error?: string }>(
        res,
        {}
      );
      if (!res.ok || !data.dmMessage) {
        setDmMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraftText(text);
        setPendingAttachments(attachmentsToSend);
        showBanner("err", data.error || "تعذر إرسال الرسالة الخاصة.");
        return;
      }
      const persisted = data.dmMessage;
      setDmMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        if (withoutTemp.some((m) => m.id === persisted.id)) return withoutTemp;
        return [...withoutTemp, persisted];
      });
      setThreads((prev) =>
        [
          ...prev.map((t) =>
            t.peerUserId === selectedPeerId
              ? {
                  ...t,
                  unreadCount: 0,
                  lastMessage: {
                    id: persisted.id,
                    senderUserId: persisted.senderUserId,
                    text: persisted.text,
                    hasAttachments: persisted.attachments.length > 0,
                    createdAt: persisted.createdAt,
                  },
                }
              : t
          ),
        ].sort((a, b) => {
          const ta = a.lastMessage?.createdAt ? Date.parse(a.lastMessage.createdAt) : 0;
          const tb = b.lastMessage?.createdAt ? Date.parse(b.lastMessage.createdAt) : 0;
          return tb - ta;
        })
      );
      invalidateApiGetCache("/api/employee-chat");
    } catch {
      setDmMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraftText(text);
      setPendingAttachments(attachmentsToSend);
      showBanner("err", "تعذر الاتصال بالخادم لإرسال الرسالة الخاصة.");
    } finally {
      setSending(false);
    }
  };

  const handleManagerToggleOpen = async () => {
    if (!isManagerOrOwner || !config || togglingStatus) return;
    setTogglingStatus(true);
    try {
      const nextOpen = !config.isOpen;
      const res = await fetch("/api/employee-chat/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOpen: nextOpen }),
      });
      const data = await safeReadJson<{
        config?: EmployeeChatSettings;
        message?: string;
        error?: string;
      }>(res, {});
      if (!res.ok) {
        showBanner("err", data.error || "تعذر تغيير حالة الشات.");
        return;
      }
      if (data.config) setConfig(data.config);
      invalidateApiGetCache("/api/employee-chat");
      syncBus.emitLocalAll(["employee_chat"]);
      showBanner("ok", data.message || (nextOpen ? "تم فتح الشات." : "تم إغلاق الشات."));
    } catch {
      showBanner("err", "تعذر الاتصال بالخادم.");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleDeleteMessage = async () => {
    if (!confirmDeleteMsg) return;
    setDeletingMsgId(confirmDeleteMsg.id);
    try {
      const endpoint = confirmDeleteMsg.isPrivate
        ? `/api/employee-chat/private/messages/${encodeURIComponent(confirmDeleteMsg.id)}`
        : `/api/employee-chat/messages/${encodeURIComponent(confirmDeleteMsg.id)}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      const data = await safeReadJson<{ message?: string; error?: string }>(res, {});
      if (!res.ok) {
        showBanner("err", data.error || "تعذر حذف الرسالة.");
        return;
      }
      if (confirmDeleteMsg.isPrivate) {
        setDmMessages((prev) => prev.filter((m) => m.id !== confirmDeleteMsg.id));
        void fetchPrivateThreads(true);
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== confirmDeleteMsg.id));
      }
      setConfirmDeleteMsg(null);
      invalidateApiGetCache("/api/employee-chat");
      showBanner("ok", data.message || "تم حذف الرسالة بنجاح.");
    } catch {
      showBanner("err", "تعذر الاتصال بالخادم.");
    } finally {
      setDeletingMsgId(null);
    }
  };

  const handleToggleMuteClick = async () => {
    if (togglingMute) return;
    setTogglingMute(true);
    const res = await toggleMute(!muted);
    setTogglingMute(false);
    if (res.ok) {
      showBanner("ok", res.message || (!muted ? "تم كتم الإشعارات." : "تم تفعيل الإشعارات."));
    } else if (res.message) {
      showBanner("err", res.message);
    }
  };

  const selectedPeer = useMemo(
    () => threads.find((t) => t.peerUserId === selectedPeerId) || null,
    [threads, selectedPeerId]
  );

  const onlineIdSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    const list = threads.map((t) => ({
      ...t,
      isOnline: onlineIdSet.has(t.peerUserId) || t.isOnline,
    }));
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.employeeId.toLowerCase().includes(q) ||
        (t.title || "").toLowerCase().includes(q)
    );
  }, [threads, threadSearch, onlineIdSet]);

  if (disabledByOwner && user?.role !== "owner") {
    return (
      <div dir="rtl" className="flex-1 p-4 sm:p-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/35 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-black text-[#0a2540] dark:text-white">
            شات الموظفين معطّل حالياً
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            تم إيقاف خاصية شات الموظفين مؤقتاً من مركز المالك، مع حفظ جميع المحادثات والرسائل السابقة بأمان.
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              العودة للرئيسية
            </button>
          )}
        </div>
      </div>
    );
  }

  const effectiveOnline = Math.max(onlineCount, liveWsOnline);
  const canSendGroupNow = Boolean(config?.enabled && config?.isOpen);
  const canSendPrivateNow = Boolean(config?.enabled && selectedPeerId);
  const canSendInCurrentView = roomMode === "group" ? canSendGroupNow : canSendPrivateNow;
  const canToggleOpen =
    isManagerOrOwner &&
    (user?.role === "owner" || config?.allowManagerToggleOpen !== false);
  const canDeleteAnyGroup =
    isManagerOrOwner &&
    (user?.role === "owner" || config?.allowManagerDelete !== false);

  const renderMessageList = (
    items: Array<
      (EmployeeChatMessage | EmployeePrivateMessage) & {
        pendingLocal?: boolean;
        readAt?: string | null;
      }
    >,
    isPrivate: boolean
  ) => (
    <div className="max-w-4xl mx-auto space-y-3">
      {items.map((msg, idx) => {
        const isMine = msg.senderUserId === user?.id;
        const prev = idx > 0 ? items[idx - 1] : null;
        const showDateDivider = !prev || getDateKey(prev.createdAt) !== getDateKey(msg.createdAt);
        const canDeleteThis = isPrivate ? isMine || canDeleteAnyGroup : canDeleteAnyGroup;

        return (
          <React.Fragment key={msg.id}>
            {showDateDivider && (
              <div className="flex items-center justify-center my-2">
                <span className="px-3 py-1 rounded-full bg-white/90 dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                  {formatMessageDay(msg.createdAt)}
                </span>
              </div>
            )}

            <div className={`flex items-start gap-2.5 ${isMine ? "flex-row-reverse" : "flex-row"}`}>
              {msg.senderAvatarUrl ? (
                <img
                  src={msg.senderAvatarUrl}
                  alt={msg.senderName}
                  className="w-9 h-9 rounded-full object-cover border-2 border-white dark:border-[#184468] shadow-xs shrink-0 mt-0.5"
                />
              ) : (
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs shrink-0 mt-0.5 shadow-xs ${
                    msg.senderRole === "manager" || msg.senderRole === "owner"
                      ? "bg-[#0a2540] text-cyan-300 border border-cyan-400/50"
                      : "bg-[#0891b2] text-white"
                  }`}
                >
                  {getInitials(msg.senderName)}
                </div>
              )}

              <div
                className={`max-w-[82%] sm:max-w-[72%] rounded-2xl border p-3 shadow-xs space-y-1.5 ${
                  isMine
                    ? "bg-[#e3f5fc] dark:bg-[#0d3354] border-cyan-300/80 dark:border-cyan-500/40"
                    : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#184468]"
                } ${msg.pendingLocal ? "opacity-80" : ""}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-xs font-black text-[#0a2540] dark:text-white truncate">
                      {msg.senderName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                        msg.senderRole === "manager"
                          ? "bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200"
                          : msg.senderRole === "owner"
                          ? "bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200"
                          : "bg-cyan-100 dark:bg-cyan-900/50 text-[#0891b2] dark:text-cyan-200"
                      }`}
                    >
                      {msg.senderRole === "manager"
                        ? "مدير"
                        : msg.senderRole === "owner"
                        ? "المالك"
                        : msg.senderTitle || "موظف"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
                      dir="ltr"
                    >
                      {formatMessageTime(msg.createdAt)}
                    </span>
                    {isMine && (
                      <span
                        title={
                          msg.pendingLocal
                            ? "جاري الإرسال"
                            : msg.readAt
                            ? "تمت القراءة"
                            : "تم الإرسال"
                        }
                      >
                        {msg.pendingLocal ? (
                          <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
                        ) : isPrivate && msg.readAt ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#0891b2]" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </span>
                    )}
                    {canDeleteThis && !msg.pendingLocal && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteMsg({
                            id: msg.id,
                            senderName: msg.senderName,
                            text: msg.text,
                            isPrivate,
                          })
                        }
                        disabled={deletingMsgId === msg.id}
                        className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-500 cursor-pointer transition-colors"
                        title="حذف الرسالة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {msg.text && (
                  <p className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                    {msg.text}
                  </p>
                )}

                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {msg.attachments.map((att) => {
                      const mediaHref = att.signedUrl || att.url;
                      if (att.kind === "image") {
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                url: mediaHref,
                                name: att.originalName || "صورة مرفقة",
                              })
                            }
                            className="block rounded-xl overflow-hidden border border-[#cadce9] dark:border-[#184468] bg-slate-100 dark:bg-[#06182c] cursor-pointer group max-w-xs"
                          >
                            <img
                              src={mediaHref}
                              alt={att.originalName}
                              loading="lazy"
                              className="max-h-56 w-auto object-cover group-hover:opacity-95 transition-opacity"
                            />
                          </button>
                        );
                      }
                      return (
                        <a
                          key={att.id}
                          href={mediaHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={att.originalName}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 text-right">
                              <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">
                                {att.originalName}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                {formatBytes(att.sizeBytes)}
                              </div>
                            </div>
                          </div>
                          <Download className="w-4 h-4 text-[#0891b2] shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </React.Fragment>
        );
      })}
      <div ref={scrollBottomRef} />
    </div>
  );

  return (
    <div
      dir="rtl"
      className="flex-1 flex flex-col h-[calc(100vh-65px)] bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 overflow-hidden"
    >
      {/* Top Chat Header */}
      <header className="shrink-0 bg-white dark:bg-[#081d33] border-b border-[#cadce9] dark:border-[#184468] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0e3254] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0a2540] dark:text-cyan-200 cursor-pointer shrink-0"
              title="رجوع"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white truncate">
                {config?.chatTitle || "شات الموظفين"}
              </h1>
              {roomMode === "group" && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold border ${
                    config?.isOpen
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35"
                      : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35"
                  }`}
                >
                  {config?.isOpen ? (
                    <>
                      <Unlock className="w-3 h-3" />
                      <span>مفتوح</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>مغلق (قراءة)</span>
                    </>
                  )}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[#0891b2]" />
                <span>المشاركون: {participantsCount || threads.length + 1}</span>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    wsConnected ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span>{wsConnected ? `متصل الآن: ${effectiveOnline}` : "إعادة اتصال فورية..."}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Mode Switcher + Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#eef5fa] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
            <button
              type="button"
              onClick={() => setRoomMode("group")}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                roomMode === "group"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-slate-700 dark:text-slate-300 hover:text-[#0891b2]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>الشات الجماعي</span>
              {groupUnreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                  {groupUnreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setRoomMode("private");
                void fetchPrivateThreads(true);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                roomMode === "private"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-slate-700 dark:text-slate-300 hover:text-[#0891b2]"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>الرسائل الخاصة</span>
              {privateUnreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                  {privateUnreadCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={togglingMute}
            onClick={handleToggleMuteClick}
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              muted
                ? "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200"
                : "bg-[#f7fbfe] dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] text-[#0a2540] dark:text-cyan-200 hover:bg-cyan-50 dark:hover:bg-[#0d2d4d]"
            }`}
            title={muted ? "إعادة تفعيل صوت وإشعارات الشات" : "كتم إشعارات وصوت الشات لحسابك"}
          >
            {muted ? (
              <>
                <BellOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span className="hidden sm:inline">مكتوم</span>
              </>
            ) : (
              <>
                <Bell className="w-3.5 h-3.5 text-[#0891b2]" />
                <span className="hidden md:inline">كتم</span>
              </>
            )}
          </button>

          {roomMode === "group" && canToggleOpen && config && (
            <button
              type="button"
              disabled={togglingStatus}
              onClick={handleManagerToggleOpen}
              className={`h-9 px-3 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                config.isOpen
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              {config.isOpen ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {togglingStatus ? "جاري..." : "إغلاق الجماعي"}
                  </span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {togglingStatus ? "جاري..." : "فتح الجماعي"}
                  </span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (roomMode === "group") {
                void fetchChatState(true, false);
              } else {
                void fetchPrivateThreads(false);
                if (selectedPeerId) void fetchPrivateMessages(selectedPeerId, false);
              }
            }}
            className="w-9 h-9 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0e3254] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2] cursor-pointer"
            title="تحديث المحادثة"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading || threadsLoading || dmLoading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </header>

      {/* Supervision Notice Banner */}
      <div className="shrink-0 px-3 sm:px-5 py-1.5 bg-amber-50/90 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-500/30 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
          <span className="truncate">
            {roomMode === "private"
              ? "الرسائل الخاصة مشفرة النقل ومحفوظة بين الطرفين مع وصول فوري وإشعارات شاشة القفل."
              : config?.supervisionNotice ||
                "المحادثات محفوظة وتخضع لإشراف المدير والالتزام بضوابط العمل."}
          </span>
        </div>
      </div>

      {/* Background Mobile Web Push Opt-In Strip */}
      {user?.role !== "owner" && !pushSubscribed && (
        <div className="shrink-0 px-3 sm:px-5 py-2 bg-cyan-50 dark:bg-[#082440] border-b border-cyan-200 dark:border-cyan-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-[#0a2540] dark:text-cyan-100">
            <Smartphone className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
            <span>
              {pushStatusMsg
                ? pushStatusMsg
                : isIOS && !isStandalonePWA
                ? "لإشعارات شاشة القفل على آيفون: أضف رَصِين إلى الشاشة الرئيسية ثم فعّل الإشعارات."
                : "فعّل إشعارات الجوال لتصلك الرسائل الجماعية والخاصة فوراً حتى عند إغلاق التطبيق."}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pushSupported && (
              <button
                type="button"
                disabled={pushLoading}
                onClick={() => void subscribeToPush()}
                className="px-3 py-1 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {pushLoading ? "جاري التفعيل..." : "تفعيل إشعارات الجوال"}
              </button>
            )}
            {pushStatusMsg && (
              <button
                type="button"
                onClick={clearPushMsg}
                className="p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Action / Status Feedback */}
      {actionBanner && (
        <div
          className={`shrink-0 mx-3 sm:mx-5 mt-2 px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            actionBanner.type === "ok"
              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {actionBanner.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MAIN CHAT BODY */}
      {roomMode === "group" ? (
        <>
          <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#0891b2]" />
                <span>جاري تحميل المحادثة الجماعية...</span>
              </div>
            ) : errorMsg ? (
              <div className="max-w-md mx-auto my-10 p-5 rounded-2xl bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/35 text-center space-y-2.5 text-xs">
                <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                <div className="font-bold text-rose-700 dark:text-rose-300">{errorMsg}</div>
                <button
                  type="button"
                  onClick={() => void fetchChatState(true, false)}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] text-white font-bold cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : messages.length === 0 ? (
              <div className="py-16 text-center space-y-2 max-w-md mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center mx-auto text-[#0891b2]">
                  <MessageSquare className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  مرحباً بكم في {config?.chatTitle || "شات الموظفين"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  لا توجد رسائل بعد.{" "}
                  {canSendGroupNow
                    ? "ابدأ بإرسال أول رسالة أو صورة أو ملف للفريق."
                    : "الشات متاح للقراءة فقط حالياً."}
                </p>
              </div>
            ) : (
              renderMessageList(messages, false)
            )}
          </div>
        </>
      ) : (
        /* PRIVATE 1-TO-1 MESSAGING WORKSPACE */
        <div className="flex-1 flex overflow-hidden">
          {/* Colleagues Sidebar (Desktop always visible; Mobile visible when no peer is selected) */}
          <aside
            className={`${
              selectedPeerId ? "hidden md:flex" : "flex"
            } w-full md:w-80 lg:w-88 shrink-0 flex-col bg-white dark:bg-[#081d33] border-l border-[#cadce9] dark:border-[#184468] overflow-hidden`}
          >
            <div className="p-3 border-b border-[#cadce9] dark:border-[#184468]">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الرقم الوظيفي..."
                  className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#123250]">
              {threadsLoading && threads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0891b2]" />
                  <span>جاري تحميل قائمة الموظفين...</span>
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا توجد جهات اتصال مطابقة لبحثك.
                </div>
              ) : (
                filteredThreads.map((peer) => {
                  const isSelected = selectedPeerId === peer.peerUserId;
                  return (
                    <button
                      key={peer.peerUserId}
                      type="button"
                      onClick={() => setSelectedPeerId(peer.peerUserId)}
                      className={`w-full text-right px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-cyan-50 dark:bg-[#0d3354]"
                          : "hover:bg-[#f7fbfe] dark:hover:bg-[#0a2744]"
                      }`}
                    >
                      <div className="relative shrink-0">
                        {peer.avatarUrl ? (
                          <img
                            src={peer.avatarUrl}
                            alt={peer.name}
                            className="w-10 h-10 rounded-full object-cover border border-[#cadce9] dark:border-[#184468]"
                          />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-xs ${
                              peer.role === "manager"
                                ? "bg-[#0a2540] text-cyan-300"
                                : "bg-[#0891b2] text-white"
                            }`}
                          >
                            {getInitials(peer.name)}
                          </div>
                        )}
                        <span
                          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#081d33] ${
                            peer.isOnline ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                          title={peer.isOnline ? "متصل الآن" : "غير متصل"}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#0a2540] dark:text-white truncate">
                            {peer.name}
                          </span>
                          {peer.lastMessage && (
                            <span
                              className="text-[10px] font-mono text-slate-400 shrink-0"
                              dir="ltr"
                            >
                              {formatMessageTime(peer.lastMessage.createdAt)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {peer.lastMessage
                              ? peer.lastMessage.text ||
                                (peer.lastMessage.hasAttachments ? "📎 مرفق" : "")
                              : peer.title ||
                                (peer.role === "manager" ? "مدير المنظومة" : `موظف · ${peer.employeeId}`)}
                          </p>
                          {peer.unreadCount > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                              {peer.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Active Private Conversation Area */}
          <section
            className={`${
              selectedPeerId ? "flex" : "hidden md:flex"
            } flex-1 flex-col overflow-hidden`}
          >
            {!selectedPeerId || !selectedPeer ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2]">
                  <UserCheck className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  الشات الخاص المباشر بين الموظفين
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                  اختر زميلاً أو مشرفاً من القائمة لبدء محادثة خاصة فورية مع إشعارات لحظية ومرفقات الصور والملفات.
                </p>
              </div>
            ) : (
              <>
                {/* Selected Peer Header */}
                <div className="shrink-0 bg-white/95 dark:bg-[#081d33]/95 border-b border-[#cadce9] dark:border-[#184468] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPeerId(null)}
                      className="md:hidden w-8 h-8 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0a2540] dark:text-cyan-200 cursor-pointer shrink-0"
                      title="قائمة المحادثات"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <div className="relative shrink-0">
                      {selectedPeer.avatarUrl ? (
                        <img
                          src={selectedPeer.avatarUrl}
                          alt={selectedPeer.name}
                          className="w-9 h-9 rounded-full object-cover border border-[#cadce9] dark:border-[#184468]"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-black text-xs">
                          {getInitials(selectedPeer.name)}
                        </div>
                      )}
                      <span
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#081d33] ${
                          onlineIdSet.has(selectedPeer.peerUserId) || selectedPeer.isOnline
                            ? "bg-emerald-500"
                            : "bg-slate-400"
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white truncate">
                        {selectedPeer.name}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {onlineIdSet.has(selectedPeer.peerUserId) || selectedPeer.isOnline
                          ? "متصل الآن"
                          : selectedPeer.title ||
                            (selectedPeer.role === "manager" ? "مدير المنظومة" : selectedPeer.employeeId)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* DM Message Stream */}
                <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3">
                  {dmLoading ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin text-[#0891b2]" />
                      <span>جاري تحميل المحادثة الخاصة...</span>
                    </div>
                  ) : dmMessages.length === 0 ? (
                    <div className="py-14 text-center space-y-2 max-w-md mx-auto">
                      <MessageSquare className="w-10 h-10 text-[#0891b2] mx-auto opacity-75" />
                      <h4 className="text-xs font-black text-[#0a2540] dark:text-white">
                        محادثة خاصة مع {selectedPeer.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        اكتب رسالتك في الأسفل لتصل فوراً مع إشعار لحظي.
                      </p>
                    </div>
                  ) : (
                    renderMessageList(dmMessages, true)
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Bottom Composer */}
      {(roomMode === "group" || selectedPeerId) && (
        <footer className="shrink-0 bg-white dark:bg-[#081d33] border-t border-[#cadce9] dark:border-[#184468] px-3 sm:px-5 py-3">
          {!canSendInCurrentView ? (
            <div className="max-w-4xl mx-auto p-3 rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-200 text-xs font-bold flex flex-wrap items-center justify-center gap-2 text-center">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                تم إغلاق الشات الجماعي من قِبل المدير — المحادثة متاحة للقراءة فقط، ويمكنك استخدام تبويب «الرسائل الخاصة».
              </span>
            </div>
          ) : (
            <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto space-y-2">
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  {pendingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/40 text-xs"
                    >
                      {att.kind === "image" ? (
                        <ImageIcon className="w-3.5 h-3.5 text-[#0891b2]" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[#0891b2]" />
                      )}
                      <span className="max-w-[140px] truncate font-bold text-[#0a2540] dark:text-white">
                        {att.originalName}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((p) => p.id !== att.id))
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                {config?.allowAttachments && config?.allowImages && (
                  <>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="hidden"
                      onChange={handleFileInputChange}
                    />
                    <button
                      type="button"
                      disabled={uploadingFile || sending}
                      onClick={() => imageInputRef.current?.click()}
                      className="h-10 w-10 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0e3254] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2] cursor-pointer shrink-0 disabled:opacity-50"
                      title="إرفاق صورة"
                    >
                      {uploadingFile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImageIcon className="w-4 h-4" />
                      )}
                    </button>
                  </>
                )}

                {config?.allowAttachments && config?.allowFiles && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
                      multiple
                      className="hidden"
                      onChange={handleFileInputChange}
                    />
                    <button
                      type="button"
                      disabled={uploadingFile || sending}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 w-10 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0e3254] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2] cursor-pointer shrink-0 disabled:opacity-50"
                      title="إرفاق ملف أو مستند"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                  </>
                )}

                <textarea
                  rows={1}
                  value={draftText}
                  maxLength={config?.maxMessageLength || 1200}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder={
                    roomMode === "private" && selectedPeer
                      ? `اكتب رسالة خاصة إلى ${selectedPeer.name}...`
                      : "اكتب رسالتك للموظفين هنا... (Enter للإرسال)"
                  }
                  className="flex-1 min-h-[42px] max-h-32 py-2.5 px-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2] resize-none"
                />

                <button
                  type="submit"
                  disabled={
                    sending ||
                    uploadingFile ||
                    (!draftText.trim() && pendingAttachments.length === 0)
                  }
                  className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs transition-colors"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">إرسال</span>
                </button>
              </div>
            </form>
          )}
        </footer>
      )}

      {/* Confirm Delete Message Modal */}
      {confirmDeleteMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/40 rounded-2xl p-5 shadow-2xl space-y-3 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف الرسالة</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل تريد حذف رسالة <strong>{confirmDeleteMsg.senderName}</strong> نهائياً؟
            </p>
            {confirmDeleteMsg.text && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-[11px] text-slate-700 dark:text-slate-200 line-clamp-3">
                {confirmDeleteMsg.text}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteMsg(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingMsgId === confirmDeleteMsg.id}
                onClick={() => void handleDeleteMessage()}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingMsgId === confirmDeleteMsg.id ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="max-w-3xl w-full flex items-center justify-between text-white mb-3 text-xs">
            <span className="font-bold truncate">{lightboxImage.name}</span>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
