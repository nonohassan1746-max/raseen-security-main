import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileCode2,
  FlaskConical,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  DevCenterAction,
  DevCenterModuleId,
  DevCenterProposal,
  DevCenterQaRun,
  DevCenterReleaseSnapshot,
} from "../../types";
import { extractApiErrorMessage, safeReadJson } from "../../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../../utils/syncBus";
import { DEV_CENTER_TITLES, getDevCenterModuleIcon } from "./devCenterIcons";
import { DevCenterExtendedModules, isExtendedDevCenterModule } from "./DevCenterExtendedModules";

interface DevCenterWorkspaceProps {
  moduleId: DevCenterModuleId;
  onBack?: () => void;
  previewMode?: boolean;
  previewOrgId?: string;
  previewRole?: "owner" | "manager" | "employee";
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

const PROPOSAL_STATUS_LABELS: Record<DevCenterProposal["status"], string> = {
  draft: "مسودة معزولة",
  sandbox_tested: "اجتاز اختبار البيئة المعزولة",
  pending_owner_approval: "بانتظار موافقة المالك",
  approved_published: "معتمد ومنشور",
  rejected: "مرفوض",
  rolled_back: "تم التراجع عنه",
};

export const DevCenterWorkspace: React.FC<DevCenterWorkspaceProps> = ({
  moduleId,
  onBack,
  previewMode = false,
  previewOrgId,
  previewRole,
}) => {
  const Icon = getDevCenterModuleIcon(moduleId);
  const title = DEV_CENTER_TITLES[moduleId];

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actions, setActions] = useState<DevCenterAction[]>(["view"]);
  const [data, setData] = useState<any>(null);

  // Module 1: Code Explorer
  const [fileFilter, setFileFilter] = useState("");
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [fileContent, setFileContent] = useState<{
    path: string;
    totalLines: number;
    startLine: number;
    endLine: number;
    content: string;
  } | null>(null);
  const [codeQuery, setCodeQuery] = useState("");
  const [searchHits, setSearchHits] = useState<any[]>([]);

  // Module 2: AI Architect
  const [archPrompt, setArchPrompt] = useState(
    "إضافة لوحة متابعة زمن استجابة البلاغات الميدانية وربطها بتنبيهات المدراء"
  );
  const [archPlan, setArchPlan] = useState<any>(null);

  // Module 3: Staging Sandbox Proposal Form
  const [propTitle, setPropTitle] = useState("");
  const [propArea, setPropArea] = useState<DevCenterProposal["targetArea"]>("ui_enhancement");
  const [propFile, setPropFile] = useState("");
  const [propDesc, setPropDesc] = useState("");
  const [propPayload, setPropPayload] = useState(
    '{\n  "feature": "تحسين واجهة متابعة الأداء",\n  "preserveExisting": true\n}'
  );
  const [previewProposal, setPreviewProposal] = useState<DevCenterProposal | null>(null);

  // Module 5: Compatibility QA
  const [qaSuite, setQaSuite] = useState<DevCenterQaRun["suite"]>("full_compatibility");

  // Module 9: API Workbench
  const [apiFilter, setApiFilter] = useState("");
  const [probePath, setProbePath] = useState("/api/health");
  const [probeResult, setProbeResult] = useState<any>(null);

  // Module 11: Audit filter
  const [auditSearch, setAuditSearch] = useState("");

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const orgQuery = useMemo(() => {
    if (previewMode && previewOrgId) return `?orgId=${encodeURIComponent(previewOrgId)}`;
    return "";
  }, [previewMode, previewOrgId]);

  const effectiveCan = useCallback(
    (action: DevCenterAction) => {
      if (previewMode && previewRole === "employee") return action === "view";
      if (previewMode && previewRole === "manager") {
        return action !== "approve_publish" && action !== "rollback" && action !== "manage_backups" && actions.includes(action);
      }
      return actions.includes(action);
    },
    [actions, previewMode, previewRole]
  );

  const loadModule = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (moduleId === "ai_architect") {
        const res = await fetch(`/api/dev-center/architect/analyze${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: archPrompt || "دراسة تطوير وحدة جديدة في رَصِين",
            orgId: previewMode ? previewOrgId : undefined,
          }),
        });
        const payload = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, payload, "تعذر تشغيل المهندس المعماري."));
        setActions(Array.isArray(payload.actions) ? payload.actions : ["view"]);
        setArchPlan(payload.plan);
        setData(payload);
        return;
      }

      const routeMap: Record<Exclude<DevCenterModuleId, "ai_architect">, string> = {
        code_explorer: "/api/dev-center/code/files",
        staging_sandbox: "/api/dev-center/proposals",
        release_governance: "/api/dev-center/releases",
        compatibility_qa: "/api/dev-center/qa",
        db_backup_guardian: "/api/dev-center/db-health",
        perf_error_monitor: "/api/dev-center/telemetry",
        security_secrets_vault: "/api/dev-center/security-audit",
        api_workbench: "/api/dev-center/api-catalog",
        module_registry: "/api/dev-center/module-registry",
        audit_changelog_hub: "/api/dev-center/audit-hub",
        smart_command_center: "/api/dev-center/commands",
        nocode_builder: "/api/dev-center/nocode",
        visual_assistant: "/api/dev-center/visual-assistant",
        safe_experiment_lab: "/api/dev-center/experiments",
        predictive_maintenance: "/api/dev-center/predictive-maintenance",
      };

      const res = await fetch(`${routeMap[moduleId]}${orgQuery}`, { cache: "no-store" });
      const payload = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, payload, "تعذر تحميل بيانات الوحدة البرمجية."));
      setActions(Array.isArray(payload.actions) ? payload.actions : ["view"]);
      setData(payload);
    } catch (err: any) {
      setError(err?.message || "تعذر تحميل الوحدة.");
    } finally {
      setLoading(false);
    }
  }, [moduleId, orgQuery, previewMode, previewOrgId, archPrompt]);

  useEffect(() => {
    setData(null);
    setError(null);
    setFileContent(null);
    setSearchHits([]);
    setProbeResult(null);
    setPreviewProposal(null);
    void loadModule();
  }, [moduleId, previewOrgId]);

  useSyncRefresh(["dev_center"], () => {
    if (!previewMode && moduleId !== "ai_architect") void loadModule();
  });

  // --- Handlers ---
  const openSourceFile = async (relPath: string, startLine = 1) => {
    try {
      setBusy(true);
      setSelectedFile(relPath);
      const q = new URLSearchParams({ path: relPath, startLine: String(startLine), maxLines: "160" });
      if (previewMode && previewOrgId) q.set("orgId", previewOrgId);
      const res = await fetch(`/api/dev-center/code/file?${q.toString()}`, { cache: "no-store" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر قراءة الملف."));
      setFileContent(out);
    } catch (err: any) {
      showToast("error", err?.message || "فشل فتح الملف.");
    } finally {
      setBusy(false);
    }
  };

  const runCodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (codeQuery.trim().length < 2) return;
    try {
      setBusy(true);
      const q = new URLSearchParams({ q: codeQuery.trim() });
      if (previewMode && previewOrgId) q.set("orgId", previewOrgId);
      const res = await fetch(`/api/dev-center/code/search?${q.toString()}`, { cache: "no-store" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر البحث في الشيفرة."));
      setSearchHits(out.hits || []);
    } catch (err: any) {
      showToast("error", err?.message || "فشل البحث.");
    } finally {
      setBusy(false);
    }
  };

  const runArchitectAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await fetch(`/api/dev-center/architect/analyze${orgQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: archPrompt, orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر التحليل الهندسي."));
      setArchPlan(out.plan);
      showToast("success", "تم إعداد المخطط الهندسي ودراسة التكلفة بنجاح.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل التحليل.");
    } finally {
      setBusy(false);
    }
  };

  const savePlanToSandbox = async () => {
    if (!archPlan) return;
    try {
      setBusy(true);
      const res = await fetch("/api/dev-center/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          title: archPlan.title,
          targetArea: "api_blueprint",
          description: archPlan.summary,
          proposedPayload: archPlan.generatedPayloadDraft,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر حفظ الخطة في بيئة الاختبار."));
      showToast("success", out.message || "تم حفظ الخطة في بيئة الاختبار المعزولة.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ الخطة.");
    } finally {
      setBusy(false);
    }
  };

  const createProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propTitle.trim() || !propPayload.trim()) return;
    try {
      setBusy(true);
      const res = await fetch("/api/dev-center/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: previewMode ? previewOrgId : undefined,
          title: propTitle.trim(),
          targetArea: propArea,
          targetFilePath: propFile.trim() || null,
          description: propDesc.trim(),
          proposedPayload: propPayload,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر إنشاء المقترح."));
      setPropTitle("");
      setPropDesc("");
      setPropFile("");
      showToast("success", out.message || "تم حفظ المقترح في البيئة المعزولة.");
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إنشاء المقترح.");
    } finally {
      setBusy(false);
    }
  };

  const testProposalInSandbox = async (id: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/dev-center/proposals/${id}/test-sandbox`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر اختبار المقترح."));
      showToast(out.proposal?.sandboxPassed ? "success" : "error", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل الاختبار المعزول.");
    } finally {
      setBusy(false);
    }
  };

  const requestOwnerApproval = async (id: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/dev-center/proposals/${id}/request-approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر رفع طلب الموافقة."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل رفع طلب الموافقة.");
    } finally {
      setBusy(false);
    }
  };

  const ownerApproveProposal = async (id: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/dev-center/proposals/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "اعتماد ونشر رسمي بعد اجتياز الفحص المعزول" }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر اعتماد المقترح."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل الاعتماد والنشر.");
    } finally {
      setBusy(false);
    }
  };

  const ownerRejectProposal = async (id: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/dev-center/proposals/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "مرفوض للمراجعة الإضافية" }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر رفض المقترح."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل الرفض.");
    } finally {
      setBusy(false);
    }
  };

  const ownerRollbackRelease = async (id: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/dev-center/releases/${id}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "تراجع احترازي من مركز المالك" }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تنفيذ التراجع."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل التراجع.");
    } finally {
      setBusy(false);
    }
  };

  const runQaSuite = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/dev-center/qa/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suite: qaSuite, orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل تشغيل اختبارات التوافق."));
      showToast(out.run?.passed ? "success" : "error", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تشغيل اختبارات التوافق.");
    } finally {
      setBusy(false);
    }
  };

  const createVerifiedBackup = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/dev-center/backups/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر إنشاء النسخة الاحتياطية."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إنشاء النسخة الاحتياطية.");
    } finally {
      setBusy(false);
    }
  };

  const restoreVerifiedBackup = async (fileName: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/dev-center/backups/${encodeURIComponent(fileName)}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر استعادة النسخة الاحتياطية."));
      showToast("success", out.message);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل الاستعادة.");
    } finally {
      setBusy(false);
    }
  };

  const runApiProbe = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/dev-center/api-probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: probePath, orgId: previewMode ? previewOrgId : undefined }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر فحص المسار."));
      setProbeResult(out);
    } catch (err: any) {
      showToast("error", err?.message || "فشل الفحص.");
    } finally {
      setBusy(false);
    }
  };

  const renderContent = () => {
    if (loading && !data) {
      return (
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-10 text-center text-sm text-slate-500">
          جارٍ تحميل وحدة «{title}»...
        </div>
      );
    }

    if (error) {
      return (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-6 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
          <div className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</div>
          <button
            type="button"
            onClick={() => void loadModule()}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }

    if (!data) return null;

    // ------------------------------------------------------------------
    // 1. CODE EXPLORER (READ-ONLY SAFE INSPECTION)
    // ------------------------------------------------------------------
    if (moduleId === "code_explorer") {
      const files: any[] = data.files || [];
      const filteredFiles = fileFilter.trim()
        ? files.filter((f) => f.path.toLowerCase().includes(fileFilter.trim().toLowerCase()))
        : files;

      return (
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] rounded-xl px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {data.protectionNotice} · إجمالي الملفات المصرّح بقراءتها:{" "}
            <span className="font-mono font-black tabular-nums">{data.totalFiles}</span>
          </div>

          <form onSubmit={runCodeSearch} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={codeQuery}
              onChange={(e) => setCodeQuery(e.target.value)}
              placeholder="بحث حي داخل الشيفرة البرمجية (مثال: attendancePolicy أو /api/addons)..."
              className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#081d33] text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0a2540] text-white text-xs font-bold cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              بحث في الشيفرة
            </button>
          </form>

          {searchHits.length > 0 && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#184468] text-xs font-black text-slate-900 dark:text-white">
                نتائج البحث ({searchHits.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] max-h-52 overflow-y-auto">
                {searchHits.map((h, i) => (
                  <button
                    key={`${h.file}-${h.line}-${i}`}
                    type="button"
                    onClick={() => void openSourceFile(h.file, Math.max(1, h.line - 15))}
                    className="w-full text-right px-4 py-2 hover:bg-slate-50 dark:hover:bg-[#0d2d4a] text-xs cursor-pointer"
                  >
                    <div className="font-mono font-bold text-cyan-700 dark:text-cyan-300" dir="ltr">
                      {h.file}:{h.line}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate" dir="ltr">
                      {h.snippet}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden flex flex-col max-h-[520px]">
              <div className="p-3 border-b border-slate-200 dark:border-[#184468]">
                <input
                  type="text"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  placeholder="تصفية الملفات..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-slate-50 dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
              </div>
              <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-[#12314e]">
                {filteredFiles.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => void openSourceFile(f.path, 1)}
                    className={`w-full text-left px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 cursor-pointer ${
                      selectedFile === f.path
                        ? "bg-cyan-50 dark:bg-[#0e3456] text-cyan-900 dark:text-cyan-200 font-bold"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0a2540]"
                    }`}
                    dir="ltr"
                  >
                    <span className="truncate">{f.path}</span>
                    <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                      {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden flex flex-col max-h-[520px]">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#184468] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                  {fileContent ? `${fileContent.path} (${fileContent.startLine}-${fileContent.endLine} / ${fileContent.totalLines})` : "اختر ملفاً للاستعراض الآمن"}
                </span>
                {fileContent && fileContent.endLine < fileContent.totalLines && (
                  <button
                    type="button"
                    onClick={() => void openSourceFile(fileContent.path, fileContent.endLine + 1)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-[#1e4d75] text-xs font-bold cursor-pointer"
                  >
                    التالي (+160 سطر)
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-auto p-3 bg-[#071422] text-slate-100 font-mono text-[11px] leading-relaxed" dir="ltr">
                {fileContent ? (
                  <pre className="whitespace-pre">
                    {fileContent.content.split("\n").map((line, idx) => (
                      <div key={idx} className="flex gap-3">
                        <span className="text-slate-500 select-none w-10 text-right shrink-0 tabular-nums">
                          {fileContent.startLine + idx}
                        </span>
                        <span>{line}</span>
                      </div>
                    ))}
                  </pre>
                ) : (
                  <div className="p-8 text-center text-slate-400 font-sans" dir="rtl">
                    اختر أي ملف من القائمة الجانبية لاستعراض الشيفرة الحقيقية للمشروع للقراءة فقط.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 2. AI ARCHITECT & TECHNICAL FEASIBILITY ANALYZER
    // ------------------------------------------------------------------
    if (moduleId === "ai_architect") {
      return (
        <div className="space-y-4">
          <form
            onSubmit={runArchitectAnalyze}
            className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3"
          >
            <label className="block text-xs font-black text-slate-900 dark:text-white">
              صف الميزة أو التطوير المطلوب تحليله هندسياً ومالياً:
            </label>
            <textarea
              rows={3}
              value={archPrompt}
              onChange={(e) => setArchPrompt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                تحليل هندسي ودراسة تكلفة فورية
              </button>
              {archPlan && effectiveCan("propose") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void savePlanToSandbox()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0a2540] text-white text-xs font-bold cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  إرسال الخطة إلى بيئة الاختبار المعزولة
                </button>
              )}
            </div>
          </form>

          {archPlan && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-2">
                <div className="text-xs font-bold text-slate-500">
                  تقييم المخاطر: <span className="text-emerald-600 font-black">{archPlan.estimatedRisk}</span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">{archPlan.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{archPlan.summary}</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-2">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">الملفات والهيكل المقترح</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pr-4">
                    {(archPlan.recommendedFiles || []).map((f: string, idx: number) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-2">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">قائمة الحماية والاستقرار الإلزامية</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pr-4">
                    {(archPlan.safetyChecklist || []).map((c: string, idx: number) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                  تحليل التكلفة والاعتماديات الخارجية
                </div>
                <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                  {(archPlan.externalDependencies || []).map((dep: any, idx: number) => (
                    <div key={idx} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">{dep.item}</div>
                      <div className="text-slate-600 dark:text-slate-300 shrink-0">
                        {dep.status} · <span className="font-bold text-[#0b5345] dark:text-cyan-300">{dep.costEstimate}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 3. ISOLATED STAGING SANDBOX
    // ------------------------------------------------------------------
    if (moduleId === "staging_sandbox") {
      const proposals: DevCenterProposal[] = data.proposals || [];

      return (
        <div className="space-y-5">
          {effectiveCan("propose") && (
            <form
              onSubmit={createProposal}
              className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3"
            >
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                إنشاء مقترح تعديل معزول (لا يمس ملفات الإنتاج)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={propTitle}
                  onChange={(e) => setPropTitle(e.target.value)}
                  placeholder="عنوان التحديث المقترح"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                />
                <select
                  value={propArea}
                  onChange={(e) => setPropArea(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  <option value="ui_enhancement">تحسين واجهة وتجربة مستخدم</option>
                  <option value="feature_flag">تعديل صلاحية / ميزة</option>
                  <option value="api_blueprint">مخطط واجهة API جديدة</option>
                  <option value="addon_policy">تطوير وحدة أو إضافة</option>
                  <option value="security_hardening">تحسين أمني واستقرار</option>
                  <option value="code_review">مراجعة شيفرة برمجية</option>
                </select>
                <input
                  type="text"
                  value={propFile}
                  onChange={(e) => setPropFile(e.target.value)}
                  placeholder="المسار المستهدف اختيارياً (مثال: src/App.tsx)"
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  dir="ltr"
                />
              </div>
              <input
                type="text"
                value={propDesc}
                onChange={(e) => setPropDesc(e.target.value)}
                placeholder="وصف مختصر لهدف التعديل وأثره المتوقع..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
              />
              <textarea
                rows={4}
                required
                value={propPayload}
                onChange={(e) => setPropPayload(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-slate-50 dark:bg-[#06182c] text-slate-900 dark:text-white"
                dir="ltr"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer"
              >
                حفظ المسودة في بيئة الاختبار المعزولة
              </button>
            </form>
          )}

          {previewProposal && (
            <div className="bg-white dark:bg-[#081d33] border-2 border-cyan-600 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  معاينة قبل النشر — {previewProposal.code}: {previewProposal.title}
                </h4>
                <button
                  type="button"
                  onClick={() => setPreviewProposal(null)}
                  className="text-xs font-bold text-slate-500 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{previewProposal.description}</p>
              <pre
                className="p-3 rounded-lg bg-[#071422] text-cyan-100 text-[11px] font-mono overflow-x-auto"
                dir="ltr"
              >
                {previewProposal.proposedPayload}
              </pre>
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              مقترحات بيئة الاختبار المعزولة ({proposals.length})
            </div>
            {proposals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد مقترحات معزولة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {proposals.map((p) => (
                  <div key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {p.title} <span className="font-mono text-xs text-slate-500">({p.code})</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        الحالة: <span className="font-bold text-slate-900 dark:text-white">{PROPOSAL_STATUS_LABELS[p.status]}</span>
                        {" · "}بواسطة {p.createdByName} · {formatDateTimeAr(p.createdAt)}
                      </div>
                      {p.sandboxReport && (
                        <div className={`text-xs font-semibold ${p.sandboxPassed ? "text-emerald-600" : "text-rose-600"}`}>
                          {p.sandboxReport}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewProposal(p)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold cursor-pointer"
                      >
                        معاينة
                      </button>
                      {effectiveCan("test") && (p.status === "draft" || p.status === "sandbox_tested") && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void testProposalInSandbox(p.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0a2540] text-white text-xs font-bold cursor-pointer"
                        >
                          اختبار معزول
                        </button>
                      )}
                      {effectiveCan("request_approval") && p.sandboxPassed && p.status === "sandbox_tested" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void requestOwnerApproval(p.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
                        >
                          طلب موافقة المالك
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

    // ------------------------------------------------------------------
    // 4. RELEASE GOVERNANCE (OWNER APPROVAL & INSTANT ROLLBACK)
    // ------------------------------------------------------------------
    if (moduleId === "release_governance") {
      const pending: DevCenterProposal[] = data.pendingApprovals || [];
      const releases: DevCenterReleaseSnapshot[] = data.releases || [];
      const canApprove = Boolean(data.isOwner) && (!previewMode || previewRole === "owner");

      return (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              طلبات النشر بانتظار موافقة المالك ({pending.length})
            </div>
            {pending.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                لا توجد طلبات نشر معلّقة حالياً. أي تعديل يجتاز البيئة المعزولة ويُرفع للاعتماد يظهر هنا.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {pending.map((p) => (
                  <div key={p.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {p.title} <span className="font-mono text-xs text-slate-500">({p.code})</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        رفعه: {p.createdByName} · {p.sandboxReport}
                      </div>
                    </div>
                    {canApprove ? (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void ownerApproveProposal(p.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          اعتماد ونشر رسمي
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void ownerRejectProposal(p.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-400 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          رفض
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-amber-600">بانتظار قرار المالك فقط</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              سجل الإصدارات المنشورة ونقاط التراجع الآلي ({releases.length})
            </div>
            {releases.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لم يتم اعتماد إصدارات جديدة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {releases.map((rel) => (
                  <div key={rel.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {rel.version} — {rel.title}{" "}
                        <span className="font-mono text-xs text-slate-500">({rel.proposalCode})</span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        الحالة:{" "}
                        <span
                          className={
                            rel.status === "active"
                              ? "text-emerald-600 font-bold"
                              : rel.status === "rolled_back"
                              ? "text-rose-600 font-bold"
                              : "text-slate-500 font-bold"
                          }
                        >
                          {rel.status === "active" ? "نشط حالياً" : rel.status === "rolled_back" ? "تم التراجع عنه" : "سابق"}
                        </span>
                        {" · "}بصمة اللقطة: <span className="font-mono">{rel.checksumSha256}</span> · {formatDateTimeAr(rel.publishedAt)}
                      </div>
                    </div>
                    {canApprove && rel.status !== "rolled_back" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void ownerRollbackRelease(rel.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-bold cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        تراجع فوري (Rollback)
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 5. COMPATIBILITY QA RUNNER
    // ------------------------------------------------------------------
    if (moduleId === "compatibility_qa") {
      const runs: DevCenterQaRun[] = data.runs || [];

      return (
        <div className="space-y-5">
          {effectiveCan("test") && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">نطاق الفحص:</label>
                <select
                  value={qaSuite}
                  onChange={(e) => setQaSuite(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                >
                  <option value="full_compatibility">فحص التوافق الشامل (TypeScript + البيانات + API)</option>
                  <option value="typecheck">فحص مترجم TypeScript فقط</option>
                  <option value="db_integrity">فحص سلامة قاعدة البيانات</option>
                  <option value="api_health">فحص توافر مسارات API</option>
                </select>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runQaSuite()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                {busy ? "جارٍ تشغيل الفحص الحقيقي..." : "تشغيل اختبار التوافق الآن"}
              </button>
            </div>
          )}

          <div className="space-y-3">
            {runs.length === 0 ? (
              <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-8 text-center text-xs text-slate-500">
                اضغط «تشغيل اختبار التوافق الآن» لتنفيذ فحص حقيقي للأنواع وسلامة البيانات ومسارات API.
              </div>
            ) : (
              runs.map((run) => (
                <div
                  key={run.id}
                  className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-black text-slate-900 dark:text-white">
                      {run.passed ? "اجتياز كامل" : "توجد ملاحظات"} · النتيجة{" "}
                      <span className="font-mono tabular-nums text-[#0b5345] dark:text-cyan-300">{run.score}%</span>
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      المدة: {run.durationMs}ms · {run.triggeredByName} · {formatDateTimeAr(run.at)}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-[#15395b] border-t border-slate-100 dark:border-[#15395b]">
                    {run.checks.map((chk, idx) => (
                      <div key={idx} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div>
                          <span className={chk.passed ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                            {chk.passed ? "مطابق" : "تنبيه"}
                          </span>
                          {" · "}
                          <span className="font-bold text-slate-900 dark:text-white">{chk.name}</span>
                          <div className="text-slate-600 dark:text-slate-300 mt-0.5">{chk.detail}</div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">{chk.durationMs}ms</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 6. DATABASE & BACKUP GUARDIAN
    // ------------------------------------------------------------------
    if (moduleId === "db_backup_guardian") {
      const collections: any[] = data.collections || [];
      const backups: any[] = data.backups || [];
      const canManageBackups = Boolean(data.isOwner) && (!previewMode || previewRole === "owner");

      return (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-500">الحجم الحالي لقاعدة البيانات الحية</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
                {data.dbSizeKb} KB
              </div>
            </div>
            {canManageBackups && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void createVerifiedBackup()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer"
              >
                <Database className="w-4 h-4" />
                إنشاء نسخة احتياطية مشفّرة (SHA-256) الآن
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {collections.map((c) => (
              <div
                key={c.key}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{c.label}</div>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{c.count}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
              النسخ الاحتياطية المحفوظة على الخادم ({backups.length})
            </div>
            {backups.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد نسخ احتياطية محفوظة بعد.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b]">
                {backups.map((b) => (
                  <div key={b.fileName} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                        {b.fileName}
                      </div>
                      <div className="text-slate-500 tabular-nums">
                        الحجم: {b.sizeKb} KB · {formatDateTimeAr(b.createdAt)}
                      </div>
                    </div>
                    {canManageBackups && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void restoreVerifiedBackup(b.fileName)}
                        className="px-3 py-1.5 rounded-lg border border-amber-500 text-amber-700 dark:text-amber-300 font-bold cursor-pointer shrink-0"
                      >
                        استعادة آمنة
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 7. LIVE ERROR & PERFORMANCE MONITOR
    // ------------------------------------------------------------------
    if (moduleId === "perf_error_monitor") {
      const t = data.telemetry || {};
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "مدة التشغيل (ثانية)", value: t.uptimeSeconds ?? 0 },
              { label: "الذاكرة المستخدمة (RSS)", value: `${t.memoryRssMb ?? 0} MB` },
              { label: "متوسط زمن الاستجابة", value: `${t.avgLatencyMs ?? 0} ms` },
              { label: "زمن P95", value: `${t.p95LatencyMs ?? 0} ms` },
              { label: "إجمالي الطلبات المسجلة", value: t.totalRequests ?? 0 },
              { label: "أخطاء 4xx", value: t.error4xx ?? 0 },
              { label: "أخطاء خادم 5xx", value: t.error5xx ?? 0 },
              { label: "حمل المعالج (1m)", value: t.cpuLoad1m ?? 0 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1">
                  {k.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                أبطأ المسارات المرصودة
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] text-xs">
                {(t.slowestRoutes || []).map((r: any) => (
                  <div key={r.route} className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate" dir="ltr">
                      {r.route}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                      avg {r.avgMs}ms · max {r.maxMs}ms · ({r.count})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                سجل الأخطاء والتنبيهات البرمجية الحية ({(t.recentErrors || []).length})
              </div>
              {(t.recentErrors || []).length === 0 ? (
                <div className="p-6 text-center text-xs text-emerald-600 font-bold">
                  لا توجد أخطاء خادم أو أخطاء طلبات مرصودة حالياً.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#15395b] max-h-64 overflow-y-auto text-xs">
                  {(t.recentErrors || []).map((err: any) => (
                    <div key={err.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-rose-600 truncate" dir="ltr">
                          {err.statusCode} {err.method} {err.path}
                        </div>
                        <div className="text-slate-500 text-[11px]">{err.message}</div>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeAr(err.at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 8. SECURITY & SECRETS VAULT
    // ------------------------------------------------------------------
    if (moduleId === "security_secrets_vault") {
      const audit = data.audit || {};
      return (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-slate-500">درجة جاهزية الحماية ومفاتيح API</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                تم فحص {audit.scannedFilesCount ?? 0} ملفاً برمجياً دون كشف أي مفاتيح سرية.
              </div>
            </div>
            <div className="text-3xl font-black text-emerald-600 font-mono tabular-nums">
              {audit.securityScore ?? 100}%
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                حالة مفاتيح API ومتغيرات البيئة (مقنّعة ومحمية)
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] text-xs">
                {(audit.envStatus || []).map((env: any) => (
                  <div key={env.key} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                        {env.key}
                      </div>
                      <div className="text-slate-500 text-[11px]">{env.label}</div>
                    </div>
                    <span className={env.configured ? "text-emerald-600 font-bold" : "text-slate-400"}>
                      {env.maskedPreview}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                ضوابط الحماية والاستقرار
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] text-xs">
                {(audit.securityPostureChecks || []).map((chk: any, idx: number) => (
                  <div key={idx} className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{chk.label}</span>
                    <span className={chk.passed ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                      {chk.passed ? "محمي" : "يتطلب مراجعة"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 9. API WORKBENCH & LIVE PROBE
    // ------------------------------------------------------------------
    if (moduleId === "api_workbench") {
      const routes: any[] = data.routes || [];
      const filtered = apiFilter.trim()
        ? routes.filter(
            (r) =>
              r.path.toLowerCase().includes(apiFilter.trim().toLowerCase()) ||
              r.domain.includes(apiFilter.trim())
          )
        : routes;

      return (
        <div className="space-y-5">
          {effectiveCan("test") && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
              <div className="text-sm font-black text-slate-900 dark:text-white">
                فحص استجابة حي (قراءة آمنة للمسارات الداخلية)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={probePath}
                  onChange={(e) => setProbePath(e.target.value)}
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#06182c] text-slate-900 dark:text-white"
                  dir="ltr"
                >
                  {[
                    "/api/health",
                    "/api/settings",
                    "/api/branding",
                    "/api/sync/version",
                    "/api/addons/visible",
                    "/api/dev-center/visible",
                  ].map((p) => (
                    <option key={p} value={p}>
                      GET {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runApiProbe()}
                  className="px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
                >
                  اختبار الاستجابة الآن
                </button>
              </div>
              {probeResult && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-xs space-y-1.5">
                  <div className="font-mono font-bold tabular-nums">
                    HTTP {probeResult.status} · {probeResult.elapsedMs}ms · {probeResult.path}
                  </div>
                  <pre className="text-[11px] font-mono text-slate-600 dark:text-slate-300 overflow-x-auto" dir="ltr">
                    {probeResult.preview}
                  </pre>
                </div>
              )}
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                فهرس واجهات البرمجة المسجلة ({filtered.length} / {data.totalRoutes})
              </span>
              <input
                type="text"
                value={apiFilter}
                onChange={(e) => setApiFilter(e.target.value)}
                placeholder="تصفية المسارات أو المجال..."
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-slate-50 dark:bg-[#06182c] text-slate-900 dark:text-white"
              />
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#15395b] max-h-80 overflow-y-auto text-xs">
              {filtered.slice(0, 80).map((r, i) => (
                <div key={`${r.method}-${r.path}-${i}`} className="px-4 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-800 dark:text-slate-200 truncate" dir="ltr">
                    <strong className="text-[#0b5345] dark:text-cyan-300">{r.method}</strong> {r.path}
                  </span>
                  <span className="text-slate-500 shrink-0">{r.domain}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 10. EXTENSIBLE MODULES REGISTRY
    // ------------------------------------------------------------------
    if (moduleId === "module_registry") {
      const s = data.summary || {};
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "وحدات مركز الهندسة والبرمجة", value: s.devCenterCount ?? 11 },
              { label: "الإضافات والوحدات المعتمدة", value: s.addonsCount ?? 9 },
              { label: "الأقسام الديناميكية", value: s.dynamicModulesCount ?? 0 },
              { label: "الجهات المرتبطة", value: s.organizationsCount ?? 1 },
            ].map((k) => (
              <div
                key={k.label}
                className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                وحدات مركز هندسة وبرمجة رَصِين (11)
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] text-xs">
                {(data.devCenterModules || []).map((m: any) => (
                  <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {m.order}. {m.title}
                    </span>
                    <span className="text-slate-500 shrink-0">
                      {m.enabled ? "مفعّلة" : "معطّلة"} · {m.published ? "منشورة" : "مسودة"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] text-sm font-black text-slate-900 dark:text-white">
                الإضافات والوحدات السابقة المحفوظة (9)
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] text-xs">
                {(data.approvedAddons || []).map((a: any) => (
                  <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{a.title}</span>
                    <span className="text-slate-500 shrink-0">
                      {a.enabled ? "مفعّلة" : "معطّلة"} · {a.published ? "منشورة" : "مسودة"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------------
    // 11. UNIFIED AUDIT, CHANGELOG & COST/FEASIBILITY HUB
    // ------------------------------------------------------------------
    if (moduleId === "audit_changelog_hub") {
      const logs: any[] = data.auditLogs || [];
      const filteredLogs = auditSearch.trim()
        ? logs.filter(
            (l) =>
              l.details.includes(auditSearch.trim()) ||
              l.moduleTitle.includes(auditSearch.trim()) ||
              l.actorName.includes(auditSearch.trim())
          )
        : logs;
      const study = data.costStudy;

      return (
        <div className="space-y-5">
          {study && (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  دراسة المتطلبات والتكلفة والخدمات الخارجية المعتمدة
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{study.summary}</p>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] border border-slate-200 dark:border-[#184468] rounded-lg">
                {(study.optionalExternalServices || []).map((svc: any, i: number) => (
                  <div key={i} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{svc.capability}</div>
                      <div className="text-slate-500 text-[11px]">{svc.providerExample}</div>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 shrink-0">
                      {svc.costModel} · <span className="font-bold text-emerald-600">اختياري مستقبلاً</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                السجل الشامل للتعديلات والاختبارات والنشر والتراجع ({filteredLogs.length})
              </span>
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="بحث في السجل..."
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-slate-50 dark:bg-[#06182c] text-slate-900 dark:text-white"
              />
            </div>
            {filteredLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">لا توجد أحداث مسجلة مطابقة.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#15395b] max-h-96 overflow-y-auto text-xs">
                {filteredLogs.map((entry) => (
                  <div key={entry.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{entry.moduleTitle}</span>
                      {" · "}
                      <span className="text-slate-600 dark:text-slate-300">{entry.details}</span>
                    </div>
                    <div className="text-slate-500 shrink-0 tabular-nums">
                      {entry.actorName} · {formatDateTimeAr(entry.at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (isExtendedDevCenterModule(moduleId)) {
      return (
        <DevCenterExtendedModules
          moduleId={moduleId}
          data={data}
          busy={busy}
          setBusy={setBusy}
          effectiveCan={effectiveCan}
          orgQuery={orgQuery}
          loadModule={loadModule}
          showToast={showToast}
        />
      );
    }

    return null;
  };

  return (
    <div dir="rtl" className={previewMode ? "space-y-4" : "p-4 sm:p-6 max-w-6xl mx-auto space-y-5"}>
      {!previewMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl px-4 py-3.5">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-lg border border-slate-200 dark:border-[#1c4a73] text-slate-700 dark:text-slate-200 cursor-pointer"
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
                مركز هندسة وبرمجة رَصِين · يعمل على الرابط الأساسي مع حماية كاملة لملفات الإنتاج
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadModule()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1c4a73] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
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

      {renderContent()}
    </div>
  );
};
