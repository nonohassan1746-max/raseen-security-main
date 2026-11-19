import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileText,
  KeyRound,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSyncRefresh } from "../utils/syncBus";
import { safeReadJson } from "../utils/fetchSessionInterceptor";
import {
  KeyCheckStatus,
  KeyHandoverRecord,
  KeyManagementSummaryPayload,
  KeyShiftId,
  ManagedKeyCategory,
  ManagedKeyItem,
} from "../types";

interface KeyManagementViewProps {
  onBack?: () => void;
  forceEmployeeView?: boolean;
}

const SHIFT_OPTIONS: Array<{ id: KeyShiftId; label: string; hours: string }> = [
  { id: "shift_1", label: "الوردية الأولى", hours: "07:00 صباحاً – 03:00 مساءً" },
  { id: "shift_2", label: "الوردية الثانية", hours: "03:00 مساءً – 11:00 مساءً" },
  { id: "shift_3", label: "الوردية الثالثة", hours: "11:00 مساءً – 07:00 صباحاً" },
];

const ARABIC_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function detectDefaultShift(): KeyShiftId {
  const hour = new Date().getHours();
  if (hour >= 7 && hour < 15) return "shift_1";
  if (hour >= 15 && hour < 23) return "shift_2";
  return "shift_3";
}

interface SignaturePadProps {
  label: string;
  signerName: string;
  value: string;
  onChange: (val: string) => void;
  accentGreen?: boolean;
}

const SignaturePadField: React.FC<SignaturePadProps> = ({
  label,
  signerName,
  value,
  onChange,
  accentGreen = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typedText, setTypedText] = useState("");

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    drawingRef.current = true;
    canvas.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = accentGreen ? "#08453a" : "#0a2540";
    ctx.lineTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
    ctx.stroke();
  };

  const endDrawing = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      onChange(canvas.toDataURL("image/png"));
    } catch {
      // ignore canvas export issue
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setTypedText("");
    onChange("");
  };

  const applyNameSignature = () => {
    const clean = (typedText || signerName || "").trim();
    if (!clean) return;
    setTypedText(clean);
    onChange(`text:${clean}`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#09213a] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PenTool className={`w-4 h-4 shrink-0 ${accentGreen ? "text-[#08453a] dark:text-emerald-300" : "text-[#0891b2] dark:text-cyan-300"}`} />
          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{label}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode("draw");
              clearCanvas();
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
              mode === "draw"
                ? accentGreen
                  ? "bg-[#08453a] text-white"
                  : "bg-[#0a2540] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            رسم التوقيع
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("type");
              if (!typedText && signerName) {
                setTypedText(signerName);
                onChange(`text:${signerName}`);
              }
            }}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
              mode === "type"
                ? accentGreen
                  ? "bg-[#08453a] text-white"
                  : "bg-[#0a2540] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            توقيع بالاسم
          </button>
        </div>
      </div>

      {mode === "draw" ? (
        <div className="space-y-1.5">
          <div className="relative rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/80 dark:bg-slate-900/50 overflow-hidden touch-none">
            <canvas
              ref={canvasRef}
              width={480}
              height={130}
              onPointerDown={startDrawing}
              onPointerMove={draw}
              onPointerUp={endDrawing}
              onPointerCancel={endDrawing}
              className="w-full h-28 block cursor-crosshair"
            />
            {!value && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
                وقّع هنا بالإصبع أو المؤشر
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={value ? "text-emerald-700 dark:text-emerald-300 font-bold" : "text-slate-400"}>
              {value ? "تم تسجيل التوقيع" : "بانتظار التوقيع"}
            </span>
            <button
              type="button"
              onClick={clearCanvas}
              className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
            >
              مسح التوقيع
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={typedText}
              onChange={(e) => {
                setTypedText(e.target.value);
                onChange(e.target.value.trim() ? `text:${e.target.value.trim()}` : "");
              }}
              placeholder="اكتب الاسم الكامل للاعتماد والتوقيع"
              className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/60 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#08453a]"
            />
            {signerName && (
              <button
                type="button"
                onClick={applyNameSignature}
                className={`px-3 h-10 rounded-xl text-xs font-bold text-white shrink-0 cursor-pointer ${
                  accentGreen ? "bg-[#08453a] hover:bg-[#06352c]" : "bg-[#0a2540] hover:bg-[#0e3459]"
                }`}
              >
                اعتماد
              </button>
            )}
          </div>
          {value.startsWith("text:") && (
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 px-3 py-2 text-center">
              <span className="text-sm font-black text-[#08453a] dark:text-emerald-200 italic">
                {value.slice(5)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SignatureDisplay: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  const isImage = value?.startsWith("data:image/");
  const textVal = value?.startsWith("text:") ? value.slice(5) : value;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-1.5">
      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</div>
      {isImage ? (
        <img
          src={value}
          alt={label}
          className="h-16 w-full object-contain bg-white rounded-lg border border-slate-200 p-1"
        />
      ) : (
        <div className="h-16 flex items-center justify-center bg-white dark:bg-[#081d33] rounded-lg border border-slate-200 dark:border-slate-700 px-3">
          <span className="text-sm font-black italic text-slate-900 dark:text-white">
            {textVal || "—"}
          </span>
        </div>
      )}
    </div>
  );
};

export const KeyManagementView: React.FC<KeyManagementViewProps> = ({
  onBack,
  forceEmployeeView = false,
}) => {
  const { user } = useAuth();
  const isManager = Boolean(user?.role === "manager" && !forceEmployeeView);
  const isEmployeeTheme = !isManager;

  const [data, setData] = useState<KeyManagementSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // View tabs
  const [managerTab, setManagerTab] = useState<"dashboard" | "catalog" | "form">("dashboard");
  const [employeeTab, setEmployeeTab] = useState<"form" | "history">("form");

  // Handover form state
  const [shiftId, setShiftId] = useState<KeyShiftId>(() => detectDefaultShift());
  const [receiverName, setReceiverName] = useState<string>(() => user?.name || "");
  const [handoverMode, setHandoverMode] = useState<"select" | "manual">("select");
  const [handoverUserId, setHandoverUserId] = useState<string>("");
  const [handoverName, setHandoverName] = useState<string>("");
  const [checks, setChecks] = useState<Record<string, KeyCheckStatus>>({});
  const [notes, setNotes] = useState<string>("");
  const [receiverSignature, setReceiverSignature] = useState<string>("");
  const [handoverSignature, setHandoverSignature] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Manager catalog CRUD state
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyCategory, setNewKeyCategory] = useState<ManagedKeyCategory>("main");
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editingKeyName, setEditingKeyName] = useState("");
  const [editingKeyCategory, setEditingKeyCategory] = useState<ManagedKeyCategory>("main");
  const [catalogBusy, setCatalogBusy] = useState(false);

  // Archive filters & detail modal
  const [filterShift, setFilterShift] = useState<"all" | KeyShiftId>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "complete" | "missing">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHandover, setSelectedHandover] = useState<KeyHandoverRecord | null>(null);

  // Live auto date/day/time
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNowDate(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (user?.name && !receiverName) {
      setReceiverName(user.name);
    }
  }, [user?.name, receiverName]);

  const fetchSummary = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch("/api/key-management/summary", {
        cache: "no-store",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      if (!res.ok) {
        const errData = await safeReadJson<any>(res, {});
        setError(errData.error || "تعذر تحميل بيانات إدارة المفاتيح.");
        return;
      }
      const payload = await safeReadJson<KeyManagementSummaryPayload | null>(res, null);
      if (payload) {
        setData(payload);
        setError(null);
      }
    } catch {
      setError("حدث خطأ في الاتصال بالخادم أثناء تحميل المفاتيح.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  useSyncRefresh(["key_management", "notifications"], () => {
    void fetchSummary();
  });

  const keys = data?.keys || [];
  const mainKeys = useMemo(() => keys.filter((k) => k.category !== "emergency_floor"), [keys]);
  const emergencyFloorKeys = useMemo(
    () => keys.filter((k) => k.category === "emergency_floor"),
    [keys]
  );

  const checkedCount = useMemo(
    () => keys.filter((k) => checks[k.id] === "present" || checks[k.id] === "missing").length,
    [keys, checks]
  );
  const presentCount = useMemo(
    () => keys.filter((k) => checks[k.id] === "present").length,
    [keys, checks]
  );
  const missingKeysList = useMemo(
    () => keys.filter((k) => checks[k.id] === "missing"),
    [keys, checks]
  );
  const allKeysChecked = keys.length > 0 && checkedCount === keys.length;
  const remainingUnchecked = Math.max(0, keys.length - checkedCount);

  const todayFormatted = nowDate.toLocaleDateString("ar-SA-u-nu-latn", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const todayDayName = ARABIC_DAYS[nowDate.getDay()] || "";
  const currentTimeFormatted = nowDate.toLocaleTimeString("ar-SA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const setKeyStatus = (keyId: string, status: KeyCheckStatus) => {
    setChecks((prev) => ({ ...prev, [keyId]: status }));
  };

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!allKeysChecked) {
      setFeedback({
        type: "error",
        text: `لا يسمح باعتماد الاستلام قبل فحص جميع المفاتيح (${keys.length} مفتاح). المتبقي دون تحديد: ${remainingUnchecked} مفتاح.`,
      });
      return;
    }
    const cleanHandoverName = handoverName.trim();
    if (!cleanHandoverName) {
      setFeedback({ type: "error", text: "يرجى تحديد اسم الموظف المسلّم قبل الاعتماد." });
      return;
    }
    if (missingKeysList.length > 0 && !notes.trim()) {
      setFeedback({
        type: "error",
        text: "يوجد مفتاح ناقص — يرجى كتابة الملاحظة التوضيحية في خانة الملاحظات قبل الإرسال.",
      });
      return;
    }
    if (!receiverSignature || !handoverSignature) {
      setFeedback({
        type: "error",
        text: "يرجى استكمال توقيع الموظف المستلم وتوقيع الموظف المسلّم قبل الاعتماد.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/key-management/handovers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          shiftId,
          receiverName: receiverName.trim() || user?.name || "",
          handoverUserId: handoverMode === "select" ? handoverUserId || null : null,
          handoverName: cleanHandoverName,
          receiverSignature,
          handoverSignature,
          notes: notes.trim(),
          items: keys.map((k) => ({
            keyId: k.id,
            status: checks[k.id],
          })),
        }),
      });
      const result = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "تعذر اعتماد محضر استلام المفاتيح." });
        return;
      }

      setFeedback({
        type: "success",
        text:
          result.message ||
          "تم اعتماد استلام المفاتيح وحفظ المحضر وإرسال الإشعار للمدير فوراً.",
      });
      setChecks({});
      setNotes("");
      setReceiverSignature("");
      setHandoverSignature("");
      await fetchSummary();
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم لحفظ استلام المفاتيح." });
    } finally {
      setSubmitting(false);
    }
  };

  // Manager CRUD actions
  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !newKeyName.trim()) return;
    setCatalogBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/key-management/keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          name: newKeyName.trim(),
          category: newKeyCategory,
        }),
      });
      const result = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "تعذر إضافة المفتاح." });
        return;
      }
      setNewKeyName("");
      setFeedback({ type: "success", text: result.message || "تمت إضافة المفتاح بنجاح." });
      await fetchSummary();
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء إضافة المفتاح." });
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleSaveEditKey = async (keyId: string) => {
    if (!isManager || !editingKeyName.trim()) return;
    setCatalogBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/key-management/keys/${encodeURIComponent(keyId)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          name: editingKeyName.trim(),
          category: editingKeyCategory,
        }),
      });
      const result = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "تعذر تعديل المفتاح." });
        return;
      }
      setEditingKeyId(null);
      setFeedback({ type: "success", text: result.message || "تم تحديث اسم المفتاح." });
      await fetchSummary();
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء تعديل المفتاح." });
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleDeleteKey = async (keyItem: ManagedKeyItem) => {
    if (!isManager) return;
    setCatalogBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/key-management/keys/${encodeURIComponent(keyItem.id)}`, {
        method: "DELETE",
        headers: {
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
      });
      const result = await safeReadJson<any>(res, {});
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "تعذر حذف المفتاح." });
        return;
      }
      setFeedback({ type: "success", text: result.message || "تم حذف المفتاح بنجاح." });
      await fetchSummary();
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء حذف المفتاح." });
    } finally {
      setCatalogBusy(false);
    }
  };

  const filteredHandovers = useMemo(() => {
    const list = data?.handovers || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((h) => {
      if (filterShift !== "all" && h.shiftId !== filterShift) return false;
      if (filterStatus === "complete" && !h.allPresent) return false;
      if (filterStatus === "missing" && h.allPresent) return false;
      if (q) {
        const hay = `${h.code} ${h.receiverName} ${h.handoverName} ${h.shiftLabel} ${h.date} ${h.missingKeyNames.join(" ")} ${h.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.handovers, filterShift, filterStatus, searchQuery]);

  const primaryBg = isEmployeeTheme
    ? "bg-[#08453a] hover:bg-[#06352c]"
    : "bg-[#0a2540] hover:bg-[#0e3459]";
  const activeTabStyle = isEmployeeTheme
    ? "bg-[#08453a] text-white shadow-xs"
    : "bg-[#0891b2] text-white shadow-xs";

  const renderChecklistRow = (item: ManagedKeyItem, displayIndex: number) => {
    const status = checks[item.id];
    return (
      <div
        key={item.id}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border transition-colors ${
          status === "present"
            ? "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-700/40"
            : status === "missing"
            ? "bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700/50"
            : "bg-white dark:bg-[#09213a] border-slate-200 dark:border-slate-700/70"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg text-xs font-mono font-bold tabular-nums flex items-center justify-center shrink-0 ${
              status === "present"
                ? "bg-emerald-600 text-white"
                : status === "missing"
                ? "bg-rose-600 text-white"
                : isEmployeeTheme
                ? "bg-[#e7f1ef] text-[#08453a] dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            }`}
          >
            {displayIndex}
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
              {item.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {status === "present"
                ? "تم التأكيد: المفتاح موجود ومستلم"
                : status === "missing"
                ? "تنبيه: المفتاح غير موجود ولم يُستلم"
                : "مطلوب الفحص والتحديد"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 shrink-0 sm:w-56">
          <button
            type="button"
            onClick={() => setKeyStatus(item.id, "present")}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap ${
              status === "present"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-white dark:bg-[#081d33] text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            }`}
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>صح · موجود</span>
          </button>
          <button
            type="button"
            onClick={() => setKeyStatus(item.id, "missing")}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap ${
              status === "missing"
                ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                : "bg-white dark:bg-[#081d33] text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/50 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            }`}
          >
            <X className="w-4 h-4 shrink-0" />
            <span>خطأ · ناقص</span>
          </button>
        </div>
      </div>
    );
  };

  const renderHandoverForm = () => (
    <form onSubmit={handleSubmitHandover} className="space-y-4">
      {/* Auto Date, Day, Time + Shift Info */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              بيانات استلام وتسليم المفاتيح
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              تُسجّل جميع البيانات تلقائياً وتُرسل فور الاعتماد إلى تطبيق المدير
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              {todayDayName} · {todayFormatted}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              {currentTimeFormatted}
            </span>
          </div>
        </div>

        {/* 3 Shifts Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
            تحديد الوردية المعتمدة <span className="text-rose-600">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SHIFT_OPTIONS.map((sh) => {
              const active = shiftId === sh.id;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setShiftId(sh.id)}
                  className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                    active
                      ? isEmployeeTheme
                        ? "bg-[#08453a] text-white border-[#08453a] shadow-xs"
                        : "bg-[#0a2540] text-white border-[#0a2540] shadow-xs"
                      : "bg-slate-50/70 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                  }`}
                >
                  <div className="text-xs font-black">{sh.label}</div>
                  <div className={`text-[11px] mt-0.5 tabular-nums ${active ? "text-white/85" : "text-slate-500 dark:text-slate-400"}`}>
                    {sh.hours}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Receiver & Handover Employee */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              اسم الموظف المستلم <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="اسم الموظف المستلم للوردية"
              className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#08453a]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                اسم الموظف المسلّم <span className="text-rose-600">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setHandoverMode((m) => (m === "select" ? "manual" : "select"));
                  setHandoverUserId("");
                  setHandoverName("");
                }}
                className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                {handoverMode === "select" ? "إدخال يدوي" : "اختيار من القائمة"}
              </button>
            </div>
            {handoverMode === "select" ? (
              <select
                required
                value={handoverUserId}
                onChange={(e) => {
                  const id = e.target.value;
                  setHandoverUserId(id);
                  const found = (data?.employees || []).find((emp) => emp.id === id);
                  setHandoverName(found ? found.name : "");
                }}
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#08453a]"
              >
                <option value="">اختر الموظف المسلّم...</option>
                {(data?.employees || []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                required
                value={handoverName}
                onChange={(e) => setHandoverName(e.target.value)}
                placeholder="اكتب اسم الموظف المسلّم"
                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#08453a]"
              />
            )}
          </div>
        </div>
      </div>

      {/* Live Inspection Progress */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-slate-900 dark:text-white">
            تقدم فحص قائمة المفاتيح المعتمدة
          </span>
          <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] font-bold">
            <span className="text-slate-700 dark:text-slate-200">
              المفحوصة: {checkedCount} / {keys.length}
            </span>
            <span className="text-emerald-700 dark:text-emerald-300">
              موجود: {presentCount}
            </span>
            <span className="text-rose-700 dark:text-rose-300">
              ناقص: {missingKeysList.length}
            </span>
          </div>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${
              missingKeysList.length > 0
                ? "bg-amber-500"
                : allKeysChecked
                ? "bg-emerald-600"
                : isEmployeeTheme
                ? "bg-[#08453a]"
                : "bg-[#0891b2]"
            }`}
            style={{ width: `${keys.length > 0 ? Math.round((checkedCount / keys.length) * 100) : 0}%` }}
          />
        </div>
        {!allKeysChecked && (
          <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
            يجب تحديد حالة كل مفتاح (✓ صح أو ✗ خطأ) لجميع المفاتيح الـ {keys.length} قبل تفعيل زر الاعتماد (متبقي {remainingUnchecked}).
          </p>
        )}
      </div>

      {/* Main Keys Section (1 - 17) */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              أولاً: المفاتيح الرئيسية
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              عدد المفاتيح الرئيسية المعتمدة: <span className="font-mono font-bold tabular-nums">{mainKeys.length}</span>
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {mainKeys.map((item, idx) => renderChecklistRow(item, idx + 1))}
        </div>
      </div>

      {/* Emergency Floor Keys Section (18 - 24, strictly separate rows per floor) */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              ثانياً: مفاتيح أبواب الطوارئ للأدوار السبعة
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              كل دور في خانة مستقلة للفحص والتأكيد الفردي (<span className="font-mono font-bold tabular-nums">{emergencyFloorKeys.length}</span> مفاتيح)
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {emergencyFloorKeys.map((item, idx) =>
            renderChecklistRow(item, mainKeys.length + idx + 1)
          )}
        </div>
      </div>

      {/* Missing Keys Alert + Notes Box */}
      <div
        className={`rounded-2xl border p-4 space-y-3 ${
          missingKeysList.length > 0
            ? "bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700/60"
            : "bg-white dark:bg-[#09213a] border-slate-200 dark:border-slate-700/80"
        }`}
      >
        {missingKeysList.length > 0 && (
          <div className="space-y-1.5 pb-2 border-b border-rose-200 dark:border-rose-800/60">
            <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200 text-xs font-black">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>تم رصد نقص في {missingKeysList.length} مفتاح (سيتم إرسال تنبيه أحمر عاجل للمدير):</span>
            </div>
            <ul className="list-disc list-inside text-xs text-rose-900 dark:text-rose-200 space-y-0.5 pr-1">
              {missingKeysList.map((mk) => (
                <li key={mk.id} className="font-bold">
                  {mk.name}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            خانة الملاحظات {missingKeysList.length > 0 ? "(إلزامية عند وجود مفتاح ناقص)" : "(اختيارية)"}
            {missingKeysList.length > 0 && <span className="text-rose-600 mr-1">*</span>}
          </label>
          <textarea
            rows={3}
            required={missingKeysList.length > 0}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              missingKeysList.length > 0
                ? "اذكر تفاصيل وسبب نقص المفتاح والإجراء المتخذ..."
                : "أضف أي ملاحظات إضافية حول حالة المفاتيح أو الاستلام..."
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#08453a]"
          />
        </div>
      </div>

      {/* Signatures Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SignaturePadField
          label="توقيع الموظف المستلم"
          signerName={receiverName}
          value={receiverSignature}
          onChange={setReceiverSignature}
          accentGreen={isEmployeeTheme}
        />
        <SignaturePadField
          label="توقيع الموظف المسلّم"
          signerName={handoverName}
          value={handoverSignature}
          onChange={setHandoverSignature}
          accentGreen={isEmployeeTheme}
        />
      </div>

      {/* Submit Action */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
          <div className="font-bold text-slate-900 dark:text-white">
            ملخص الاعتماد قبل الإرسال
          </div>
          <div>
            {allKeysChecked
              ? missingKeysList.length === 0
                ? `جميع المفاتيح الـ ${keys.length} موجودة وسيصل إشعار أخضر للمدير فور الاعتماد.`
                : `يوجد ${missingKeysList.length} مفتاح ناقص وسيصل إشعار تنبيه أحمر عاجل للمدير فور الاعتماد.`
              : `يرجى إتمام فحص جميع المفاتيح (${remainingUnchecked} مفتاح متبقي).`}
          </div>
        </div>
        <button
          type="submit"
          disabled={!allKeysChecked || submitting}
          className={`min-h-[46px] px-6 rounded-xl text-xs sm:text-sm font-black text-white flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap ${
            !allKeysChecked || submitting
              ? "bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed"
              : `${primaryBg} cursor-pointer shadow-sm active:scale-[0.99]`
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {submitting ? "جارٍ الاعتماد والإرسال..." : "تأكيد استلام المفاتيح وإرسال النموذج"}
          </span>
        </button>
      </div>
    </form>
  );

  const renderHandoversTable = (items: KeyHandoverRecord[]) => (
    <div className="space-y-3">
      {isManager && (
        <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-3 flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم المستلم، المسلّم، رمز المحضر، أو اسم مفتاح ناقص..."
              className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value as any)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              <option value="all">جميع الورديات</option>
              {SHIFT_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl gap-1">
              {(
                [
                  { id: "all", label: "الكل" },
                  { id: "complete", label: "مكتملة" },
                  { id: "missing", label: "يوجد نقص" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setFilterStatus(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                    filterStatus === st.id
                      ? "bg-white dark:bg-[#09213a] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-8 text-center space-y-2">
          <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            لا توجد سجلات استلام وتسليم مفاتيح مطابقة حتى الآن
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ستظهر هنا جميع عمليات الاستلام والتسليم فور تأكيدها من الموظفين دون حذف السجلات السابقة.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((h) => (
            <div
              key={h.id}
              className={`rounded-2xl bg-white dark:bg-[#09213a] border p-4 transition-colors ${
                h.allPresent
                  ? "border-slate-200 dark:border-slate-700/80"
                  : "border-rose-300 dark:border-rose-700/60"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-500 dark:text-slate-400">
                      {h.code}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-black text-slate-900 dark:text-white">
                      {h.shiftLabel} ({h.shiftHours})
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {h.dayName} {h.date} — {h.time}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-200">
                    <span>
                      المستلم: <strong>{h.receiverName}</strong>
                    </span>
                    <span>
                      المسلّم: <strong>{h.handoverName}</strong>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      الموجودة: <span className="text-emerald-700 dark:text-emerald-300">{h.presentCount}</span> / {h.totalKeys}
                    </span>
                    {h.missingCount > 0 && (
                      <span className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-300">
                        الناقصة: {h.missingCount}
                      </span>
                    )}
                  </div>

                  {!h.allPresent && h.missingKeyNames.length > 0 && (
                    <div className="text-xs text-rose-700 dark:text-rose-300 font-bold pt-0.5">
                      المفاتيح الناقصة: {h.missingKeyNames.join("، ")}
                    </div>
                  )}
                  {h.notes && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      ملاحظات: {h.notes}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-black flex items-center gap-1 whitespace-nowrap ${
                      h.allPresent
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {h.allPresent ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>مكتملة ({h.presentCount}/{h.totalKeys})</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>نقص ({h.missingCount})</span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedHandover(h)}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>التفاصيل</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderManagerDashboard = () => {
    const stats = data?.stats;
    const latest = stats?.latestHandover || null;
    const shifts = data?.shiftStatuses || [];

    return (
      <div className="space-y-5">
        {/* KPI Strip: حالة المفاتيح */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              إجمالي المفاتيح المعتمدة
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {stats?.totalApprovedKeys ?? keys.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {mainKeys.length} رئيسي · {emergencyFloorKeys.length} طوارئ أدوار
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-emerald-200 dark:border-emerald-700/50 p-4 space-y-1">
            <div className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              عدد المفاتيح الموجودة (آخر استلام)
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {latest ? latest.presentCount : "—"}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {latest ? `من أصل ${latest.totalKeys} مفتاح` : "لا يوجد استلام مسجل بعد"}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-rose-200 dark:border-rose-700/50 p-4 space-y-1">
            <div className="text-xs text-rose-700 dark:text-rose-300 font-semibold">
              عدد المفاتيح الناقصة (آخر استلام)
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-rose-700 dark:text-rose-300">
              {latest ? latest.missingCount : 0}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              إجمالي تنبيهات النقص: <span className="font-mono tabular-nums">{stats?.missingAlertsCount ?? 0}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              آخر عملية استلام والموظف المستلم
            </div>
            <div className="text-sm font-black text-slate-900 dark:text-white truncate">
              {latest ? latest.receiverName : "لم يُسجل استلام"}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {latest ? `${latest.shiftLabel} · ${latest.date} ${latest.time}` : "بانتظار أول استلام وردية"}
            </div>
          </div>
        </div>

        {/* Status of all 3 shifts */}
        <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                حالة كل وردية (متابعة الورديات الثلاث)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تتحدث فور تأكيد أي موظف لاستلام مفاتيح ورديته
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {shifts.map((sh) => {
              const h = sh.latestHandover;
              const statusColor =
                sh.status === "complete"
                  ? "border-emerald-200 dark:border-emerald-700/50 bg-emerald-50/40 dark:bg-emerald-950/20"
                  : sh.status === "missing"
                  ? "border-rose-300 dark:border-rose-700/60 bg-rose-50/50 dark:bg-rose-950/25"
                  : "border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-900/40";
              return (
                <div key={sh.shiftId} className={`rounded-xl border p-3.5 space-y-2 ${statusColor}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        {sh.shiftLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {sh.shiftHours}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-black whitespace-nowrap ${
                        sh.status === "complete"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : sh.status === "missing"
                          ? "text-rose-700 dark:text-rose-300"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {sh.status === "complete"
                        ? "✓ مكتملة اليوم"
                        : sh.status === "missing"
                        ? "⚠️ يوجد نقص"
                        : "بانتظار استلام اليوم"}
                    </span>
                  </div>

                  {h ? (
                    <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                      <div>
                        المستلم: <strong>{h.receiverName}</strong> · المسلّم: <strong>{h.handoverName}</strong>
                      </div>
                      <div className="tabular-nums">
                        المفاتيح: <strong>{h.presentCount}</strong> / {h.totalKeys} · {h.date} ({h.time})
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                      لا يوجد محضر استلام مسجل لهذه الوردية حتى الآن
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Full Persistent Handover Log */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              سجل جميع عمليات الاستلام والتسليم ({filteredHandovers.length})
            </h3>
          </div>
          {renderHandoversTable(filteredHandovers)}
        </div>
      </div>
    );
  };

  const renderManagerCatalog = () => (
    <div className="space-y-4">
      {/* Add New Key Form */}
      <form
        onSubmit={handleAddKey}
        className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 space-y-3"
      >
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            إضافة مفتاح جديد إلى القائمة المعتمدة (صلاحية المدير فقط)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            يظهر أي مفتاح جديد أو تعديل فوراً لدى جميع الموظفين دون التأثير على السجلات السابقة.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="مثال: مفتاح غرفة الكاميرات الرئيسية"
            className="md:col-span-6 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
          />
          <select
            value={newKeyCategory}
            onChange={(e) => setNewKeyCategory(e.target.value as ManagedKeyCategory)}
            className="md:col-span-3 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <option value="main">مفتاح رئيسي</option>
            <option value="emergency_floor">مفتاح طوارئ دور</option>
          </select>
          <button
            type="submit"
            disabled={catalogBusy || !newKeyName.trim()}
            className="md:col-span-3 h-11 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة المفتاح</span>
          </button>
        </div>
      </form>

      {/* Catalog List */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900 dark:text-white">
            قائمة المفاتيح المعتمدة حالياً ({keys.length} مفتاح)
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            التعديل والحذف متاح لتطبيق المدير فقط
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {keys.map((k, idx) => {
            const isEditing = editingKeyId === k.id;
            return (
              <div
                key={k.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                {isEditing ? (
                  <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={editingKeyName}
                      onChange={(e) => setEditingKeyName(e.target.value)}
                      className="flex-1 h-10 rounded-xl border border-[#0891b2] bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-white"
                    />
                    <select
                      value={editingKeyCategory}
                      onChange={(e) => setEditingKeyCategory(e.target.value as ManagedKeyCategory)}
                      className="h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="main">رئيسي</option>
                      <option value="emergency_floor">طوارئ دور</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={catalogBusy}
                        onClick={() => void handleSaveEditKey(k.id)}
                        className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingKeyId(null)}
                        className="h-10 px-3 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {k.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {k.category === "emergency_floor" ? "مفتاح طوارئ دور مستقل" : "مفتاح رئيسي"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={catalogBusy}
                        onClick={() => {
                          setEditingKeyId(k.id);
                          setEditingKeyName(k.name);
                          setEditingKeyCategory(k.category);
                        }}
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        disabled={catalogBusy}
                        onClick={() => void handleDeleteKey(k)}
                        className="h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-700/50 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="max-w-6xl mx-auto w-full p-3.5 sm:p-5 space-y-4">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && !isEmployeeTheme && (
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
              aria-label="رجوع"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 ${
              isEmployeeTheme ? "bg-[#08453a]" : "bg-[#0a2540]"
            }`}
          >
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
              {isManager ? "إدارة المفاتيح · لوحة حالة المفاتيح" : "إدارة المفاتيح · استلام وتسليم الوردية"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isManager
                ? "متابعة عمليات الاستلام والتسليم، حالة الورديات، وإدارة قائمة المفاتيح المعتمدة"
                : `فحص وتأكيد استلام جميع المفاتيح المعتمدة (${keys.length} مفتاح) وإشعار المدير فوراً`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchSummary()}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      {isManager ? (
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl w-full sm:w-fit overflow-x-auto">
          <button
            type="button"
            onClick={() => setManagerTab("dashboard")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              managerTab === "dashboard"
                ? activeTabStyle
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            حالة المفاتيح والسجلات
          </button>
          <button
            type="button"
            onClick={() => setManagerTab("catalog")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              managerTab === "catalog"
                ? activeTabStyle
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            إدارة قائمة المفاتيح ({keys.length})
          </button>
          <button
            type="button"
            onClick={() => setManagerTab("form")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              managerTab === "form"
                ? activeTabStyle
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            نموذج فحص واستلام
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#e6efed] dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setEmployeeTab("form")}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              employeeTab === "form"
                ? activeTabStyle
                : "text-[#08453a] dark:text-slate-300"
            }`}
          >
            فحص واستلام المفاتيح ({keys.length})
          </button>
          <button
            type="button"
            onClick={() => setEmployeeTab("history")}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              employeeTab === "history"
                ? activeTabStyle
                : "text-[#08453a] dark:text-slate-300"
            }`}
          >
            سجل استلاماتي ({data?.handovers.length || 0})
          </button>
        </div>
      )}

      {/* Alerts / Feedback */}
      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 p-3 text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700 p-10 text-center text-xs font-bold text-slate-500">
          جارٍ تحميل قائمة المفاتيح وسجلات الورديات...
        </div>
      ) : isManager ? (
        managerTab === "dashboard" ? (
          renderManagerDashboard()
        ) : managerTab === "catalog" ? (
          renderManagerCatalog()
        ) : (
          renderHandoverForm()
        )
      ) : employeeTab === "form" ? (
        renderHandoverForm()
      ) : (
        renderHandoversTable(data?.handovers || [])
      )}

      {/* Handover Details Modal */}
      {selectedHandover && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setSelectedHandover(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#09213a] border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono text-slate-500">{selectedHandover.code}</div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  تفاصيل محضر استلام وتسليم المفاتيح
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {selectedHandover.dayName} {selectedHandover.date} · {selectedHandover.time} ·{" "}
                  {selectedHandover.shiftLabel} ({selectedHandover.shiftHours})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHandover(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 p-3">
                <div className="text-slate-500 text-[11px]">المستلم</div>
                <div className="font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedHandover.receiverName}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 p-3">
                <div className="text-slate-500 text-[11px]">المسلّم</div>
                <div className="font-black text-slate-900 dark:text-white mt-0.5">
                  {selectedHandover.handoverName}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3">
                <div className="text-emerald-700 dark:text-emerald-300 text-[11px]">الموجودة</div>
                <div className="font-black font-mono tabular-nums text-emerald-800 dark:text-emerald-200 mt-0.5">
                  {selectedHandover.presentCount} / {selectedHandover.totalKeys}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3">
                <div className="text-rose-700 dark:text-rose-300 text-[11px]">الناقصة</div>
                <div className="font-black font-mono tabular-nums text-rose-800 dark:text-rose-200 mt-0.5">
                  {selectedHandover.missingCount}
                </div>
              </div>
            </div>

            {selectedHandover.notes && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 p-3 text-xs">
                <div className="font-black text-amber-900 dark:text-amber-200 mb-0.5">
                  ملاحظات الموظف:
                </div>
                <p className="text-amber-950 dark:text-amber-100 leading-relaxed">
                  {selectedHandover.notes}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-black text-slate-900 dark:text-white">
                حالة المفاتيح المفحوصة ({selectedHandover.items.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                {selectedHandover.items.map((it, idx) => (
                  <div
                    key={`${it.keyId}-${idx}`}
                    className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      it.status === "present"
                        ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40"
                        : "bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700/60"
                    }`}
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {idx + 1}. {it.keyName}
                    </span>
                    <span
                      className={`font-black shrink-0 ${
                        it.status === "present"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {it.status === "present" ? "✓ موجود" : "✗ ناقص"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <SignatureDisplay
                label={`توقيع المستلم (${selectedHandover.receiverName})`}
                value={selectedHandover.receiverSignature}
              />
              <SignatureDisplay
                label={`توقيع المسلّم (${selectedHandover.handoverName})`}
                value={selectedHandover.handoverSignature}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedHandover(null)}
                className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
