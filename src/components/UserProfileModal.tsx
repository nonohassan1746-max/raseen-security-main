import React, { useEffect, useRef, useState } from "react";
import {
  X,
  User,
  Pencil,
  Save,
  Camera,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Lock,
  Phone,
  Briefcase,
  Hash,
  History,
  Loader2,
  AtSign,
  Bell,
  BellOff,
  MessageSquare,
  Smartphone,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useEmployeeChat } from "../context/EmployeeChatContext";
import { useWebPush } from "../hooks/useWebPush";
import { ProfileAuditLogRecord } from "../types";
import { isPrimaryManagerUser } from "../utils/permissions";
import { BiometricSecuritySection } from "./BiometricSecuritySection";
import managerAvatarImg from "../assets/images/manager_avatar_1794293188149.jpg";

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function normalizeArabicDigits(val: string): string {
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  let out = val;
  for (let i = 0; i < 10; i++) {
    out = out.split(digits[i]).join(String(i));
  }
  return out;
}

function normalizePhoneInput(raw: string): string {
  let clean = normalizeArabicDigits(raw).replace(/[\s\-()]/g, "");
  if (clean.startsWith("+966")) clean = "0" + clean.slice(4);
  else if (clean.startsWith("00966")) clean = "0" + clean.slice(5);
  else if (clean.startsWith("966") && clean.length >= 12) clean = "0" + clean.slice(3);
  if (clean.length === 9 && clean.startsWith("5")) {
    clean = "0" + clean;
  }
  return clean;
}

function isValidPhoneFormat(raw: string): boolean {
  const normalized = normalizePhoneInput(raw);
  const digits = normalized.replace(/\D/g, "");
  if (/^05\d{8}$/.test(normalized)) return true;
  return /^\d{9,15}$/.test(digits);
}

async function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة المختار."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("الملف المختار ليس صورة صالحة."));
      img.onload = () => {
        const maxSide = 380;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve(canvas.toDataURL(outputMime, 0.88));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, updateOwnProfile } = useAuth();
  const isPrimary = isPrimaryManagerUser(user);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logs, setLogs] = useState<ProfileAuditLogRecord[]>([]);

  const [name, setName] = useState(user?.name || "");
  const [employeeId, setEmployeeId] = useState(user?.employeeId || "");
  const [title, setTitle] = useState(user?.title || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setShowLogs(false);
      setFeedback(null);
      return;
    }
    if (user) {
      setName(user.name || "");
      setEmployeeId(user.employeeId || "");
      setTitle(user.title || "");
      setPhone(user.phone || "");
      setAvatarUrl(user.avatarUrl ?? null);
    }
  }, [isOpen, user]);

  const loadProfileLogs = async () => {
    if (!user?.id || !isPrimary) return;
    setLoadingLogs(true);
    try {
      const res = await fetch("/api/auth/profile-logs", {
        cache: "no-store",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingLogs(false);
    }
  };

  if (!isOpen || !user) return null;

  const activeAvatarSrc = isEditing
    ? avatarUrl || (isPrimary ? "/assets/manager_original_avatar.png" : null)
    : user.avatarUrl || (isPrimary ? "/assets/manager_original_avatar.png" : null);

  const handleStartEdit = () => {
    if (!isPrimary) return;
    setName(user.name || "");
    setEmployeeId(user.employeeId || "");
    setTitle(user.title || "");
    setPhone(user.phone || "");
    setAvatarUrl(user.avatarUrl ?? null);
    setFeedback(null);
    setShowLogs(false);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setName(user.name || "");
    setEmployeeId(user.employeeId || "");
    setTitle(user.title || "");
    setPhone(user.phone || "");
    setAvatarUrl(user.avatarUrl ?? null);
    setFeedback(null);
    setIsEditing(false);
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFeedback(null);

    if (!file.type.startsWith("image/")) {
      setFeedback({ type: "error", text: "يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP)." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({ type: "error", text: "حجم الصورة يتجاوز الحد المسموح (10 ميجابايت)." });
      return;
    }

    try {
      const compressed = await compressAvatarImage(file);
      setAvatarUrl(compressed);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "تعذر معالجة الصورة الشخصية." });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimary) return;
    setFeedback(null);

    const cleanName = name.trim();
    const cleanEmpId = employeeId.trim().toUpperCase();
    const cleanTitle = title.trim();
    const cleanPhone = normalizePhoneInput(phone.trim());

    if (cleanName.length < 2) {
      setFeedback({ type: "error", text: "يرجى إدخال الاسم الكامل (حرفان على الأقل)." });
      return;
    }
    if (!cleanEmpId || !/^[A-Z0-9\-_]{2,32}$/.test(cleanEmpId)) {
      setFeedback({
        type: "error",
        text: "يرجى إدخال رقم وظيفي صالح (أحرف إنجليزية وأرقام أو شرطة، مثل MGR-001).",
      });
      return;
    }
    if (cleanTitle.length < 2) {
      setFeedback({ type: "error", text: "يرجى إدخال المسمى الوظيفي بشكل صحيح." });
      return;
    }
    if (!isValidPhoneFormat(phone)) {
      setFeedback({
        type: "error",
        text: "رقم الجوال غير صحيح. يرجى إدخال رقم جوال سعودي يبدأ بـ 05 ومكوّن من 10 أرقام.",
      });
      return;
    }

    setSaving(true);
    const result = await updateOwnProfile({
      name: cleanName,
      employeeId: cleanEmpId,
      title: cleanTitle,
      phone: cleanPhone,
      avatarUrl,
    });
    setSaving(false);

    if (!result.success) {
      setFeedback({ type: "error", text: result.error || "تعذر حفظ التعديلات." });
      return;
    }

    setIsEditing(false);
    setFeedback({
      type: "success",
      text: result.message || "تم حفظ التعديلات بنجاح وتحديث بياناتك في جميع أجزاء المنظومة.",
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      dir="rtl"
    >
      <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
        {/* Header */}
        <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 border border-cyan-300/35 flex items-center justify-center">
              <User className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <h4 className="font-black text-sm text-white">الملف الشخصي للمستخدم</h4>
              <p className="text-[10px] text-cyan-200 font-medium">
                {isPrimary
                  ? "المدير الأساسي للمنظومة — صلاحية التعديل الكاملة"
                  : user.role === "manager"
                  ? "حساب مدير مساعد"
                  : "بيانات الموظف المعتمدة"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-100 hover:text-white transition-colors cursor-pointer"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                feedback.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-300" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
              )}
              <span className="leading-relaxed">{feedback.text}</span>
            </div>
          )}

          {/* Avatar Hero Block */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
            <div className="relative shrink-0">
              {activeAvatarSrc ? (
                <img
                  src={activeAvatarSrc}
                  onError={(e) => {
                    if (isPrimary) {
                      e.currentTarget.src = managerAvatarImg;
                    }
                  }}
                  alt={user.name}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#0891b2] dark:border-cyan-400 shadow-md"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#0a2540] to-[#0891b2] text-white flex items-center justify-center border-2 border-cyan-400/50 shadow-md">
                  <User className="w-9 h-9 text-cyan-200" />
                </div>
              )}
              {isPrimary && (
                <span
                  title="حساب المدير الأساسي الموثق"
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#0891b2] border-2 border-white dark:border-[#0b2540] text-white flex items-center justify-center shadow"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              )}
            </div>

            <div className="flex-1 text-center sm:text-right min-w-0 space-y-1.5">
              <div className="text-base font-black text-slate-900 dark:text-white truncate">
                {isEditing ? name || user.name : user.name}
              </div>
              <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 truncate">
                {isEditing ? title || user.title : user.title || "مدير منظومة الأمن والسلامة"}
              </div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-0.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-200 border border-cyan-200 dark:border-cyan-500/30 font-mono">
                  <Hash className="w-3 h-3" />
                  {isEditing ? employeeId || user.employeeId : user.employeeId}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#184468]">
                  {isPrimary
                    ? "المدير الأساسي"
                    : user.role === "manager"
                    ? `مدير مساعد (${user.permissions?.length || 0} صلاحية)`
                    : "موظف أمن وسلامة"}
                </span>
              </div>

              {/* Avatar Controls in Edit Mode */}
              {isEditing && isPrimary && (
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{avatarUrl ? "تغيير الصورة الشخصية" : "رفع صورة شخصية"}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#06182c] hover:bg-slate-100 dark:hover:bg-[#103254] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>الافتراضية</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* VIEW MODE */}
          {!isEditing && !showLogs && (
            <div className="space-y-3">
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl divide-y divide-slate-200/70 dark:divide-[#163d61] text-xs">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                    الاسم الكامل
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white text-left">
                    {user.name}
                  </span>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                    الرقم الوظيفي
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                      {user.employeeId}
                    </span>
                    {!isPrimary && (
                      <span
                        title="لا يمكن تعديل الرقم الوظيفي إلا عبر المدير الأساسي"
                        className="inline-flex items-center gap-0.5 text-[10px] text-slate-400"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                    المسمى الوظيفي
                  </span>
                  <span className="font-bold text-[#0891b2] dark:text-cyan-300 text-left">
                    {user.title || "مدير منظومة الأمن والسلامة"}
                  </span>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                    رقم الجوال
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100" dir="ltr">
                    {user.phone}
                  </span>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <AtSign className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                    اسم المستخدم
                  </span>
                  <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300" dir="ltr">
                    {user.username || "غير محدد بعد"}
                  </span>
                </div>
              </div>

              {!isPrimary && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                  <span className="leading-relaxed">
                    صلاحية تعديل الملف الشخصي والرقم الوظيفي والمسمى الوظيفي مخصصة للمدير الأساسي للمنظومة فقط لحماية الصلاحيات والبيانات المعتمدة.
                  </span>
                </div>
              )}

              {/* Biometric Face ID & Fingerprint + Username Management for Account */}
              <BiometricSecuritySection compact />

              {user.role !== "owner" && <ProfileChatAndPushPreferencesCard />}

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                {isPrimary && (
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="flex-1 py-2.5 px-4 brand-primary-btn text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل الملف الشخصي</span>
                  </button>
                )}
                {isPrimary && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowLogs(true);
                      loadProfileLogs();
                    }}
                    className="py-2.5 px-3.5 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-cyan-500/30 text-[#0a2540] dark:text-cyan-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <History className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                    <span>سجل العمليات</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className={`${
                    isPrimary ? "sm:w-24" : "w-full"
                  } py-2.5 px-4 bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 dark:hover:bg-[#103254] border border-slate-200 dark:border-[#184468] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer transition-colors`}
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}

          {/* EDIT MODE (PRIMARY MANAGER ONLY) */}
          {isEditing && isPrimary && (
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  1. الاسم الكامل <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="أدخل الاسم الكامل"
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    2. الرقم الوظيفي <span className="text-[10px] text-[#0891b2] dark:text-cyan-300">(للمدير الأساسي)</span>
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value.toUpperCase())}
                    placeholder="MGR-001"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white rounded-xl px-3 py-2.5 font-mono uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    4. رقم الجوال <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white rounded-xl px-3 py-2.5 font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                  3. المسمى الوظيفي <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: مدير منظومة الأمن والسلامة"
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/35 border border-cyan-200 dark:border-cyan-500/25 text-[11px] text-slate-700 dark:text-cyan-100">
                يتم حفظ جميع التعديلات والصورة الشخصية في قاعدة البيانات وتوثيقها في سجل العمليات بالتاريخ والوقت، وتبقى محفوظة عند تسجيل الخروج والدخول مجدداً.
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 px-4 brand-primary-btn disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري الحفظ...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>حفظ التعديلات</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancelEdit}
                  className="sm:w-28 py-2.5 px-4 bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 dark:hover:bg-[#103254] border border-slate-200 dark:border-[#184468] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {/* PROFILE AUDIT LOGS VIEW (PRIMARY MANAGER ONLY) */}
          {!isEditing && showLogs && isPrimary && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                  <span>سجل عمليات تعديل الملف الشخصي</span>
                </h5>
                <button
                  type="button"
                  onClick={() => setShowLogs(false)}
                  className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  العودة للبيانات
                </button>
              </div>

              {loadingLogs ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0891b2]" />
                  <span>جاري تحميل السجل...</span>
                </div>
              ) : logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl">
                  لا توجد عمليات تعديل مسجلة على الملف الشخصي حتى الآن.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                        log.actionType === "unauthorized_profile_attempt"
                          ? "bg-rose-50/70 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/35"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            log.actionType === "unauthorized_profile_attempt"
                              ? "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200"
                              : "bg-cyan-100 dark:bg-cyan-900/50 text-[#0891b2] dark:text-cyan-200"
                          }`}
                        >
                          {log.actionType === "unauthorized_profile_attempt"
                            ? "محاولة مرفوضة"
                            : "تحديث الملف الشخصي"}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
                          {log.date} · {log.time}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                        {log.details}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ProfileChatAndPushPreferencesCard: React.FC = () => {
  const { chatEnabled, muted, toggleMute } = useEmployeeChat();
  const { isSupported, isSubscribed, loading, statusMessage, subscribeToPush } = useWebPush();
  const [busyMute, setBusyMute] = useState(false);

  if (!chatEnabled && isSubscribed) return null;

  return (
    <div className="rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#06182c] p-3 space-y-2.5 text-xs">
      <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
        <MessageSquare className="w-4 h-4 text-[#0891b2]" />
        <span>إعدادات إشعارات شات الموظفين والجوال</span>
      </div>

      {chatEnabled && (
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-bold text-slate-800 dark:text-slate-100">
              كتم صوت وإشعارات شات الموظفين
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
              يمنع الصوت والتنبيهات الفورية من الشات لحسابك دون إخفاء المحادثة
            </div>
          </div>
          <button
            type="button"
            disabled={busyMute}
            onClick={async () => {
              setBusyMute(true);
              await toggleMute(!muted);
              setBusyMute(false);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer shrink-0 border ${
              muted
                ? "bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200"
                : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300"
            }`}
          >
            {muted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            <span>{muted ? "مكتوم" : "مفعّل"}</span>
          </button>
        </div>
      )}

      {!isSubscribed && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#143554]">
          <div className="text-[10.5px] text-slate-600 dark:text-slate-300">
            <span className="font-bold flex items-center gap-1 text-[#0a2540] dark:text-white">
              <Smartphone className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>إشعارات الجوال في الخلفية</span>
            </span>
            <span>{statusMessage || "استلم إشعارات الرسائل والتعاميم حتى عند إغلاق التطبيق."}</span>
          </div>
          {isSupported && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void subscribeToPush()}
              className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer shrink-0 disabled:opacity-60"
            >
              {loading ? "..." : "تفعيل"}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
