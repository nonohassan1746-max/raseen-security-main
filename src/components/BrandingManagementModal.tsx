import React, { useEffect, useState } from "react";
import {
  Palette,
  Upload,
  RotateCcw,
  Save,
  Eye,
  Building2,
  History,
  Plus,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Copy,
  Check,
  ShieldAlert,
  Lock,
  FileText,
  LogIn,
  LayoutDashboard,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DEFAULT_RASEEN_BRANDING, useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";
import { BrandingAuditLogRecord } from "../types";
import { canManageBranding, isPrimaryManagerUser } from "../utils/permissions";

interface BrandingManagementModalProps {
  onClose: () => void;
}

type BrandingSubTab = "customize" | "tenants" | "audit";
type PreviewSurface = "header" | "login" | "pdf";

const COLOR_PRESETS = [
  { name: "رَصِين الافتراضي (كحلي + تركواز)", primary: "#0a2540", secondary: "#0891b2" },
  { name: "الأمن التنفيذي (فحمي + سماوي)", primary: "#0f172a", secondary: "#0284c7" },
  { name: "الحوكمة الخضراء (أخضر داكن + زمردي)", primary: "#064e3b", secondary: "#059669" },
  { name: "القطاع السيادي (أردوازي + ذهبي)", primary: "#1c1917", secondary: "#d97706" },
  { name: "القيادة الحديثة (نيلي + أزرق)", primary: "#1e1b4b", secondary: "#2563eb" },
];

async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.onload = () => {
      const result = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("الملف المختار ليس صورة صالحة."));
      img.onload = () => {
        const maxDim = 360;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const BrandingManagementModal: React.FC<BrandingManagementModalProps> = ({ onClose }) => {
  const { user } = useAuth();
  const {
    branding,
    tenants,
    activeTenantId,
    saveBranding,
    resetBrandingToRaseen,
    createTenantBranding,
    switchTenantBranding,
    deleteTenantBranding,
    fetchBrandingAuditLogs,
  } = useSettings();

  const hasPermission = canManageBranding(user);
  const isPrimary = isPrimaryManagerUser(user);

  const [subTab, setSubTab] = useState<BrandingSubTab>("customize");
  const [previewSurface, setPreviewSurface] = useState<PreviewSurface>("header");

  // Draft customization state (enables live preview before saving)
  const [organizationName, setOrganizationName] = useState(branding.organizationName);
  const [organizationSubtitle, setOrganizationSubtitle] = useState(branding.organizationSubtitle || "");
  const [departmentName, setDepartmentName] = useState(branding.departmentName || "");
  const [systemName, setSystemName] = useState(branding.systemName);
  const [slogan, setSlogan] = useState(branding.slogan || "");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(branding.logoDataUrl || null);
  const [primaryColor, setPrimaryColor] = useState(branding.primaryColor || "#0a2540");
  const [secondaryColor, setSecondaryColor] = useState(branding.secondaryColor || "#0891b2");

  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Multi-tenant create form
  const [newTenantOrg, setNewTenantOrg] = useState("");
  const [newTenantDept, setNewTenantDept] = useState("إدارة الأمن والسلامة");
  const [newTenantSys, setNewTenantSys] = useState("منظومة رَصِين للأمن والسلامة");
  const [newTenantPrimary, setNewTenantPrimary] = useState("#0a2540");
  const [newTenantSecondary, setNewTenantSecondary] = useState("#0891b2");
  const [copiedTenantId, setCopiedTenantId] = useState<string | null>(null);
  const [confirmDeleteTenantId, setConfirmDeleteTenantId] = useState<string | null>(null);

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<BrandingAuditLogRecord[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Sync draft when active branding switches or resets
  useEffect(() => {
    setOrganizationName(branding.organizationName || DEFAULT_RASEEN_BRANDING.organizationName);
    setOrganizationSubtitle(branding.organizationSubtitle || "");
    setDepartmentName(branding.departmentName || "");
    setSystemName(branding.systemName || DEFAULT_RASEEN_BRANDING.systemName);
    setSlogan(branding.slogan || "");
    setLogoDataUrl(branding.logoDataUrl || null);
    setPrimaryColor(branding.primaryColor || "#0a2540");
    setSecondaryColor(branding.secondaryColor || "#0891b2");
  }, [branding]);

  const loadAuditLogs = async () => {
    if (!hasPermission) return;
    setAuditLoading(true);
    const logs = await fetchBrandingAuditLogs(user);
    setAuditLogs(logs);
    setAuditLoading(false);
  };

  useEffect(() => {
    if (subTab === "audit" && hasPermission) {
      loadAuditLogs();
    }
  }, [subTab, hasPermission]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    if (!file.type.startsWith("image/")) {
      setFeedback({ type: "error", text: "يرجى اختيار ملف صورة صالح (PNG / JPG / SVG / WebP)." });
      return;
    }
    try {
      const compressed = await compressLogoFile(file);
      setLogoDataUrl(compressed);
      setFeedback({ type: "success", text: "تم تحميل الشعار في المعاينة. اضغط «اعتماد وحفظ الهوية» لتعميمه." });
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "تعذر معالجة ملف الشعار." });
    }
    e.target.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission) return;
    setSaving(true);
    setFeedback(null);
    const res = await saveBranding(
      {
        tenantId: branding.tenantId,
        organizationName,
        organizationSubtitle,
        departmentName,
        systemName,
        slogan,
        logoDataUrl,
        primaryColor,
        secondaryColor,
      },
      user
    );
    setSaving(false);
    if (res.ok) {
      setFeedback({ type: "success", text: res.message || "تم حفظ واعتماد الهوية بنجاح." });
      if (subTab === "audit") loadAuditLogs();
    } else {
      setFeedback({ type: "error", text: res.error || "تعذر حفظ الهوية." });
    }
  };

  const handleResetToRaseen = async () => {
    if (!hasPermission) return;
    setSaving(true);
    setFeedback(null);
    const res = await resetBrandingToRaseen(user, branding.tenantId);
    setSaving(false);
    setConfirmReset(false);
    if (res.ok) {
      setFeedback({ type: "success", text: res.message || "تمت استعادة هوية رَصِين الافتراضية." });
    } else {
      setFeedback({ type: "error", text: res.error || "تعذر استعادة الهوية." });
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantOrg.trim()) return;
    setSaving(true);
    setFeedback(null);
    const res = await createTenantBranding(
      {
        organizationName: newTenantOrg.trim(),
        departmentName: newTenantDept.trim(),
        systemName: newTenantSys.trim(),
        primaryColor: newTenantPrimary,
        secondaryColor: newTenantSecondary,
        activateImmediately: true,
      },
      user
    );
    setSaving(false);
    if (res.ok) {
      setFeedback({ type: "success", text: res.message || "تم إنشاء ملف الجهة وتفعيله." });
      setNewTenantOrg("");
    } else {
      setFeedback({ type: "error", text: res.error || "فشل إنشاء ملف الجهة." });
    }
  };

  const handleCopyTenantUrl = (tenantId: string) => {
    const url = `${window.location.origin}/?tenant=${encodeURIComponent(tenantId)}`;
    navigator.clipboard.writeText(url);
    setCopiedTenantId(tenantId);
    setTimeout(() => setCopiedTenantId(null), 2500);
  };

  const actionTypeBadge = (action: BrandingAuditLogRecord["actionType"]) => {
    switch (action) {
      case "branding_updated":
        return { label: "تحديث الهوية", cls: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30" };
      case "branding_reset":
        return { label: "استعادة رَصِين", cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30" };
      case "tenant_created":
        return { label: "إنشاء جهة", cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30" };
      case "tenant_switched":
        return { label: "تبديل جهة", cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30" };
      case "tenant_deleted":
        return { label: "حذف جهة", cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30" };
      case "unauthorized_attempt":
        return { label: "محاولة مرفوضة", cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30" };
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-6xl max-h-[93vh] overflow-hidden shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 flex flex-col">
        {/* Top Modal Header */}
        <div className="brand-header-bg text-white px-5 py-3.5 flex items-center justify-between border-b-2 border-cyan-400/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-cyan-300/35 flex items-center justify-center">
              <Palette className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                إدارة هوية الجهة والتخصيص المؤسسي
              </h3>
              <p className="text-[11px] text-cyan-200 font-semibold">
                {isPrimary
                  ? "صلاحية مدير النظام الرئيسي • تخصيص الشعار والألوان والاسم أو الترخيص لجهات متعددة"
                  : "صلاحية مخصصة لإدارة الهوية • كافة التغييرات موثقة في سجل التدقيق"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Access Guard if user lost permission */}
        {!hasPermission ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-300">
              <Lock className="w-7 h-7" />
            </div>
            <h4 className="text-base font-black text-slate-900 dark:text-white">
              الوصول مقيد — إدارة هوية الجهة
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              تعديل الشعار واسم الجهة والألوان مخصص لمدير النظام الرئيسي فقط، أو للمدراء الذين يمنحهم المدير الرئيسي صلاحية «إدارة هوية الجهة والتخصيص» صراحةً.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Sub-Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cadce9] dark:border-[#163d61] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab("customize")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    subTab === "customize"
                      ? "brand-active-nav text-white"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#163d61]"
                  }`}
                >
                  <Palette className="w-4 h-4" />
                  <span>تخصيص الهوية والمعاينة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubTab("tenants")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    subTab === "tenants"
                      ? "brand-active-nav text-white"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#163d61]"
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>إدارة الجهات المستقلة ({tenants.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubTab("audit")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    subTab === "audit"
                      ? "brand-active-nav text-white"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#163d61]"
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span>سجل تدقيق الهوية</span>
                </button>
              </div>

              <div className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-200 border border-cyan-200 dark:border-cyan-500/30">
                الهوية النشطة: {branding.organizationName}
              </div>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  feedback.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200"
                    : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* ===================================================== */}
            {/* SUB-TAB 1: CUSTOMIZE + LIVE PREVIEW                   */}
            {/* ===================================================== */}
            {subTab === "customize" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Form Controls */}
                <form onSubmit={handleSave} className="lg:col-span-7 space-y-4">
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3.5">
                    <h4 className="text-xs font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#0891b2]" />
                      <span>بيانات الجهة والمنظومة</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اسم الجهة / الشركة *
                        </label>
                        <input
                          type="text"
                          required
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          placeholder="مثال: شركة المرافق الآمنة"
                          className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اسم الجهة المختصر / بالإنجليزية
                        </label>
                        <input
                          type="text"
                          value={organizationSubtitle}
                          onChange={(e) => setOrganizationSubtitle(e.target.value)}
                          placeholder="مثال: RASEEN SECURITY & SAFETY"
                          dir="ltr"
                          className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اسم الإدارة أو الفرع
                        </label>
                        <input
                          type="text"
                          value={departmentName}
                          onChange={(e) => setDepartmentName(e.target.value)}
                          placeholder="مثال: إدارة الأمن والسلامة - الفرع الرئيسي"
                          className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اسم المنظومة الظاهر في الواجهة *
                        </label>
                        <input
                          type="text"
                          required
                          value={systemName}
                          onChange={(e) => setSystemName(e.target.value)}
                          placeholder="منظومة رَصِين للأمن والسلامة"
                          className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                      </div>
                    </div>

                    <div className="text-xs">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        العبارة الترحيبية / الشعار النصي
                      </label>
                      <input
                        type="text"
                        value={slogan}
                        onChange={(e) => setSlogan(e.target.value)}
                        placeholder="معاً .. لبيئة عمل آمنة ومستدامة"
                        className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    </div>
                  </div>

                  {/* Logo Upload Section */}
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3">
                    <h4 className="text-xs font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-[#0891b2]" />
                      <span>شعار الجهة (يُرفع من الجهاز)</span>
                    </h4>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="p-2.5 rounded-2xl bg-[#0a2540] border border-cyan-400/35 flex items-center justify-center">
                        <BrandEmblem
                          className="h-14"
                          sizeClass="w-14 h-14"
                          overrideLogoUrl={logoDataUrl}
                          overridePrimary={primaryColor}
                          overrideSecondary={secondaryColor}
                        />
                      </div>

                      <div className="flex-1 min-w-[200px] space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl brand-primary-btn text-white text-xs font-bold cursor-pointer shadow-xs hover:opacity-95">
                            <Upload className="w-3.5 h-3.5" />
                            <span>رفع شعار من الجهاز</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml"
                              onChange={handleLogoUpload}
                              className="hidden"
                            />
                          </label>

                          {logoDataUrl && (
                            <button
                              type="button"
                              onClick={() => setLogoDataUrl(null)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#06182c] border border-rose-200 dark:border-rose-500/35 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>إزالة الشعار المخصص</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          يفضل صورة PNG بخلفية شفافة. عند عدم رفع شعار، يظهر شعار رَصِين الافتراضي تلقائياً.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Color Palette Picker */}
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3">
                    <h4 className="text-xs font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[#0891b2]" />
                      <span>تخصيص الألوان المؤسسية</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-white">اللون الرئيسي</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                            {primaryColor}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={primaryColor}
                            onChange={(e) => setPrimaryColor(e.target.value)}
                            className="w-10 h-9 rounded-lg border border-slate-200 cursor-pointer bg-transparent"
                          />
                        </div>
                      </div>

                      <div className="bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-white">اللون المساعد (التمييز)</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                            {secondaryColor}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={secondaryColor}
                            onChange={(e) => setSecondaryColor(e.target.value)}
                            className="w-10 h-9 rounded-lg border border-slate-200 cursor-pointer bg-transparent"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Preset Swatches */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                        قوالب ألوان جاهزة:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              setPrimaryColor(preset.primary);
                              setSecondaryColor(preset.secondary);
                            }}
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-cyan-400 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                          >
                            <span className="flex items-center -space-x-1 space-x-reverse">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/60"
                                style={{ backgroundColor: preset.primary }}
                              />
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/60"
                                style={{ backgroundColor: preset.secondary }}
                              />
                            </span>
                            <span>{preset.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Save & Reset Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-w-[200px] h-11 brand-primary-btn text-white rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-4 h-4" />
                      <span>{saving ? "جاري الحفظ والتعميم..." : "اعتماد وحفظ الهوية وتعميمها"}</span>
                    </button>

                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="h-11 px-4 rounded-xl bg-white dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] hover:border-cyan-400 text-slate-700 dark:text-cyan-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>استعادة هوية رَصِين الافتراضية</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 px-3 py-1.5 rounded-xl">
                        <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                          تأكيد الاستعادة؟
                        </span>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleResetToRaseen}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          نعم، استعادة
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-[#06182c] text-slate-600 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    )}
                  </div>
                </form>

                {/* Live Interactive Preview Column */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3 sticky top-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-2">
                        <Eye className="w-4 h-4 text-[#0891b2]" />
                        <span>معاينة الهوية قبل الحفظ</span>
                      </h4>
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-500/30">
                        معاينة حية
                      </span>
                    </div>

                    {/* Preview Surface Tabs */}
                    <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-[#06182c] p-1 rounded-xl border border-[#cadce9] dark:border-[#163d61] text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setPreviewSurface("header")}
                        className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          previewSurface === "header"
                            ? "text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                        style={previewSurface === "header" ? { backgroundColor: secondaryColor } : undefined}
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>الواجهة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewSurface("login")}
                        className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          previewSurface === "login"
                            ? "text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                        style={previewSurface === "login" ? { backgroundColor: secondaryColor } : undefined}
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>الدخول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewSurface("pdf")}
                        className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          previewSurface === "pdf"
                            ? "text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                        style={previewSurface === "pdf" ? { backgroundColor: secondaryColor } : undefined}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>التقارير PDF</span>
                      </button>
                    </div>

                    {/* 1. Interface / Sidebar Preview */}
                    {previewSurface === "header" && (
                      <div className="rounded-2xl overflow-hidden border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#051424] shadow-sm">
                        <div
                          className="p-3 text-white flex items-center justify-between gap-2"
                          style={{
                            background: `linear-gradient(to left, ${primaryColor}, ${primaryColor}ee)`,
                            borderBottom: `2px solid ${secondaryColor}`,
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <BrandEmblem
                              className="h-9"
                              sizeClass="w-9 h-9"
                              overrideLogoUrl={logoDataUrl}
                              overridePrimary={primaryColor}
                              overrideSecondary={secondaryColor}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-black truncate">{systemName || "منظومة رَصِين"}</p>
                              <p className="text-[10px] opacity-85 truncate">
                                {organizationName} {departmentName ? `• ${departmentName}` : ""}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="p-3 grid grid-cols-3 gap-2">
                          <div className="col-span-1 bg-[#eef5fa] dark:bg-[#06182c] rounded-xl p-2 space-y-1.5 border border-[#cadce9] dark:border-[#143554]">
                            <div
                              className="px-2 py-1.5 rounded-lg text-[10px] font-bold text-white truncate"
                              style={{
                                background: `linear-gradient(to left, ${secondaryColor}, ${primaryColor})`,
                              }}
                            >
                              الرئيسية
                            </div>
                            <div className="px-2 py-1 rounded-lg text-[10px] text-slate-600 dark:text-slate-300 truncate">
                              الموظفين
                            </div>
                            <div className="px-2 py-1 rounded-lg text-[10px] text-slate-600 dark:text-slate-300 truncate">
                              استلام الموقع
                            </div>
                          </div>
                          <div className="col-span-2 space-y-2">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61]">
                              <p className="text-[10px] font-bold" style={{ color: secondaryColor }}>
                                {departmentName || "إدارة الأمن والسلامة"}
                              </p>
                              <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                                لوحة القيادة والسيطرة
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                {slogan || "معاً .. لبيئة عمل آمنة ومستدامة"}
                              </p>
                            </div>
                            <div
                              className="py-1.5 px-3 rounded-lg text-center text-[10px] font-bold text-white"
                              style={{ backgroundColor: primaryColor }}
                            >
                              زر إجراء رئيسي بالهوية المختارة
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 2. Login Preview */}
                    {previewSurface === "login" && (
                      <div className="rounded-2xl overflow-hidden border border-[#cadce9] dark:border-[#184468] bg-gradient-to-b from-[#e6f3fa] to-white dark:from-[#04101f] dark:to-[#0a2540] p-4 text-center space-y-2.5">
                        <div className="flex justify-center">
                          <BrandEmblem
                            className="h-12"
                            sizeClass="w-12 h-12"
                            overrideLogoUrl={logoDataUrl}
                            overridePrimary={primaryColor}
                            overrideSecondary={secondaryColor}
                          />
                        </div>
                        <div>
                          <p className="text-sm font-black text-[#0a2540] dark:text-white">
                            {organizationName || "منظومة رَصِين"}
                          </p>
                          {organizationSubtitle && (
                            <p className="text-[10px] font-bold uppercase" style={{ color: secondaryColor }} dir="ltr">
                              {organizationSubtitle}
                            </p>
                          )}
                          <p className="text-[11px] font-bold text-slate-600 dark:text-cyan-200 mt-1">
                            {systemName || "منظومة رَصِين للأمن والسلامة"}
                          </p>
                        </div>
                        <div className="max-w-[210px] mx-auto space-y-1.5 pt-1">
                          <div className="h-7 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] px-2 flex items-center text-[10px] text-slate-400">
                            رقم الجوال أو الرقم الوظيفي
                          </div>
                          <div
                            className="h-7 rounded-lg text-white text-[10px] font-bold flex items-center justify-center"
                            style={{
                              background: `linear-gradient(to left, ${primaryColor}, ${secondaryColor})`,
                            }}
                          >
                            تسجيل الدخول
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. PDF / Print Header Preview */}
                    {previewSurface === "pdf" && (
                      <div
                        className="rounded-2xl bg-white text-slate-900 p-4 border-2 space-y-3 shadow-xs"
                        style={{ borderColor: primaryColor }}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                          <div className="flex items-center gap-2.5">
                            <BrandEmblem
                              className="h-10"
                              sizeClass="w-10 h-10"
                              overrideLogoUrl={logoDataUrl}
                              overridePrimary={primaryColor}
                              overrideSecondary={secondaryColor}
                            />
                            <div>
                              <p className="text-[10px] font-black" style={{ color: secondaryColor }}>
                                {organizationName}
                                {departmentName ? ` — ${departmentName}` : ""}
                              </p>
                              <p className="text-xs font-black" style={{ color: primaryColor }}>
                                التقرير التنفيذي الشهري للأمن والسلامة
                              </p>
                            </div>
                          </div>
                          <span className="text-[9px] text-slate-500 font-mono">PDF / PRINT</span>
                        </div>
                        <div className="rounded-lg overflow-hidden border border-slate-200">
                          <div
                            className="px-3 py-1.5 text-[10px] font-bold text-white flex justify-between"
                            style={{ backgroundColor: primaryColor }}
                          >
                            <span>المؤشر التشغيلي</span>
                            <span>القيمة</span>
                          </div>
                          <div className="px-3 py-1.5 text-[10px] flex justify-between bg-slate-50">
                            <span>نسبة الالتزام بالحضور</span>
                            <span className="font-bold" style={{ color: secondaryColor }}>
                              مرتبطة بالبيانات الحقيقية
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================== */}
            {/* SUB-TAB 2: MULTI-ENTITY / WHITE-LABEL TENANTS         */}
            {/* ===================================================== */}
            {subTab === "tenants" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Tenant List */}
                <div className="lg:col-span-7 space-y-3">
                  <h4 className="text-xs font-black text-slate-800 dark:text-white">
                    ملفات الجهات والشركات المسجلة ({tenants.length})
                  </h4>

                  <div className="space-y-2.5">
                    {tenants.map((t) => {
                      const isActive = t.tenantId === activeTenantId;
                      return (
                        <div
                          key={t.tenantId}
                          className={`p-3.5 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-3 ${
                            isActive
                              ? "bg-cyan-50/70 dark:bg-cyan-950/35 border-[#0891b2] dark:border-cyan-400"
                              : "bg-white dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61]"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 p-1"
                              style={{ backgroundColor: t.primaryColor || "#0a2540" }}
                            >
                              <BrandEmblem
                                className="h-9"
                                sizeClass="w-9 h-9"
                                overrideLogoUrl={t.logoDataUrl}
                                overridePrimary={t.primaryColor}
                                overrideSecondary={t.secondaryColor}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                                  {t.organizationName}
                                </span>
                                {isActive && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                    نشط حالياً
                                  </span>
                                )}
                                {t.tenantId === "raseen-default" && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300">
                                    الافتراضي
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                                {t.systemName} {t.departmentName ? `• ${t.departmentName}` : ""}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400 font-mono">
                                <span
                                  className="w-2.5 h-2.5 rounded-full inline-block"
                                  style={{ backgroundColor: t.primaryColor }}
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full inline-block"
                                  style={{ backgroundColor: t.secondaryColor }}
                                />
                                <span dir="ltr">?tenant={t.tenantId}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyTenantUrl(t.tenantId)}
                              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-cyan-400 flex items-center gap-1 cursor-pointer"
                              title="نسخ رابط مخصص لهذه الجهة"
                            >
                              {copiedTenantId === t.tenantId ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[#0891b2]" />
                              )}
                              <span>{copiedTenantId === t.tenantId ? "نُسخ" : "الرابط"}</span>
                            </button>

                            {!isActive && (
                              <button
                                type="button"
                                onClick={() => switchTenantBranding(t.tenantId, user)}
                                className="px-3 py-1.5 rounded-xl brand-primary-btn text-white text-[11px] font-bold cursor-pointer"
                              >
                                تفعيل
                              </button>
                            )}

                            {t.tenantId !== "raseen-default" && (
                              confirmDeleteTenantId === t.tenantId ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteTenantBranding(t.tenantId, user);
                                      setConfirmDeleteTenantId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    تأكيد
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTenantId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-[#06182c] text-slate-700 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTenantId(t.tenantId)}
                                  className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                                  title="حذف ملف الجهة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Create Independent Tenant Form */}
                <form
                  onSubmit={handleCreateTenant}
                  className="lg:col-span-5 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3 h-fit"
                >
                  <h4 className="text-xs font-black text-[#0a2540] dark:text-cyan-200 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#0891b2]" />
                    <span>إضافة جهة أو شركة جديدة بملف مستقل</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    تمكّنك هذه الميزة من إنشاء هوية مستقلة لكل جهة أو شركة مرخّصة مع إمكانية التبديل بينها أو مشاركة رابط خاص بها.
                  </p>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم الجهة / الشركة الجديدة *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTenantOrg}
                        onChange={(e) => setNewTenantOrg(e.target.value)}
                        placeholder="مثال: هيئة المدن الصناعية / شركة أمان"
                        className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم الإدارة / الفرع
                      </label>
                      <input
                        type="text"
                        value={newTenantDept}
                        onChange={(e) => setNewTenantDept(e.target.value)}
                        className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم المنظومة للجهة
                      </label>
                      <input
                        type="text"
                        value={newTenantSys}
                        onChange={(e) => setNewTenantSys(e.target.value)}
                        className="w-full h-10 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اللون الرئيسي
                        </label>
                        <input
                          type="color"
                          value={newTenantPrimary}
                          onChange={(e) => setNewTenantPrimary(e.target.value)}
                          className="w-full h-9 rounded-lg border border-[#cadce9] cursor-pointer bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                          اللون المساعد
                        </label>
                        <input
                          type="color"
                          value={newTenantSecondary}
                          onChange={(e) => setNewTenantSecondary(e.target.value)}
                          className="w-full h-9 rounded-lg border border-[#cadce9] cursor-pointer bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full h-10 brand-primary-btn text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إنشاء وتفعيل ملف الجهة</span>
                  </button>
                </form>
              </div>
            )}

            {/* ===================================================== */}
            {/* SUB-TAB 3: BRANDING AUDIT LOG                         */}
            {/* ===================================================== */}
            {subTab === "audit" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#0891b2]" />
                    <h4 className="text-xs font-black text-slate-800 dark:text-white">
                      سجل تدقيق تغييرات الهوية ومحاولات الوصول ({auditLogs.length})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={loadAuditLogs}
                    className="px-3 py-1.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                  >
                    تحديث السجل
                  </button>
                </div>

                {auditLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500">جاري تحميل سجل التدقيق...</div>
                ) : auditLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-2xl border border-[#cadce9] dark:border-[#163d61]">
                    لا توجد عمليات مسجلة على الهوية حتى الآن.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => {
                      const badge = actionTypeBadge(log.actionType);
                      return (
                        <div
                          key={log.id}
                          className="p-3 rounded-2xl bg-white dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              <span className="font-black text-slate-900 dark:text-white">
                                {log.actorName}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                ({log.actorRole})
                              </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-200 font-medium">
                              {log.details}
                            </p>
                            {(log.previousSummary || log.newSummary) && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {log.previousSummary ? `السابق: ${log.previousSummary}` : ""}
                                {log.previousSummary && log.newSummary ? " ← " : ""}
                                {log.newSummary ? `الجديد: ${log.newSummary}` : ""}
                              </p>
                            )}
                          </div>

                          <div className="text-left text-[11px] text-slate-500 dark:text-slate-400 font-mono shrink-0" dir="ltr">
                            <div>{log.date}</div>
                            <div>{log.time}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
