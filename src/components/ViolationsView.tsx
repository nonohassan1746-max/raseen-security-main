import React, { useState, useEffect, useRef } from "react";
import {
  AlertTriangle,
  Search,
  Plus,
  ChevronLeft,
  X,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  MapPin,
  Camera,
  Image as ImageIcon,
  Edit3,
  Trash2,
  Car,
  Eye,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { EmployeeViolation, ViolationType } from "../types";
import {
  ParkingViolationIcon,
  VehiclePlateBadge,
  compressViolationPhoto,
} from "./ParkingViolationBadge";
import { useSyncRefresh } from "../utils/syncBus";

interface ViolationsViewProps {
  onBack?: () => void;
}

const VIOLATION_TYPES: ViolationType[] = [
  "الوقوف الخاطئ",
  "عدم استخدام معدات الوقاية",
  "تأخير في إكمال الدورة التدريبية",
  "مخالفة تعليمات السلامة",
  "تأخر متكرر",
  "غياب بدون إذن",
  "مغادرة الموقع أثناء الوردية",
  "ترك نقطة الحراسة",
  "عدم الالتزام بنقاط الحراسة",
  "إهمال في فحص المعدات",
  "مخالفة الزي الرسمي",
  "مخالفة قواعد السلامة",
  "أخرى",
];

const QUICK_GATES = [
  "البوابة الرئيسية",
  "البوابة الشمالية",
  "البوابة الجنوبية",
  "بوابة الموظفين",
  "مواقف البدروم",
  "موقف كبار الشخصيات",
];

export const ViolationsView: React.FC<ViolationsViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const [violations, setViolations] = useState<EmployeeViolation[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "open" | "closed" | "parking">("all");

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingViolation, setEditingViolation] = useState<EmployeeViolation | null>(null);
  const [selectedViolation, setSelectedViolation] = useState<EmployeeViolation | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);

  // Form fields
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [violatorName, setViolatorName] = useState("");
  const [violationType, setViolationType] = useState<ViolationType>("الوقوف الخاطئ");
  const [customType, setCustomType] = useState("");
  const [severity, setSeverity] = useState<"بسيطة" | "متوسطة" | "جسيمة">("بسيطة");
  const [amountSar, setAmountSar] = useState<string>("100");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState<string>(new Date().toTimeString().slice(0, 5));
  const [location, setLocation] = useState(`مقر ${branding.organizationName}`);
  const [gate, setGate] = useState("البوابة الرئيسية");
  const [plateLetters, setPlateLetters] = useState("");
  const [plateNumbers, setPlateNumbers] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<EmployeeViolation["status"]>("معتمدة");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [autoWarning, setAutoWarning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const isManager = user?.role === "manager";

  const authHeaders: Record<string, string> = {
    "x-user-role": user?.role || "",
    "x-user-id": user?.id || "",
  };

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const reqs: Promise<Response>[] = [
        fetch(
          `/api/violations?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(
            user?.id || ""
          )}`,
          { cache: "no-store", headers: authHeaders }
        ),
      ];
      if (isManager) {
        reqs.push(fetch("/api/employees", { cache: "no-store" }));
      }
      const [vRes, eRes] = await Promise.all(reqs);
      const vData = vRes.ok ? await vRes.json() : { violations: [] };
      if (Array.isArray(vData.violations)) {
        setViolations(vData.violations);
        setSelectedViolation((prev) =>
          prev ? vData.violations.find((v: EmployeeViolation) => v.id === prev.id) || null : null
        );
      }
      if (eRes && eRes.ok) {
        const eData = await eRes.json();
        if (Array.isArray(eData.employees)) {
          setEmployees(
            eData.employees.filter(
              (e: any) => e.status === "active" && !e.isArchived && e.role !== "manager"
            )
          );
        }
      }
    } catch {
      if (!silent) showToast("تعذر تحميل قائمة المخالفات.", "error");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [user?.id, user?.role]);

  useSyncRefresh(
    ["violations", "employees", "branding"],
    () => {
      loadData(true);
    },
    Boolean(user?.id)
  );

  const openCreateModal = (presetType: ViolationType = "الوقوف الخاطئ") => {
    const now = new Date();
    setEditingViolation(null);
    if (presetType === "الوقوف الخاطئ") {
      setSelectedEmployeeId("external");
      setViolatorName("");
    } else {
      setSelectedEmployeeId(employees[0]?.id || "");
      setViolatorName(employees[0]?.name || "");
    }
    setViolationType(presetType);
    setCustomType("");
    setSeverity("بسيطة");
    setAmountSar("100");
    setDate(now.toISOString().slice(0, 10));
    setTime(now.toTimeString().slice(0, 5));
    setLocation(`مقر ${branding.organizationName}`);
    setGate("البوابة الرئيسية");
    setPlateLetters("");
    setPlateNumbers("");
    setDescription(
      presetType === "الوقوف الخاطئ"
        ? "مخالفة وقوف خاطئ في موقع أو ممر غير مخصص"
        : ""
    );
    setNotes("");
    setStatus("معتمدة");
    setAttachments([]);
    setAutoWarning(false);
    setIsFormModalOpen(true);
  };

  const openEditModal = (vio: EmployeeViolation) => {
    setEditingViolation(vio);
    setSelectedEmployeeId(vio.employeeId || "external");
    setViolatorName(vio.employeeName || "");
    const isPredefined = VIOLATION_TYPES.includes(vio.type) && vio.type !== "أخرى";
    if (isPredefined) {
      setViolationType(vio.type);
      setCustomType("");
    } else {
      setViolationType("أخرى");
      setCustomType(vio.type === "أخرى" ? "" : vio.type);
    }
    setSeverity(vio.severity);
    setAmountSar(String(vio.amountSar ?? 0));
    setDate(vio.date || new Date().toISOString().slice(0, 10));
    setTime((vio.time || new Date().toTimeString().slice(0, 5)).slice(0, 5));
    setLocation(vio.location || `مقر ${branding.organizationName}`);
    setGate(vio.gate || "");
    setPlateLetters(vio.vehiclePlateLetters || "");
    setPlateNumbers(vio.vehiclePlateNumbers || "");
    setDescription(vio.description || "");
    setNotes(vio.notes || "");
    setStatus(vio.status);
    setAttachments(Array.isArray(vio.attachments) ? vio.attachments : []);
    setAutoWarning(false);
    setIsFormModalOpen(true);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCompressingPhoto(true);
      const dataUrl = await compressViolationPhoto(file);
      setAttachments((prev) => [...prev, dataUrl]);
    } catch (err: any) {
      showToast(err?.message || "تعذر إرفاق الصورة.", "error");
    } finally {
      setCompressingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;

    const resolvedType = (
      violationType === "أخرى" ? customType.trim() : violationType
    ) as ViolationType;
    if (!resolvedType) {
      showToast("يرجى تحديد نوع المخالفة.", "error");
      return;
    }
    const isParkingType = resolvedType === "الوقوف الخاطئ";
    if (isParkingType) {
      if (!violatorName.trim()) {
        showToast("يرجى كتابة اسم المخالف.", "error");
        return;
      }
    } else if (!selectedEmployeeId || selectedEmployeeId === "external") {
      showToast("يرجى اختيار الموظف المخالف.", "error");
      return;
    }
    if (
      isParkingType &&
      (!plateLetters.trim() || !plateNumbers.trim())
    ) {
      showToast("يرجى إدخال أحرف وأرقام لوحة السيارة لمخالفة الوقوف الخاطئ.", "error");
      return;
    }
    if (!description.trim()) {
      showToast("يرجى كتابة تفاصيل المخالفة.", "error");
      return;
    }

    const penalty = severity === "جسيمة" ? 20 : severity === "متوسطة" ? 10 : 5;
    const parsedAmount = Math.max(0, Number(amountSar) || 0);
    const composedPlate = [plateLetters.trim(), plateNumbers.trim()].filter(Boolean).join(" ").trim();
    const matchedEmp =
      selectedEmployeeId && selectedEmployeeId !== "external"
        ? employees.find((emp) => emp.id === selectedEmployeeId)
        : employees.find((emp) => emp.name.trim() === violatorName.trim());
    const payloadEmployeeId = matchedEmp ? matchedEmp.id : "external";
    const payloadViolatorName = isParkingType
      ? violatorName.trim()
      : matchedEmp?.name || violatorName.trim();

    setSubmitting(true);
    try {
      if (editingViolation) {
        const res = await fetch(`/api/violations/${editingViolation.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            employeeId: payloadEmployeeId,
            violatorName: payloadViolatorName,
            employeeName: payloadViolatorName,
            type: resolvedType,
            severity,
            amountSar: parsedAmount,
            penaltyPoints: penalty,
            date,
            time,
            location: location.trim() || `مقر ${branding.organizationName}`,
            gate: gate.trim(),
            vehiclePlateNumbers: plateNumbers.trim(),
            vehiclePlateLetters: plateLetters.trim(),
            vehiclePlate: composedPlate,
            description: description.trim(),
            notes: notes.trim(),
            status,
            attachments,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر تعديل المخالفة.");
        showToast("تم تعديل المخالفة وتحديث التقارير والتقييم تلقائياً.");
      } else {
        const res = await fetch("/api/violations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            employeeId: payloadEmployeeId,
            violatorName: payloadViolatorName,
            employeeName: payloadViolatorName,
            type: resolvedType,
            severity,
            amountSar: parsedAmount,
            penaltyPoints: penalty,
            date,
            time,
            location: location.trim() || `مقر ${branding.organizationName}`,
            gate: gate.trim(),
            vehiclePlateNumbers: plateNumbers.trim(),
            vehiclePlateLetters: plateLetters.trim(),
            vehiclePlate: composedPlate,
            description: description.trim(),
            notes: notes.trim(),
            attachments,
            reportedBy: user?.name || "مشرف السلامة",
            autoIssueWarning: payloadEmployeeId !== "external" ? autoWarning : false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر حفظ المخالفة.");
        showToast(
          payloadEmployeeId !== "external"
            ? "تم تسجيل المخالفة وترحيلها تلقائياً للتقييم الشهري والتقارير."
            : `تم تسجيل المخالفة باسم المخالف (${payloadViolatorName}) في السجل والتقارير.`
        );
      }

      setIsFormModalOpen(false);
      await loadData();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ أثناء الحفظ.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseViolation = async (id: string) => {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/violations/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ status: "مغلقة" }),
      });
      if (!res.ok) throw new Error("فشل إغلاق المخالفة.");
      setSelectedViolation(null);
      showToast("تم تصحيح وإغلاق المخالفة وتحديث التقييم.");
      await loadData();
    } catch {
      showToast("تعذر إغلاق المخالفة.", "error");
    }
  };

  const handleDeleteViolation = async (id: string) => {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/violations/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "تعذر حذف المخالفة.");
      }
      setDeleteConfirmId(null);
      if (selectedViolation?.id === id) setSelectedViolation(null);
      showToast("تم حذف المخالفة وإعادة احتساب التقييم الشهري بنجاح.");
      await loadData();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ أثناء الحذف.", "error");
    }
  };

  const filteredViolations = violations.filter((v) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.type.toLowerCase().includes(q) ||
      v.employeeName.toLowerCase().includes(q) ||
      (v.employeeNumber || "").toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      (v.location || "").toLowerCase().includes(q) ||
      (v.gate || "").toLowerCase().includes(q) ||
      (v.vehiclePlate || "").toLowerCase().includes(q) ||
      (v.vehiclePlateNumbers || "").toLowerCase().includes(q) ||
      (v.vehiclePlateLetters || "").toLowerCase().includes(q);

    if (activeFilter === "parking") return matchesSearch && v.type === "الوقوف الخاطئ";
    if (activeFilter === "open") {
      return matchesSearch && (v.status === "معتمدة" || v.status === "قيد المراجعة");
    }
    if (activeFilter === "closed") {
      return matchesSearch && (v.status === "مغلقة" || v.status === "ملغاة");
    }
    return matchesSearch;
  });

  const parkingCount = violations.filter((v) => v.type === "الوقوف الخاطئ").length;

  return (
    <div
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors"
      dir="rtl"
    >
      {/* 1. TOP APP BAR */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBack}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200 hover:text-white transition-colors cursor-pointer"
            title="رجوع"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
              قائمة المخالفات
            </h2>
            <p className="text-[10px] sm:text-xs text-cyan-200/90">
              {branding.organizationName} · تشمل مخالفات السلامة والوقوف الخاطئ
            </p>
          </div>
        </div>

        {isManager && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => openCreateModal("الوقوف الخاطئ")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-cyan-300/40 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all"
              title="تسجيل مخالفة وقوف خاطئ"
            >
              <ParkingViolationIcon size="sm" />
              <span className="hidden sm:inline">الوقوف الخاطئ</span>
            </button>
            <button
              onClick={() => openCreateModal("مخالفة تعليمات السلامة")}
              className="px-3 py-2 rounded-xl brand-primary-btn text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">إضافة مخالفة</span>
            </button>
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`mx-4 mt-3 p-3 rounded-xl border text-xs text-center font-bold shadow-xs ${
            toast.type === "error"
              ? "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300"
              : "bg-white dark:bg-[#081d33] border-cyan-300 dark:border-cyan-500/40 text-[#0891b2] dark:text-cyan-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* 2. BODY CONTENT */}
      <div className="p-4 sm:p-6 max-w-4xl mx-auto w-full space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="البحث باسم الموظف، نوع المخالفة، البوابة، أو رقم اللوحة..."
            className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        </div>

        {/* Filter Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => setActiveFilter("all")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center border ${
              activeFilter === "all"
                ? "brand-primary-btn border-transparent shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61] hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
            }`}
          >
            الكل ({violations.length})
          </button>
          <button
            onClick={() => setActiveFilter("parking")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 border ${
              activeFilter === "parking"
                ? "brand-primary-btn border-transparent shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61] hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>الوقوف الخاطئ ({parkingCount})</span>
          </button>
          <button
            onClick={() => setActiveFilter("open")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center border ${
              activeFilter === "open"
                ? "brand-primary-btn border-transparent shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61] hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
            }`}
          >
            مفتوحة / معتمدة
          </button>
          <button
            onClick={() => setActiveFilter("closed")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center border ${
              activeFilter === "closed"
                ? "brand-primary-btn border-transparent shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61] hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
            }`}
          >
            مغلقة / ملغاة
          </button>
        </div>

        {/* Violations Cards List */}
        {loading ? (
          <div className="p-8 text-center bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 text-xs text-slate-500">
            جارٍ تحميل سجل المخالفات...
          </div>
        ) : filteredViolations.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 text-slate-400 shadow-xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 dark:text-emerald-400 mx-auto mb-2" />
            <div className="font-bold text-sm text-slate-800 dark:text-slate-100">
              لا توجد مخالفات مسجلة في هذا القسم
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              المنظومة في حالة التزام وانضباط عالي.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {filteredViolations.map((vio) => {
              const isOpen = vio.status === "معتمدة" || vio.status === "قيد المراجعة";
              const isParking = vio.type === "الوقوف الخاطئ";
              const hasPhoto = Array.isArray(vio.attachments) && vio.attachments.length > 0;
              return (
                <div
                  key={vio.id}
                  className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs transition-all hover:border-[#0891b2] dark:hover:border-cyan-400/50 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {isParking ? (
                        <ParkingViolationIcon size="md" />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-rose-100/80 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                          {vio.type}
                        </h4>
                        <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 mt-0.5 flex items-center gap-1 flex-wrap">
                          <User className="w-3.5 h-3.5" />
                          <span>
                            {vio.type === "الوقوف الخاطئ" || vio.employeeId === "external"
                              ? `المخالف: ${vio.employeeName}`
                              : vio.employeeName}
                          </span>
                          {vio.employeeId && vio.employeeId !== "external" && vio.employeeNumber ? (
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              ({vio.employeeNumber})
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#184468]">
                              تسجيل يدوي
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border shrink-0 ${
                        isOpen
                          ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                          : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                      }`}
                    >
                      {vio.status}
                    </span>
                  </div>

                  {(vio.location || vio.gate || vio.vehiclePlateLetters || vio.vehiclePlateNumbers) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {(vio.location || vio.gate) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-xl">
                          <MapPin className="w-3 h-3 text-[#0891b2] dark:text-cyan-400" />
                          <span>
                            {vio.location}
                            {vio.gate ? ` — ${vio.gate}` : ""}
                          </span>
                        </span>
                      )}
                      {(vio.vehiclePlateLetters || vio.vehiclePlateNumbers) && (
                        <VehiclePlateBadge
                          letters={vio.vehiclePlateLetters}
                          numbers={vio.vehiclePlateNumbers}
                          compact
                        />
                      )}
                    </div>
                  )}

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {vio.description}
                  </p>

                  {vio.notes && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-lg px-2.5 py-1.5 border border-[#cadce9] dark:border-[#163d61]">
                      <span className="font-bold text-slate-700 dark:text-white">ملاحظة: </span>
                      {vio.notes}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2.5 font-mono" dir="ltr">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                        {vio.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                        {vio.time}
                      </span>
                      {hasPhoto && (
                        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-sans font-bold">
                          <ImageIcon className="w-3.5 h-3.5" />
                          صورة
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedViolation(vio)}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>التفاصيل</span>
                      </button>
                      {isManager && (
                        <>
                          <button
                            onClick={() => openEditModal(vio)}
                            className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 cursor-pointer"
                            title="تعديل المخالفة"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirmId(vio.id)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                            title="حذف المخالفة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. BOTTOM BUTTONS (Manager only) */}
        {isManager && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              onClick={() => openCreateModal("الوقوف الخاطئ")}
              className="h-12 bg-gradient-to-l from-[#0a2540] to-[#0891b2] hover:opacity-95 active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <ParkingViolationIcon size="sm" />
              <span>تسجيل مخالفة الوقوف الخاطئ</span>
            </button>
            <button
              onClick={() => openCreateModal("مخالفة تعليمات السلامة")}
              className="h-12 brand-primary-btn active:scale-[0.99] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة مخالفة أخرى</span>
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM WAVE */}
      <div className="relative w-full h-16 overflow-hidden pointer-events-none mt-auto">
        <svg
          className="absolute bottom-0 w-full h-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill={branding.secondaryColor || "#0891b2"}
            fillOpacity="0.16"
            d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
          />
        </svg>
      </div>

      {/* DETAIL MODAL */}
      {selectedViolation && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden max-h-[90vh] flex flex-col">
            <div className="brand-header-bg border-b border-cyan-400/35 px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div>
                <span className="text-[10px] font-mono text-cyan-200">{selectedViolation.code}</span>
                <h4 className="font-bold text-sm">تفاصيل المخالفة</h4>
              </div>
              <button
                onClick={() => setSelectedViolation(null)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              <div className="p-3.5 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-black text-rose-700 dark:text-rose-400 text-sm flex items-center gap-2">
                    {selectedViolation.type === "الوقوف الخاطئ" && (
                      <ParkingViolationIcon size="sm" />
                    )}
                    <span>{selectedViolation.type}</span>
                  </div>
                  {(selectedViolation.vehiclePlateLetters ||
                    selectedViolation.vehiclePlateNumbers) && (
                    <VehiclePlateBadge
                      letters={selectedViolation.vehiclePlateLetters}
                      numbers={selectedViolation.vehiclePlateNumbers}
                      compact
                    />
                  )}
                </div>
                <div className="flex justify-between">
                  <span>
                    {selectedViolation.type === "الوقوف الخاطئ" || selectedViolation.employeeId === "external"
                      ? "اسم المخالف:"
                      : "الموظف:"}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedViolation.employeeName}
                    {selectedViolation.employeeId && selectedViolation.employeeId !== "external" && selectedViolation.employeeNumber
                      ? ` (${selectedViolation.employeeNumber})`
                      : " (تسجيل يدوي)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>التاريخ والوقت:</span>
                  <span className="font-mono font-bold" dir="ltr">
                    {selectedViolation.date} — {selectedViolation.time}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>الموقع والبوابة:</span>
                  <span className="font-semibold">
                    {selectedViolation.location}
                    {selectedViolation.gate ? ` — ${selectedViolation.gate}` : ""}
                  </span>
                </div>
                {(selectedViolation.vehiclePlateLetters ||
                  selectedViolation.vehiclePlateNumbers) && (
                  <div className="flex justify-between">
                    <span>لوحة المركبة:</span>
                    <span className="font-bold">
                      {selectedViolation.vehiclePlateLetters || "---"} |{" "}
                      <span className="font-mono">
                        {selectedViolation.vehiclePlateNumbers || "---"}
                      </span>
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>الخصم في التقييم الشهري:</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    -{selectedViolation.penaltyPoints} نقطة
                  </span>
                </div>
                <div className="pt-2 border-t border-[#cadce9] dark:border-[#163d61]">
                  <div className="font-bold text-slate-900 dark:text-white mb-0.5">التفاصيل:</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {selectedViolation.description}
                  </p>
                </div>
                {selectedViolation.notes && (
                  <div className="pt-2 border-t border-[#cadce9] dark:border-[#163d61]">
                    <div className="font-bold text-slate-900 dark:text-white mb-0.5">ملاحظات:</div>
                    <p className="text-slate-600 dark:text-slate-300">{selectedViolation.notes}</p>
                  </div>
                )}
              </div>

              {Array.isArray(selectedViolation.attachments) &&
                selectedViolation.attachments.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
                      الصورة التوثيقية للمخالفة:
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {selectedViolation.attachments.map((src, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setZoomedPhoto(src)}
                          className="rounded-xl overflow-hidden border border-[#cadce9] dark:border-cyan-500/30 aspect-video cursor-pointer"
                        >
                          <img src={src} alt={`توثيق ${i + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              <div className="flex flex-wrap gap-2 pt-2">
                {isManager && (
                  <>
                    <button
                      onClick={() => {
                        const target = selectedViolation;
                        setSelectedViolation(null);
                        openEditModal(target);
                      }}
                      className="flex-1 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      تعديل
                    </button>
                    {(selectedViolation.status === "معتمدة" ||
                      selectedViolation.status === "قيد المراجعة") && (
                      <button
                        onClick={() => handleCloseViolation(selectedViolation.id)}
                        className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        تصحيح وإغلاق
                      </button>
                    )}
                    <button
                      onClick={() => setDeleteConfirmId(selectedViolation.id)}
                      className="px-3 py-2 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      حذف
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSelectedViolation(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT VIOLATION MODAL */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-lg shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right max-h-[90vh] overflow-hidden flex flex-col">
            <div className="brand-header-bg border-b border-cyan-400/35 px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <h4 className="font-bold text-sm">
                {editingViolation ? `تعديل مخالفة (${editingViolation.code})` : "تسجيل مخالفة جديدة"}
              </h4>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-5 space-y-3 text-xs overflow-y-auto">
              {violationType === "الوقوف الخاطئ" ? (
                <div className="space-y-2">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                      اسم المخالف *
                    </label>
                    <input
                      type="text"
                      required
                      list="violations-violator-suggestions"
                      value={violatorName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setViolatorName(val);
                        const match = employees.find((emp) => emp.name.trim() === val.trim());
                        setSelectedEmployeeId(match ? match.id : "external");
                      }}
                      placeholder="اكتب اسم المخالف يدوياً (موظف، زائر، متعاقد...)"
                      className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                    <datalist id="violations-violator-suggestions">
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.name}>
                          {emp.employeeId}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  {employees.length > 0 && (
                    <div className="flex items-center justify-between gap-2 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] rounded-xl px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold shrink-0">
                        أو اختر من السجل (اختياري):
                      </span>
                      <select
                        value={selectedEmployeeId !== "external" ? selectedEmployeeId : ""}
                        onChange={(e) => {
                          const pickedId = e.target.value;
                          if (!pickedId) {
                            setSelectedEmployeeId("external");
                            return;
                          }
                          const emp = employees.find((item) => item.id === pickedId);
                          setSelectedEmployeeId(pickedId);
                          if (emp) setViolatorName(emp.name);
                        }}
                        className="bg-transparent text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 focus:outline-none max-w-[180px]"
                      >
                        <option value="">-- إدخال يدوي حر --</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.employeeId})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    اسم الموظف المخالف
                  </label>
                  <select
                    required
                    value={selectedEmployeeId === "external" ? "" : selectedEmployeeId}
                    onChange={(e) => {
                      const pickedId = e.target.value;
                      setSelectedEmployeeId(pickedId);
                      const emp = employees.find((item) => item.id === pickedId);
                      if (emp) setViolatorName(emp.name);
                    }}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="">-- اختر الموظف --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    نوع المخالفة
                  </label>
                  <select
                    value={violationType}
                    onChange={(e) => {
                      const next = e.target.value as ViolationType;
                      setViolationType(next);
                      if (next === "الوقوف الخاطئ" && !description.trim()) {
                        setDescription("مخالفة وقوف خاطئ في موقع أو ممر غير مخصص");
                      }
                      if (next !== "الوقوف الخاطئ" && (!selectedEmployeeId || selectedEmployeeId === "external")) {
                        setSelectedEmployeeId(employees[0]?.id || "");
                        if (employees[0]) setViolatorName(employees[0].name);
                      }
                    }}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    {VIOLATION_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    مبلغ المخالفة (ريال سعودي)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={amountSar}
                    onChange={(e) => setAmountSar(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-[#0891b2] dark:text-cyan-300 focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              {violationType === "أخرى" && (
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    نوع المخالفة المخصص
                  </label>
                  <input
                    type="text"
                    required
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                    placeholder="اكتب نوع المخالفة..."
                    className="w-full bg-amber-50/70 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 rounded-xl p-2.5 text-xs"
                  />
                </div>
              )}

              {violationType === "الوقوف الخاطئ" && (
                <div className="p-3.5 rounded-2xl bg-cyan-50/80 dark:bg-[#0b2540] border border-cyan-300/70 dark:border-cyan-400/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ParkingViolationIcon size="md" />
                      <div>
                        <div className="font-black text-[#0a2540] dark:text-white text-xs">
                          بيانات المركبة — الوقوف الخاطئ
                        </div>
                        <div className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-semibold">
                          تسجيل أحرف وأرقام لوحة السيارة
                        </div>
                      </div>
                    </div>
                    {(plateLetters || plateNumbers) && (
                      <VehiclePlateBadge
                        letters={plateLetters}
                        numbers={plateNumbers}
                        compact
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                        أحرف لوحة السيارة *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={10}
                        value={plateLetters}
                        onChange={(e) => setPlateLetters(e.target.value)}
                        placeholder="مثال: أ ب ج"
                        className="w-full bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/40 rounded-xl p-2 text-xs text-center font-bold tracking-widest text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                        أرقام لوحة السيارة *
                      </label>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={8}
                        value={plateNumbers}
                        onChange={(e) =>
                          setPlateNumbers(e.target.value.replace(/[^\d٠-٩]/g, ""))
                        }
                        placeholder="مثال: 1234"
                        dir="ltr"
                        className="w-full bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/40 rounded-xl p-2 text-xs text-center font-mono font-black tracking-widest text-[#0891b2] dark:text-cyan-300"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    تاريخ المخالفة
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    dir="ltr"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    وقت المخالفة
                  </label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    dir="ltr"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Location & Gate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    الموقع
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="المبنى / المواقف..."
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    البوابة
                  </label>
                  <input
                    type="text"
                    list="violations-gate-list"
                    value={gate}
                    onChange={(e) => setGate(e.target.value)}
                    placeholder="مثال: البوابة الرئيسية"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <datalist id="violations-gate-list">
                    {QUICK_GATES.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  درجة الجسامة
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["بسيطة", "متوسطة", "جسيمة"] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverity(sev)}
                      className={`py-1.5 rounded-lg font-bold text-center border cursor-pointer transition-colors ${
                        severity === sev
                          ? "bg-[#0891b2] text-white border-[#0891b2]"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#163d61]"
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              {editingViolation && (
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    حالة المخالفة
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EmployeeViolation["status"])}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="معتمدة">معتمدة</option>
                    <option value="قيد المراجعة">قيد المراجعة</option>
                    <option value="مغلقة">مغلقة</option>
                    <option value="ملغاة">ملغاة</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  تفاصيل ووصف المخالفة
                </label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="وصف دقيق لما تم رصده..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات إضافية (اختياري)..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400"
                />
              </div>

              {/* Documentary Photo Upload */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                  صورة توثيقية للمخالفة
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={compressingPhoto}
                    className="px-3 py-2 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>التقاط بالكاميرا</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={compressingPhoto}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#184468] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>اختيار من الألبوم</span>
                  </button>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />

                {compressingPhoto && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                    جارٍ معالجة الصورة...
                  </p>
                )}

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {attachments.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#cadce9] dark:border-cyan-500/30"
                      >
                        <img src={src} alt="توثيق" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!editingViolation && (
                <label className="flex items-center gap-2 cursor-pointer pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={autoWarning}
                    onChange={(e) => setAutoWarning(e.target.checked)}
                    className="rounded text-[#0891b2] focus:ring-[#0891b2]"
                  />
                  <span>إصدار إنذار رسمي مرتبط آلياً بهذه المخالفة</span>
                </label>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={submitting || compressingPhoto}
                  className="flex-1 py-2.5 brand-primary-btn rounded-xl font-bold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? "جارٍ الحفظ..."
                    : editingViolation
                    ? "حفظ التعديلات"
                    : "حفظ واعتماد المخالفة"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmId && isManager && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-rose-200 dark:border-rose-500/40 text-right space-y-3">
            <h4 className="font-black text-sm text-rose-700 dark:text-rose-300">
              تأكيد حذف المخالفة
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف هذه المخالفة نهائياً؟ سيتم تحديث التقارير والتقييم الشهري للموظف تلقائياً.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => handleDeleteViolation(deleteConfirmId)}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                نعم، حذف نهائي
              </button>
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2 bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHOTO LIGHTBOX */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <button
            onClick={() => setZoomedPhoto(null)}
            className="absolute top-4 left-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedPhoto}
            alt="توثيق المخالفة"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
