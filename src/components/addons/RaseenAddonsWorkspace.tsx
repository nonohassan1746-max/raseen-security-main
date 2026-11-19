import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  IdCard,
  Lock,
  Mic,
  MicOff,
  PackageCheck,
  PenTool,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Unlock,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import type {
  AccountSecurityActionLog,
  BuildingEfficiencyReading,
  CustodyAssetRecord,
  DigitalTwinZoneCheck,
  ESignatureRequestRecord,
  RaseenAddonAction,
  RaseenAddonId,
  SmartAutomationRule,
  SmartAutomationRunLog,
} from "../../types";
import type { ExecutiveTab } from "../ExecutiveSidebar";
import { extractApiErrorMessage, safeReadJson } from "../../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../../utils/syncBus";
import { getRaseenAddonIcon, RASEEN_ADDON_TITLES } from "./addonIcons";

interface RaseenAddonsWorkspaceProps {
  addonId: RaseenAddonId;
  onBack?: () => void;
  onNavigate?: (tab: ExecutiveTab) => void;
  previewMode?: boolean;
  previewOrgId?: string;
  previewRole?: "manager" | "employee";
}

function formatDateTimeAr(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("ar-SA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/** Deterministic SVG QR-style verification matrix derived from verification code */
const DeterministicQrSvg: React.FC<{ code: string }> = ({ code }) => {
  const cells = useMemo(() => {
    const size = 15;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const border = r === 0 || r === 4 || c === 0 || c === 4;
          const center = r === 2 && c === 2;
          grid[r0 + r][c0 + c] = border || center;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 5);
    drawFinder(size - 5, 0);

    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinder =
          (r < 6 && c < 6) ||
          (r < 6 && c >= size - 6) ||
          (r >= size - 6 && c < 6);
        if (inFinder) continue;
        hash ^= (r * 31 + c * 17 + 13) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (hash >>> 28) % 2 === 0;
      }
    }
    return grid;
  }, [code]);

  return (
    <svg
      viewBox="0 0 150 150"
      className="w-28 h-28 bg-white p-1.5 rounded-lg border border-slate-200 shrink-0"
      aria-label={`رمز التحقق ${code}`}
    >
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c * 10}
              y={r * 10}
              width={9.4}
              height={9.4}
              rx={1}
              fill="#0a2540"
            />
          ) : null
        )
      )}
    </svg>
  );
};

/** Interactive HTML5 Canvas Signature Pad (mouse + touch) */
const SignatureCanvasPad: React.FC<{
  onChange: (dataUrl: string | null) => void;
}> = ({ onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0a2540";
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasInkRef.current = true;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && hasInkRef.current) {
      onChange(canvas.toDataURL("image/png"));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInkRef.current = false;
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
        <span className="font-bold">لوحة التوقيع الإلكتروني (باللمس أو الفأرة)</span>
        <button
          type="button"
          onClick={handleClear}
          className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
        >
          مسح التوقيع
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={520}
        height={150}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="w-full h-36 bg-white border border-dashed border-slate-400 rounded-xl touch-none cursor-crosshair"
      />
    </div>
  );
};

export const RaseenAddonsWorkspace: React.FC<RaseenAddonsWorkspaceProps> = ({
  addonId,
  onBack,
  onNavigate,
  previewMode = false,
  previewOrgId,
  previewRole,
}) => {
  const Icon = getRaseenAddonIcon(addonId);
  const title = RASEEN_ADDON_TITLES[addonId];

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actions, setActions] = useState<RaseenAddonAction[]>(["view"]);
  const [data, setData] = useState<any>(null);

  // Module-specific interactive states
  // 1. Digital Twin
  const [selectedFloorId, setSelectedFloorId] = useState<string>("ground");
  const [twinZoneName, setTwinZoneName] = useState("");
  const [twinStatus, setTwinStatus] = useState<"optimal" | "attention" | "critical">("optimal");
  const [twinNotes, setTwinNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 2. Voice Assistant
  const [voiceInput, setVoiceInput] = useState("");
  const [voiceReply, setVoiceReply] = useState<any>(null);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);

  // 3. Automation
  const [ruleName, setRuleName] = useState("");
  const [ruleTrigger, setRuleTrigger] = useState<SmartAutomationRule["triggerType"]>("extinguisher_expiry");
  const [ruleThreshold, setRuleThreshold] = useState(1);
  const [ruleAction, setRuleAction] = useState<SmartAutomationRule["actionType"]>("notify_managers");

  // 5. Smart Profile & 6. Digital ID
  const [selectedTargetUserId, setSelectedTargetUserId] = useState("");
  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<any>(null);

  // 7. Custody Center
  const [custodyItemName, setCustodyItemName] = useState("");
  const [custodyCategory, setCustodyCategory] = useState<CustodyAssetRecord["category"]>("اتصالات");
  const [custodySerial, setCustodySerial] = useState("");
  const [custodyHolderId, setCustodyHolderId] = useState("");
  const [custodyCondition, setCustodyCondition] = useState<CustodyAssetRecord["condition"]>("ممتازة");
  const [custodyReturnDate, setCustodyReturnDate] = useState("");
  const [custodyNotes, setCustodyNotes] = useState("");

  // 8. Building Efficiency
  const [effZone, setEffZone] = useState("الدور الأرضي — المدخل الرئيسي");
  const [effSystem, setEffSystem] = useState<BuildingEfficiencyReading["systemType"]>("التكييف والتهوية");
  const [effPercent, setEffPercent] = useState(92);
  const [effNotes, setEffNotes] = useState("");

  // 9. E-Signature Center
  const [esigTitle, setEsigTitle] = useState("");
  const [esigDocType, setEsigDocType] = useState<ESignatureRequestRecord["documentType"]>("قرار إداري");
  const [esigSummary, setEsigSummary] = useState("");
  const [esigSignerId, setEsigSignerId] = useState("");
  const [esigFilter, setEsigFilter] = useState<"all" | "pending" | "signed" | "rejected">("all");
  const [activeSignReq, setActiveSignReq] = useState<ESignatureRequestRecord | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState("");

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const orgQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (previewMode && previewOrgId) params.set("orgId", previewOrgId);
    if (selectedTargetUserId && (addonId === "smart_profile" || addonId === "digital_id")) {
      params.set("targetUserId", selectedTargetUserId);
    }
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [previewMode, previewOrgId, selectedTargetUserId, addonId]);

  const effectiveCan = useCallback(
    (action: RaseenAddonAction) => {
      if (previewMode && previewRole === "employee") {
        return action === "view" || action === "sign";
      }
      return actions.includes(action);
    },
    [actions, previewMode, previewRole]
  );

  const loadModuleData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (addonId === "voice_assistant") {
        const res = await fetch(`/api/addons/voice-assistant/query${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: "ملخص اليوم", orgId: previewMode ? previewOrgId : undefined }),
        });
        const payload = await safeReadJson<any>(res);
        if (!res.ok) {
          throw new Error(extractApiErrorMessage(res, payload, "تعذر تحميل المساعد الصوتي الذكي."));
        }
        setActions(Array.isArray(payload.actions) ? payload.actions : ["view"]);
        setVoiceReply(payload);
        setData(payload);
        return;
      }

      const endpointMap: Record<Exclude<RaseenAddonId, "voice_assistant">, string> = {
        digital_twin: "/api/addons/digital-twin",
        smart_automation: "/api/addons/automation",
        account_protection: "/api/addons/account-protection",
        smart_profile: "/api/addons/smart-profile",
        digital_id: "/api/addons/digital-id",
        custody_center: "/api/addons/custody",
        building_efficiency: "/api/addons/building-efficiency",
        esignature_center: "/api/addons/esignatures",
      };

      const res = await fetch(`${endpointMap[addonId]}${orgQuery}`, { cache: "no-store" });
      const payload = await safeReadJson<any>(res);
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(res, payload, "تعذر تحميل بيانات الوحدة."));
      }
      setActions(Array.isArray(payload.actions) ? payload.actions : ["view"]);
      setData(payload);
      if (addonId === "custody_center" && !custodyHolderId && Array.isArray(payload.employees) && payload.employees[0]) {
        setCustodyHolderId(payload.employees[0].id);
      }
      if (addonId === "esignature_center" && !esigSignerId && Array.isArray(payload.signers) && payload.signers[0]) {
        setEsigSignerId(payload.signers[0].id);
      }
    } catch (err: any) {
      setError(err?.message || "تعذر تحميل الوحدة.");
    } finally {
      setLoading(false);
    }
  }, [addonId, orgQuery, previewMode, previewOrgId, custodyHolderId, esigSignerId]);

  useEffect(() => {
    setData(null);
    setError(null);
    setSelectedTargetUserId("");
    setVerifyResult(null);
    setActiveSignReq(null);
    void loadModuleData();
  }, [addonId, previewOrgId]);

  useEffect(() => {
    if ((addonId === "smart_profile" || addonId === "digital_id") && selectedTargetUserId) {
      void loadModuleData();
    }
  }, [addonId, selectedTargetUserId, loadModuleData]);

  useSyncRefresh(["addons", "attendance", "maintenance", "incidents", "employees"], () => {
    if (!previewMode) void loadModuleData();
  });

  // --- Module 1: Submit Digital Twin Zone Check ---
  const handleTwinCheckSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twinZoneName.trim()) return;
    try {
      setSubmitting(true);
      const floorObj = (data?.floors || []).find((f: any) => f.id === selectedFloorId);
      const res = await fetch("/api/addons/digital-twin/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          floor: floorObj?.name || selectedFloorId,
          zoneName: twinZoneName.trim(),
          status: twinStatus,
          notes: twinNotes.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تسجيل الفحص."));
      setTwinZoneName("");
      setTwinNotes("");
      showToast("success", out.message || "تم توثيق الفحص في التوأم الرقمي.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ الفحص.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 2: Voice Assistant ---
  const runVoiceQuery = async (queryText: string) => {
    const clean = queryText.trim();
    if (!clean) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/voice-assistant/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean, orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر معالجة الأمر الصوتي."));
      setVoiceReply(out);
      setVoiceInput(clean);
      if (speakEnabled && typeof window !== "undefined" && "speechSynthesis" in window && out.answer) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(out.answer);
          utter.lang = "ar-SA";
          window.speechSynthesis.speak(utter);
        } catch {
          // ignore speech synthesis failures on headless browsers
        }
      }
    } catch (err: any) {
      showToast("error", err?.message || "فشل تنفيذ الأمر الصوتي.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleVoiceMic = () => {
    if (typeof window === "undefined") return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("error", "المتصفح لا يدعم التقاط الصوت المباشر؛ يمكنك كتابة الأمر أو اختيار الأوامر السريعة أدناه.");
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = "ar-SA";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setListening(true);
      recognition.onresult = (ev: any) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || "";
        setListening(false);
        if (transcript) {
          setVoiceInput(transcript);
          void runVoiceQuery(transcript);
        }
      };
      recognition.onerror = () => {
        setListening(false);
        showToast("error", "تعذر التقاط الصوت؛ تأكد من صلاحية الميكروفون أو اكتب الأمر.");
      };
      recognition.onend = () => setListening(false);
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  // --- Module 3: Smart Automation ---
  const handleAddAutomationRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/automation/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          name: ruleName.trim(),
          triggerType: ruleTrigger,
          threshold: ruleThreshold,
          actionType: ruleAction,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر إضافة القاعدة."));
      setRuleName("");
      showToast("success", out.message || "تمت إضافة قاعدة الأتمتة بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إضافة القاعدة.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRule = async (rule: SmartAutomationRule) => {
    try {
      const res = await fetch(`/api/addons/automation/rules/${rule.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          enabled: !rule.enabled,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تحديث حالة القاعدة."));
      showToast("success", out.message || "تم تحديث حالة القاعدة.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تحديث القاعدة.");
    }
  };

  const handleRunAutomation = async () => {
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/automation/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تشغيل محرك الأتمتة."));
      showToast("success", out.message || "تم تشغيل محرك الأتمتة بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تشغيل محرك الأتمتة.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 4: Account Protection ---
  const handleSecurityAction = async (
    targetUserId: string,
    action: AccountSecurityActionLog["action"],
    reason: string
  ) => {
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/account-protection/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          targetUserId,
          action,
          reason,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تنفيذ إجراء الحماية."));
      showToast("success", out.message || "تم تنفيذ الإجراء الأمني بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تنفيذ إجراء الحماية.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 6: Verify Digital ID ---
  const handleVerifyDigitalId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCodeInput.trim()) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/digital-id/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          verificationCode: verifyCodeInput.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر التحقق من الهوية."));
      setVerifyResult(out);
    } catch (err: any) {
      showToast("error", err?.message || "فشل التحقق من الهوية.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 7: Custody Center ---
  const handleCreateCustody = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custodyItemName.trim() || !custodyHolderId) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/custody", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          itemName: custodyItemName.trim(),
          category: custodyCategory,
          serialNumber: custodySerial.trim(),
          holderUserId: custodyHolderId,
          condition: custodyCondition,
          expectedReturnDate: custodyReturnDate || null,
          notes: custodyNotes.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر صرف العهدة."));
      setCustodyItemName("");
      setCustodySerial("");
      setCustodyNotes("");
      showToast("success", out.message || "تم صرف العهدة بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل صرف العهدة.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustodyStatus = async (
    id: string,
    nextStatus: "active" | "returned" | "maintenance",
    note?: string
  ) => {
    try {
      setSubmitting(true);
      const res = await fetch(`/api/addons/custody/${id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          nextStatus,
          note,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تحديث حالة العهدة."));
      showToast("success", out.message || "تم تحديث حالة العهدة بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تحديث حالة العهدة.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 8: Building Efficiency ---
  const handleAddEfficiencyReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effZone.trim()) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/building-efficiency/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          zone: effZone.trim(),
          systemType: effSystem,
          efficiencyPercent: effPercent,
          notes: effNotes.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر حفظ قراءة الكفاءة."));
      setEffNotes("");
      showToast("success", out.message || "تم تسجيل قراءة الكفاءة بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تسجيل قراءة الكفاءة.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Module 9: E-Signature Center ---
  const handleCreateESignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!esigTitle.trim() || !esigSignerId) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/addons/esignatures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          title: esigTitle.trim(),
          documentType: esigDocType,
          summary: esigSummary.trim(),
          signerUserId: esigSignerId,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر إنشاء طلب التوقيع."));
      setEsigTitle("");
      setEsigSummary("");
      showToast("success", out.message || "تم إرسال طلب التوقيع الإلكتروني.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إنشاء طلب التوقيع.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignDocument = async (reqId: string) => {
    try {
      setSubmitting(true);
      const res = await fetch(`/api/addons/esignatures/${reqId}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          signatureDataUrl,
          decisionNote: decisionNote.trim() || "تم الاعتماد والتوقيع الإلكتروني",
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر اعتماد التوقيع."));
      setActiveSignReq(null);
      setSignatureDataUrl(null);
      setDecisionNote("");
      showToast("success", out.message || "تم التوقيع والاعتماد الإلكتروني بنجاح.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تنفيذ التوقيع الإلكتروني.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectDocument = async (reqId: string) => {
    if (decisionNote.trim().length < 3) {
      showToast("error", "يرجى كتابة سبب الرفض (3 أحرف على الأقل) قبل الإرسال.");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch(`/api/addons/esignatures/${reqId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          decisionNote: decisionNote.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر توثيق الرفض."));
      setActiveSignReq(null);
      setDecisionNote("");
      showToast("success", out.message || "تم تسجيل رفض الاعتماد.");
      await loadModuleData();
    } catch (err: any) {
      showToast("error", err?.message || "فشل رفض المستند.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderModuleBody = () => {
    if (loading && !data) {
      return (
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          جارٍ تحميل البيانات الحية لوحدة «{title}»...
        </div>
      );
    }

    if (error) {
      return (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-6 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-rose-600 dark:text-rose-400 mx-auto" />
          <div className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</div>
          <button
            type="button"
            onClick={() => void loadModuleData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      );
    }

    if (!data) return null;

    // ------------------------------------------------------------------
    // 1. DIGITAL TWIN
    // ------------------------------------------------------------------
    if (addonId === "digital_twin") {
      const floors: any[] = data.floors || [];
      const activeFloor = floors.find((f) => f.id === selectedFloorId) || floors[0];
      const summary = data.summary || {};
      const checks: DigitalTwinZoneCheck[] = data.recentChecks || [];

      return (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: "النقاط الأمنية", value: summary.postsCount ?? 0 },
              { label: "الحراس على رأس العمل", value: summary.activeGuardsNow ?? 0 },
              {
                label: "طفايات صالحة",
                value: `${summary.extinguishersHealthy ?? 0}/${summary.extinguishersTotal ?? 0}`,
              },
              { label: "بلاغات مفتوحة", value: summary.openIncidentsCount ?? 0 },
              { label: "طلبات صيانة نشطة", value: summary.openMaintenanceCount ?? 0 },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kpi.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Architectural Floor Schematic + Floor Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  المخطط التفاعلي لأدوار المبنى
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  انقر على أي دور لاستعراض حالته الفورية
                </span>
              </div>

              <svg viewBox="0 0 600 280" className="w-full h-auto rounded-lg bg-slate-50 dark:bg-[#051526] border border-slate-200 dark:border-[#143758]">
                {[
                  { id: "upper", y: 22, label: "الأدوار العليا والسطح وغرف التحكم" },
                  { id: "first", y: 106, label: "الدور الأول — المكاتب التشغيلية والخدمات" },
                  { id: "ground", y: 190, label: "الدور الأرضي والمداخل والبوابات" },
                ].map((tier) => {
                  const fl = floors.find((f) => f.id === tier.id);
                  const isSelected = selectedFloorId === tier.id;
                  const fill =
                    fl?.status === "critical"
                      ? "#fef2f2"
                      : fl?.status === "attention"
                      ? "#fffbeb"
                      : "#ecfdf5";
                  const stroke =
                    isSelected
                      ? "#0284c7"
                      : fl?.status === "critical"
                      ? "#dc2626"
                      : fl?.status === "attention"
                      ? "#d97706"
                      : "#059669";
                  return (
                    <g
                      key={tier.id}
                      onClick={() => setSelectedFloorId(tier.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={28}
                        y={tier.y}
                        width={544}
                        height={68}
                        rx={10}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected ? 3.5 : 1.6}
                      />
                      <text
                        x={552}
                        y={tier.y + 28}
                        textAnchor="end"
                        fill="#0f172a"
                        fontSize="14"
                        fontWeight="800"
                      >
                        {tier.label}
                      </text>
                      <text
                        x={552}
                        y={tier.y + 50}
                        textAnchor="end"
                        fill="#475569"
                        fontSize="11.5"
                        fontWeight="600"
                      >
                        {`نقاط أمنية: ${fl?.postsCount ?? 0} · طفايات: ${fl?.extinguishersCount ?? 0} · حراس نشطون: ${fl?.activeGuardsCount ?? 0} · صيانة: ${fl?.openMaintenanceCount ?? 0}`}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {activeFloor && (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#163a5c] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white">{activeFloor.name}</div>
                  <div className="text-slate-600 dark:text-slate-300 tabular-nums">
                    الحالة:{" "}
                    <span
                      className={
                        activeFloor.status === "critical"
                          ? "text-rose-600 font-bold"
                          : activeFloor.status === "attention"
                          ? "text-amber-600 font-bold"
                          : "text-emerald-600 font-bold"
                      }
                    >
                      {activeFloor.status === "critical"
                        ? "يتطلب تدخلاً عاجلاً"
                        : activeFloor.status === "attention"
                        ? "تحت المتابعة"
                        : "مستقر ومطابق"}
                    </span>
                    {" · "}بلاغات مفتوحة: {activeFloor.openIncidentsCount}
                  </div>
                </div>
              )}
            </div>

            {/* Record Field Zone Check */}
            <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                توثيق فحص منطقة في التوأم الرقمي
              </h3>
              {effectiveCan("create") ? (
                <form onSubmit={handleTwinCheckSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المنطقة / البوابة / الغرفة
                    </label>
                    <input
                      type="text"
                      required
                      value={twinZoneName}
                      onChange={(e) => setTwinZoneName(e.target.value)}
                      placeholder="مثال: البوابة الشرقية — غرفة المضخات"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تقييم الحالة الميدانية
                    </label>
                    <select
                      value={twinStatus}
                      onChange={(e) => setTwinStatus(e.target.value as any)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                    >
                      <option value="optimal">مستقر ومطابق</option>
                      <option value="attention">ملاحظة تحتاج متابعة</option>
                      <option value="critical">حالة حرجة تتطلب تدخلاً</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ملاحظات الفحص
                    </label>
                    <textarea
                      rows={2}
                      value={twinNotes}
                      onChange={(e) => setTwinNotes(e.target.value)}
                      placeholder="تفاصيل الفحص الميداني..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? "جارٍ التوثيق..." : "حفظ توثيق المنطقة"}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  وضع العرض فقط مفعل لصلاحياتك الحالية في هذه الإضافة.
                </p>
              )}
            </div>
          </div>

          {/* Recent Zone Checks */}
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل فحوصات المناطق الموثقة ({checks.length})
            </div>
            {checks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد فحوصات مناطق مسجلة بعد.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {checks.map((c) => (
                  <div key={c.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {c.zoneName} <span className="text-slate-400 font-normal">· {c.floor}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{c.notes}</div>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {c.checkedByName} · {formatDateTimeAr(c.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 2. VOICE ASSISTANT
    // ------------------------------------------------------------------
    if (addonId === "voice_assistant") {
      const quickCommands = [
        "ملخص اليوم",
        "تقرير الحضور والتأخير",
        "بلاغات الصيانة المفتوحة",
        "حالة الطفايات والسلامة",
        "العهد النشطة",
        "طلبات التوقيع المعلقة",
      ];

      return (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  أصدر أمراً صوتياً أو نصياً باللغة العربية
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  متصل مباشرة بالبيانات التشغيلية الحية لمنظومة رَصِين دون أي رسوم خارجية.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpeakEnabled((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1d4c73] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {speakEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                {speakEnabled ? "النطق الصوتي مفعل" : "النطق الصوتي صامت"}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={toggleVoiceMic}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                  listening
                    ? "bg-rose-600 text-white"
                    : "bg-[#0a2540] hover:bg-[#0e3459] text-white"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {listening ? "جارٍ الاستماع..." : "تحدث الآن"}
              </button>
              <input
                type="text"
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runVoiceQuery(voiceInput);
                }}
                placeholder="اكتب سؤالك أو أمرك التشغيلي هنا..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void runVoiceQuery(voiceInput || "ملخص اليوم")}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                تنفيذ
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void runVoiceQuery(cmd)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#0d2b47] dark:hover:bg-[#143d63] text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          {voiceReply && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  استجابة المساعد الصوتي · التصنيف: {voiceReply.intent || "ملخص"}
                </div>
                {voiceReply.suggestedTab && onNavigate && !previewMode && (
                  <button
                    type="button"
                    onClick={() => onNavigate(voiceReply.suggestedTab as ExecutiveTab)}
                    className="text-xs font-bold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    الانتقال المباشر للقسم المختص
                  </button>
                )}
              </div>
              <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                {voiceReply.answer}
              </p>
              {Array.isArray(voiceReply.highlights) && voiceReply.highlights.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {voiceReply.highlights.map((h: string, i: number) => (
                    <div
                      key={i}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#163a5c] text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums"
                    >
                      {h}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 3. SMART AUTOMATION ENGINE
    // ------------------------------------------------------------------
    if (addonId === "smart_automation") {
      const rules: SmartAutomationRule[] = data.rules || [];
      const logs: SmartAutomationRunLog[] = data.logs || [];

      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                قواعد التشغيل التلقائي ({rules.filter((r) => r.enabled).length} نشطة من {rules.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                فحص فوري للطفايات، التأخير، الصيانة العاجلة، العهد المتأخرة، والبلاغات المفتوحة.
              </p>
            </div>
            {effectiveCan("approve") && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRunAutomation()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                {submitting ? "جارٍ التشغيل..." : "تشغيل المحرك الآن"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                القواعد المعتمدة
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {rules.map((r) => (
                  <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{r.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        الحد التشغيلي: {r.threshold} · آخر مطابقة: {r.lastMatchedCount ?? 0} · آخر تشغيل:{" "}
                        {formatDateTimeAr(r.lastRunAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold ${
                          r.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                        }`}
                      >
                        {r.enabled ? "مفعّلة" : "متوقفة"}
                      </span>
                      {effectiveCan("edit") && (
                        <button
                          type="button"
                          onClick={() => void handleToggleRule(r)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0d2d4a] cursor-pointer"
                        >
                          {r.enabled ? "إيقاف" : "تفعيل"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {effectiveCan("create") && (
              <form
                onSubmit={handleAddAutomationRule}
                className="lg:col-span-4 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3 h-fit"
              >
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0b5345]" />
                  إضافة قاعدة أتمتة جديدة
                </h4>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم القاعدة</label>
                  <input
                    type="text"
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="مثال: تصعيد البلاغات الحرجة"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">المشغّل</label>
                  <select
                    value={ruleTrigger}
                    onChange={(e) => setRuleTrigger(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  >
                    <option value="extinguisher_expiry">طفايات تحتاج فحصاً أو صيانة</option>
                    <option value="repeated_lateness">تكرار التأخير اليومي</option>
                    <option value="urgent_maintenance">طلبات الصيانة العاجلة</option>
                    <option value="overdue_custody">العهد المتأخرة عن الإرجاع</option>
                    <option value="open_incidents">البلاغات والحوادث المفتوحة</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">العتبة</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ruleThreshold}
                      onChange={(e) => setRuleThreshold(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الإجراء</label>
                    <select
                      value={ruleAction}
                      onChange={(e) => setRuleAction(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                    >
                      <option value="notify_managers">تنبيه المدراء</option>
                      <option value="escalate_alert">تصعيد عاجل</option>
                      <option value="log_recommendation">توثيق بالسجل فقط</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2 rounded-lg bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  حفظ القاعدة
                </button>
              </form>
            )}
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل عمليات التشغيل التلقائي ({logs.length})
            </div>
            {logs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لم يتم تشغيل المحرك بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {logs.map((l) => (
                  <div key={l.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{l.ruleName}</div>
                      <div className="text-slate-600 dark:text-slate-300">{l.summary}</div>
                    </div>
                    <div className="text-slate-500 tabular-nums shrink-0">
                      مطابقات: {l.matchedCount} · {l.triggeredByName} · {formatDateTimeAr(l.at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 4. ACCOUNT PROTECTION
    // ------------------------------------------------------------------
    if (addonId === "account_protection") {
      const s = data.summary || {};
      const accounts: any[] = data.accounts || [];
      const actionLogs: AccountSecurityActionLog[] = data.actionLogs || [];

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: "إجمالي الحسابات", value: s.totalAccounts ?? 0 },
              { label: "حسابات نشطة", value: s.activeAccounts ?? 0 },
              { label: "مقيدة / موقوفة", value: s.lockedOrInactive ?? 0 },
              { label: "طلبات استعادة معلقة", value: s.pendingPasswordResets ?? 0 },
              { label: "تنبيهات أمنية مرصودة", value: s.securityAlertsCount ?? 0 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              مراقبة سلامة وحماية الحسابات
            </div>
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-[#06182c] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-bold">المستخدم</th>
                  <th className="px-4 py-2.5 font-bold">الرقم الوظيفي</th>
                  <th className="px-4 py-2.5 font-bold">الفئة</th>
                  <th className="px-4 py-2.5 font-bold">تقييم الحماية</th>
                  <th className="px-4 py-2.5 font-bold">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{acc.name}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{acc.employeeId}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {acc.role === "manager" ? "مدير" : "موظف"}
                    </td>
                    <td className="px-4 py-3 font-bold">
                      <span
                        className={
                          acc.riskLevel === "مقيّد"
                            ? "text-rose-600"
                            : acc.riskLevel === "متابعة"
                            ? "text-amber-600"
                            : "text-emerald-600"
                        }
                      >
                        {acc.riskLevel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {effectiveCan("approve") ? (
                        <div className="flex flex-wrap gap-1.5">
                          {acc.status === "active" ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleSecurityAction(acc.id, "lock_account", "تقييد احترازي من وحدة حماية الحسابات")
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
                            >
                              <Lock className="w-3 h-3" />
                              تقييد
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleSecurityAction(acc.id, "unlock_account", "إعادة تفعيل الحساب بعد التحقق الأمني")
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-bold cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" />
                              فك القيد
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              void handleSecurityAction(acc.id, "mark_verified", "توثيق مراجعة أمان الحساب")
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-[#1e4d75] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            توثيق
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">عرض فقط</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل إجراءات الحماية ({actionLogs.length})
            </div>
            {actionLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد إجراءات حماية مسجلة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {actionLogs.map((l) => (
                  <div key={l.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{l.targetUserName}</span>
                      {" · "}
                      <span className="text-slate-600 dark:text-slate-300">{l.reason}</span>
                    </div>
                    <div className="text-slate-500 tabular-nums shrink-0">
                      بواسطة {l.actorName} · {formatDateTimeAr(l.at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 5. SMART PROFESSIONAL PROFILE
    // ------------------------------------------------------------------
    if (addonId === "smart_profile") {
      const p = data.profile || {};
      const employees: any[] = data.employees || [];

      return (
        <div className="space-y-5">
          {data.canSelectEmployee && employees.length > 0 && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                  استعراض ملف الموظف:
                </label>
                <select
                  value={selectedTargetUserId || p.userId || ""}
                  onChange={(e) => setSelectedTargetUserId(e.target.value)}
                  className="flex-1 max-w-sm px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employeeId})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة الملف
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">{p.name}</h3>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {p.title} · {p.department} · الرقم الوظيفي: <span className="font-mono tabular-nums">{p.employeeId}</span>
              </div>
            </div>
            <div className="text-right md:text-left">
              <div className="text-[11px] font-semibold text-slate-500">التقييم المهني الشهري</div>
              <div className="text-3xl font-black text-[#0b5345] dark:text-cyan-300 tabular-nums">
                {p.evaluation?.finalScore ?? "—"} <span className="text-xs font-bold text-slate-500">/ 100</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "سجلات الحضور", value: p.attendanceTotal ?? 0 },
              { label: "مرات التأخير (دقائق)", value: `${p.lateCount ?? 0} (${p.totalDelayMinutes ?? 0} د)` },
              { label: "متوسط الفرضيات AI", value: p.avgDrillScore !== null && p.avgDrillScore !== undefined ? `${p.avgDrillScore}%` : "—" },
              { label: "العهد النشطة", value: p.activeCustodyCount ?? 0 },
              { label: "الإنجازات الموثقة", value: p.achievementsCount ?? 0 },
              { label: "المخالفات المسجلة", value: p.violationsCount ?? 0 },
              { label: "تدريبات السلامة", value: p.fireTrainingCompleted ?? 0 },
              { label: "الفرضيات المشاركة", value: p.drillsCount ?? 0 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 6. EMPLOYEE DIGITAL ID
    // ------------------------------------------------------------------
    if (addonId === "digital_id") {
      const card = data.card || {};
      const employees: any[] = data.employees || [];

      return (
        <div className="space-y-5">
          {data.canSelectEmployee && employees.length > 0 && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                  بطاقة الهوية الرقمية للموظف:
                </label>
                <select
                  value={selectedTargetUserId || card.userId || ""}
                  onChange={(e) => setSelectedTargetUserId(e.target.value)}
                  className="flex-1 max-w-sm px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employeeId})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة البطاقة
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Official Digital ID Card */}
            <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-[#164269] bg-[#0a2540] text-white">
              <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-cyan-300">{card.organizationName}</div>
                  <div className="text-base font-black">بطاقة الهوية الرقمية الرسمية</div>
                </div>
                <IdCard className="w-7 h-7 text-cyan-300 shrink-0" />
              </div>
              <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                <div className="space-y-2 flex-1">
                  <div className="text-xl font-black">{card.name}</div>
                  <div className="text-xs text-cyan-200 font-bold">{card.title}</div>
                  <div className="pt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <div className="text-white/60 text-[10px]">الرقم الوظيفي</div>
                      <div className="font-mono font-bold tabular-nums">{card.employeeId}</div>
                    </div>
                    <div>
                      <div className="text-white/60 text-[10px]">الإدارة</div>
                      <div className="font-bold">{card.department}</div>
                    </div>
                    <div>
                      <div className="text-white/60 text-[10px]">الوردية</div>
                      <div className="font-bold">{card.shiftName}</div>
                    </div>
                    <div>
                      <div className="text-white/60 text-[10px]">الحالة</div>
                      <div className="font-bold text-emerald-300">{card.status}</div>
                    </div>
                  </div>
                </div>
                {card.verificationCode && (
                  <div className="flex flex-col items-center gap-1.5">
                    <DeterministicQrSvg code={card.verificationCode} />
                    <span className="font-mono text-[10px] tracking-wider text-cyan-200 tabular-nums">
                      {card.verificationCode}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Instant Verification Tool */}
            <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Search className="w-4 h-4 text-[#0b5345]" />
                التحقق الفوري من صلاحية الهوية
              </h4>
              <form onSubmit={handleVerifyDigitalId} className="space-y-2.5">
                <input
                  type="text"
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value)}
                  placeholder="أدخل رمز التحقق (مثال: RSN-...)"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  dir="ltr"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    تحقق من الرمز
                  </button>
                  {card.verificationCode && (
                    <button
                      type="button"
                      onClick={() => setVerifyCodeInput(card.verificationCode)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      نسخ رمز البطاقة
                    </button>
                  )}
                </div>
              </form>
              {verifyResult && (
                <div
                  className={`p-3 rounded-lg border text-xs font-bold ${
                    verifyResult.valid
                      ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                  }`}
                >
                  {verifyResult.message}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 7. CUSTODY MANAGEMENT CENTER
    // ------------------------------------------------------------------
    if (addonId === "custody_center") {
      const s = data.summary || {};
      const items: CustodyAssetRecord[] = data.items || [];
      const employees: any[] = data.employees || [];

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "إجمالي العهد", value: s.total ?? 0 },
              { label: "عهد نشطة مستلمة", value: s.active ?? 0 },
              { label: "بانتظار تأكيد الاستلام", value: s.pendingReceipt ?? 0 },
              { label: "مُرجعة ومُخلاة الطرف", value: s.returned ?? 0 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          {effectiveCan("create") && employees.length > 0 && (
            <form
              onSubmit={handleCreateCustody}
              className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3"
            >
              <h4 className="text-sm font-black text-slate-900 dark:text-white">صرف وتسليم عهدة جديدة</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={custodyItemName}
                  onChange={(e) => setCustodyItemName(e.target.value)}
                  placeholder="اسم العهدة (مثال: جهاز لاسلكي موتورولا)"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <select
                  value={custodyCategory}
                  onChange={(e) => setCustodyCategory(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {["اتصالات", "مركبات", "مفاتيح", "سلامة", "أجهزة ذكية", "زي ومعدات"].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={custodySerial}
                  onChange={(e) => setCustodySerial(e.target.value)}
                  placeholder="الرقم التسلسلي"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <select
                  value={custodyHolderId}
                  onChange={(e) => setCustodyHolderId(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employeeId})
                    </option>
                  ))}
                </select>
                <select
                  value={custodyCondition}
                  onChange={(e) => setCustodyCondition(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {["ممتازة", "جيدة", "تحتاج صيانة", "تالفة"].map((cond) => (
                    <option key={cond} value={cond}>
                      الحالة: {cond}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={custodyReturnDate}
                  onChange={(e) => setCustodyReturnDate(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={custodyNotes}
                  onChange={(e) => setCustodyNotes(e.target.value)}
                  placeholder="ملاحظات التسليم (اختياري)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  صرف العهدة الآن
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل العهد وحركات الاستلام وإخلاء الطرف ({items.length})
            </div>
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد عهد مسجلة حالياً.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {items.map((item) => (
                  <div key={item.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.itemName}{" "}
                        <span className="font-mono text-xs text-slate-500">({item.code})</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        المستلم: {item.holderName} ({item.holderEmployeeId}) · الفئة: {item.category} · التسلسلي:{" "}
                        {item.serialNumber} · الحالة: {item.condition}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        الوضع:{" "}
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {item.status === "pending_receipt"
                            ? "بانتظار تأكيد الاستلام"
                            : item.status === "active"
                            ? "نشطة بعهدة الموظف"
                            : item.status === "returned"
                            ? "تم الإرجاع وإخلاء الطرف"
                            : "محولة للصيانة"}
                        </span>
                        {item.receiptSignatureHash ? ` · ختم الاستلام: ${item.receiptSignatureHash}` : ""}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      {item.status === "pending_receipt" && effectiveCan("sign") && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleCustodyStatus(item.id, "active", "تأكيد استلام العهدة بالحالة الموضحة")}
                          className="px-3 py-1.5 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
                        >
                          تأكيد الاستلام الإلكتروني
                        </button>
                      )}
                      {item.status !== "returned" && effectiveCan("edit") && (
                        <>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleCustodyStatus(item.id, "returned", "إرجاع وإخلاء طرف معتمد")}
                            className="px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                          >
                            إرجاع وإخلاء طرف
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleCustodyStatus(item.id, "maintenance", "تحويل للصيانة")}
                            className="px-3 py-1.5 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
                          >
                            تحويل للصيانة
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 8. BUILDING EFFICIENCY MONITOR
    // ------------------------------------------------------------------
    if (addonId === "building_efficiency") {
      const breakdown: any[] = data.breakdown || [];
      const readings: BuildingEfficiencyReading[] = data.readings || [];

      return (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                مؤشر الجاهزية والكفاءة التشغيلية الكلي للمبنى
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                التصنيف الحالي: {data.grade || "ممتاز"}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                محسوب آلياً من بيانات الصيانة، الطفايات، معدات السلامة، المخاطر، وقراءات الطاقة الفعلية.
              </p>
            </div>
            <div className="text-4xl font-black text-[#0b5345] dark:text-cyan-300 tabular-nums">
              {data.overallScore ?? 95}%
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3.5">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">كفاءة أنظمة المبنى التفصيلية</h4>
              {breakdown.map((b) => (
                <div key={b.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{b.label}</span>
                    <span className="font-mono font-black tabular-nums text-slate-900 dark:text-white">
                      {b.score}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#06182c] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        b.score >= 85 ? "bg-emerald-600" : b.score >= 70 ? "bg-amber-500" : "bg-rose-600"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, b.score))}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{b.detail}</div>
                </div>
              ))}
            </div>

            {effectiveCan("create") && (
              <form
                onSubmit={handleAddEfficiencyReading}
                className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3 h-fit"
              >
                <h4 className="text-sm font-black text-slate-900 dark:text-white">تسجيل قراءة كفاءة وطاقة</h4>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">المنطقة</label>
                  <input
                    type="text"
                    required
                    value={effZone}
                    onChange={(e) => setEffZone(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">النظام</label>
                  <select
                    value={effSystem}
                    onChange={(e) => setEffSystem(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  >
                    {[
                      "التكييف والتهوية",
                      "الإضاءة والطاقة",
                      "أنظمة الإطفاء والإنذار",
                      "المياه والمرافق",
                      "الأمن والمراقبة",
                    ].map((sys) => (
                      <option key={sys} value={sys}>
                        {sys}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نسبة الكفاءة: <span className="font-mono tabular-nums">{effPercent}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={effPercent}
                    onChange={(e) => setEffPercent(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <textarea
                  rows={2}
                  value={effNotes}
                  onChange={(e) => setEffNotes(e.target.value)}
                  placeholder="ملاحظات القراءة..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  حفظ قراءة الكفاءة
                </button>
              </form>
            )}
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل قراءات الكفاءة الموثقة ({readings.length})
            </div>
            {readings.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد قراءات يدوية مسجلة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {readings.map((r) => (
                  <div key={r.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {r.systemType} · {r.zone}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{r.notes}</div>
                    </div>
                    <div className="tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                      <span className="font-black text-[#0b5345] dark:text-cyan-300">{r.efficiencyPercent}%</span> ({r.energyStatus}) ·{" "}
                      {r.recordedByName} · {formatDateTimeAr(r.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 9. ELECTRONIC SIGNATURE & APPROVAL CENTER
    // ------------------------------------------------------------------
    if (addonId === "esignature_center") {
      const s = data.summary || {};
      const requests: ESignatureRequestRecord[] = data.requests || [];
      const signers: any[] = data.signers || [];
      const filtered =
        esigFilter === "all" ? requests : requests.filter((r) => r.status === esigFilter);

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "إجمالي المستندات", value: s.total ?? 0 },
              { label: "بانتظار التوقيع", value: s.pending ?? 0 },
              { label: "موقّعة ومعتمدة", value: s.signed ?? 0 },
              { label: "مرفوضة", value: s.rejected ?? 0 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          {effectiveCan("create") && signers.length > 0 && (
            <form
              onSubmit={handleCreateESignature}
              className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3"
            >
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                إنشاء وإرسال طلب توقيع واعتماد إلكتروني
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={esigTitle}
                  onChange={(e) => setEsigTitle(e.target.value)}
                  placeholder="عنوان المستند الرسمي"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <select
                  value={esigDocType}
                  onChange={(e) => setEsigDocType(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {["تعميم رسمي", "محضر استلام عهدة", "اعتماد صيانة", "قرار إداري", "تسليم وردية"].map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
                <select
                  value={esigSignerId}
                  onChange={(e) => setEsigSignerId(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  {signers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.employeeId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={esigSummary}
                  onChange={(e) => setEsigSummary(e.target.value)}
                  placeholder="ملخص المستند المطلوب اعتماده..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  إرسال للتوقيع
                </button>
              </div>
            </form>
          )}

          {/* Active Interactive Signing Modal/Card */}
          {activeSignReq && (
            <div className="bg-white dark:bg-[#081d33] border-2 border-[#0b5345] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-slate-500">{activeSignReq.referenceCode}</div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">{activeSignReq.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{activeSignReq.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSignReq(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>

              <SignatureCanvasPad onChange={setSignatureDataUrl} />

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظة الاعتماد أو سبب الرفض
                </label>
                <input
                  type="text"
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="أضف ملاحظة رسمية..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSignDocument(activeSignReq.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  توقيع واعتماد إلكتروني
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRejectDocument(activeSignReq.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-400 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  رفض المستند
                </button>
              </div>
            </div>
          )}

          {/* Filter & Documents List */}
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                سجل التواقيع والاعتمادات ({filtered.length})
              </span>
              <div className="flex gap-1.5 text-xs">
                {(
                  [
                    { id: "all", label: "الكل" },
                    { id: "pending", label: "معلقة" },
                    { id: "signed", label: "معتمدة" },
                    { id: "rejected", label: "مرفوضة" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEsigFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      esigFilter === tab.id
                        ? "bg-[#0a2540] text-white"
                        : "bg-slate-100 dark:bg-[#0c2842] text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد طلبات توقيع في هذا التصنيف.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {filtered.map((req) => (
                  <div key={req.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {req.title}{" "}
                        <span className="font-mono text-xs text-slate-500">({req.referenceCode})</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {req.documentType} · الموقّع: {req.signerName} ({req.signerEmployeeId}) · أرسله:{" "}
                        {req.requestedByName}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        الحالة:{" "}
                        <span
                          className={
                            req.status === "signed"
                              ? "text-emerald-600 font-bold"
                              : req.status === "rejected"
                              ? "text-rose-600 font-bold"
                              : "text-amber-600 font-bold"
                          }
                        >
                          {req.status === "signed"
                            ? "موقّع ومعتمد إلكترونياً"
                            : req.status === "rejected"
                            ? "مرفوض"
                            : "بانتظار التوقيع"}
                        </span>
                        {req.signatureSealHash ? ` · الختم الرقمي: ${req.signatureSealHash}` : ""}
                        {req.signedAt ? ` · ${formatDateTimeAr(req.signedAt)}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {req.signatureDataUrl && (
                        <img
                          src={req.signatureDataUrl}
                          alt="التوقيع الإلكتروني"
                          className="h-12 w-28 object-contain bg-white border border-slate-200 rounded-md p-1"
                        />
                      )}
                      {req.status === "pending" && effectiveCan("sign") && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSignReq(req);
                            setSignatureDataUrl(null);
                            setDecisionNote("");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          توقيع واعتماد
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div dir="rtl" className={previewMode ? "space-y-4" : "p-4 sm:p-6 max-w-6xl mx-auto space-y-5"}>
      {/* Clean Header */}
      {!previewMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-lg border border-slate-200 dark:border-[#1c4a73] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0e2e4d] cursor-pointer"
                aria-label="رجوع"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">{title}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                وحدة معتمدة ضمن منظومة رَصِين · متصلة بالبيانات التشغيلية الحية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadModuleData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1c4a73] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0e2e4d] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>
      )}

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold ${
            notice.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {renderModuleBody()}
    </div>
  );
};
