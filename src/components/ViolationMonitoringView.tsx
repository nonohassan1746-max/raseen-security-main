import React, { useState, useEffect, useRef } from "react";
import {
  AlertOctagon,
  Search,
  Plus,
  ChevronLeft,
  X,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Camera,
  Image as ImageIcon,
  Edit3,
  Trash2,
  Printer,
  Download,
  Bell,
  BellRing,
  ShieldCheck,
  FileText,
  Lock,
  Eye,
  Coins,
  MapPin,
  Car,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useWebPush } from "../hooks/useWebPush";
import { EmployeeViolation, ViolationType } from "../types";
import {
  ParkingViolationIcon,
  VehiclePlateBadge,
  compressViolationPhoto,
} from "./ParkingViolationBadge";
import { useSyncRefresh } from "../utils/syncBus";

interface ViolationMonitoringViewProps {
  onBack?: () => void;
  focusedViolationId?: string | null;
  onClearFocusedViolation?: () => void;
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

export const ViolationMonitoringView: React.FC<ViolationMonitoringViewProps> = ({
  onBack,
  focusedViolationId,
  onClearFocusedViolation,
}) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";
  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    loading: pushLoading,
    statusMessage: pushMessage,
    subscribeToPush,
    clearStatusMessage,
  } = useWebPush();

  const [violations, setViolations] = useState<EmployeeViolation[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<"manage" | "ledger">("manage");

  // Search & filters
  const [searchTerm, setSearchTerm] = useState("");
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Ledger selection
  const [selectedLedgerEmployeeId, setSelectedLedgerEmployeeId] = useState<string>("");

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingViolation, setEditingViolation] = useState<EmployeeViolation | null>(null);
  const [detailViolation, setDetailViolation] = useState<EmployeeViolation | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form state
  const [formEmployeeId, setFormEmployeeId] = useState("");
  const [formViolatorName, setFormViolatorName] = useState("");
  const [formType, setFormType] = useState<ViolationType>("الوقوف الخاطئ");
  const [formCustomType, setFormCustomType] = useState("");
  const [formSeverity, setFormSeverity] = useState<"بسيطة" | "متوسطة" | "جسيمة">("بسيطة");
  const [formAmountSar, setFormAmountSar] = useState<string>("100");
  const [formDate, setFormDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [formTime, setFormTime] = useState<string>(new Date().toTimeString().slice(0, 5));
  const [formLocation, setFormLocation] = useState("مقر المنشأة الرئيسي");
  const [formGate, setFormGate] = useState("البوابة الرئيسية");
  const [formPlateLetters, setFormPlateLetters] = useState("");
  const [formPlateNumbers, setFormPlateNumbers] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formStatus, setFormStatus] = useState<EmployeeViolation["status"]>("معتمدة");
  const [formAttachments, setFormAttachments] = useState<string[]>([]);
  const [formAutoWarning, setFormAutoWarning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const authHeaders: Record<string, string> = {
    "x-user-role": user?.role || "",
    "x-user-id": user?.id || "",
  };

  const loadData = async (silent = false) => {
    if (!user) return;
    try {
      if (!silent) setLoading(true);
      const requests: Promise<Response>[] = [
        fetch(`/api/violations?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`, {
          cache: "no-store",
          headers: authHeaders,
        }),
      ];
      if (isManager) {
        requests.push(fetch("/api/employees", { cache: "no-store" }));
      }
      const [vRes, eRes] = await Promise.all(requests);
      if (vRes.ok) {
        const vData = await vRes.json();
        const rawList: EmployeeViolation[] = Array.isArray(vData.violations) ? vData.violations : [];
        // Defense-in-depth client privacy filter
        const scopedList = isManager
          ? rawList
          : rawList.filter(
              (v) => v.employeeId === user.id || (user.employeeId && v.employeeNumber === user.employeeId)
            );
        setViolations(scopedList);
        setDetailViolation((prev) =>
          prev ? scopedList.find((v) => v.id === prev.id) || null : null
        );
      }
      if (eRes && eRes.ok) {
        const eData = await eRes.json();
        const nonManagerEmps = (eData.employees || []).filter(
          (e: any) => e.role !== "manager" && !e.isArchived && e.status === "active"
        );
        setEmployees(nonManagerEmps);
        if (!selectedLedgerEmployeeId && nonManagerEmps.length > 0) {
          setSelectedLedgerEmployeeId(nonManagerEmps[0].id);
        }
      }
    } catch {
      if (!silent) showToast("تعذر تحميل سجل المخالفات.", "error");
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

  // Deep-link from push notification or header bell notification
  useEffect(() => {
    if (!focusedViolationId || !user) return;

    const existing = violations.find((v) => v.id === focusedViolationId);
    if (existing) {
      setDetailViolation(existing);
      onClearFocusedViolation?.();
      return;
    }

    if (!loading) {
      fetch(
        `/api/violations/${encodeURIComponent(focusedViolationId)}?role=${encodeURIComponent(
          user.role
        )}&userId=${encodeURIComponent(user.id)}`,
        { headers: authHeaders }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.violation) {
            setDetailViolation(data.violation);
          } else {
            showToast("المخالفة المطلوبة غير متوفرة أو لا تملك صلاحية عرضها.", "error");
          }
        })
        .catch(() => {})
        .finally(() => {
          onClearFocusedViolation?.();
        });
    }
  }, [focusedViolationId, violations, loading, user?.id]);

  const openCreateModal = (presetType: ViolationType = "مخالفة تعليمات السلامة") => {
    const now = new Date();
    setEditingViolation(null);
    if (presetType === "الوقوف الخاطئ") {
      setFormEmployeeId("external");
      setFormViolatorName("");
    } else {
      setFormEmployeeId(employees[0]?.id || "");
      setFormViolatorName(employees[0]?.name || "");
    }
    setFormType(presetType);
    setFormCustomType("");
    setFormSeverity("بسيطة");
    setFormAmountSar("100");
    setFormDate(now.toISOString().slice(0, 10));
    setFormTime(now.toTimeString().slice(0, 5));
    setFormLocation(`مقر ${branding.organizationName}`);
    setFormGate("البوابة الرئيسية");
    setFormPlateLetters("");
    setFormPlateNumbers("");
    setFormDescription(
      presetType === "الوقوف الخاطئ"
        ? "مخالفة وقوف خاطئ في موقع أو ممر غير مخصص"
        : ""
    );
    setFormNotes("");
    setFormStatus("معتمدة");
    setFormAttachments([]);
    setFormAutoWarning(false);
    setIsFormModalOpen(true);
  };

  const openEditModal = (vio: EmployeeViolation) => {
    setEditingViolation(vio);
    setFormEmployeeId(vio.employeeId || "external");
    setFormViolatorName(vio.employeeName || "");
    const isPredefined = VIOLATION_TYPES.includes(vio.type) && vio.type !== "أخرى";
    if (isPredefined) {
      setFormType(vio.type);
      setFormCustomType("");
    } else {
      setFormType("أخرى");
      setFormCustomType(vio.type === "أخرى" ? "" : vio.type);
    }
    setFormSeverity(vio.severity);
    setFormAmountSar(String(vio.amountSar ?? 0));
    setFormDate(vio.date || new Date().toISOString().slice(0, 10));
    setFormTime((vio.time || new Date().toTimeString().slice(0, 5)).slice(0, 5));
    setFormLocation(vio.location || `مقر ${branding.organizationName}`);
    setFormGate(vio.gate || "");
    setFormPlateLetters(vio.vehiclePlateLetters || "");
    setFormPlateNumbers(vio.vehiclePlateNumbers || "");
    setFormDescription(vio.description || "");
    setFormNotes(vio.notes || "");
    setFormStatus(vio.status);
    setFormAttachments(Array.isArray(vio.attachments) ? vio.attachments : []);
    setFormAutoWarning(false);
    setIsFormModalOpen(true);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCompressingPhoto(true);
      const dataUrl = await compressViolationPhoto(file);
      setFormAttachments((prev) => [...prev, dataUrl]);
    } catch (err: any) {
      showToast(err?.message || "تعذر معالجة الصورة المرفقة.", "error");
    } finally {
      setCompressingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSaveViolation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;
    const resolvedType = (formType === "أخرى" ? formCustomType.trim() : formType) as ViolationType;
    if (!resolvedType) {
      showToast("يرجى كتابة نوع المخالفة عند اختيار (أخرى).", "error");
      return;
    }
    const isParkingType = resolvedType === "الوقوف الخاطئ";
    if (isParkingType) {
      if (!formViolatorName.trim()) {
        showToast("يرجى كتابة اسم المخالف.", "error");
        return;
      }
    } else if (!formEmployeeId || formEmployeeId === "external") {
      showToast("يرجى اختيار الموظف المعني بالاسم والرقم الوظيفي.", "error");
      return;
    }
    if (isParkingType && (!formPlateNumbers.trim() || !formPlateLetters.trim())) {
      showToast("يرجى إدخال أحرف وأرقام لوحة السيارة لمخالفة الوقوف الخاطئ.", "error");
      return;
    }
    if (!formDescription.trim()) {
      showToast("يرجى إدخال تفاصيل المخالفة.", "error");
      return;
    }
    const parsedAmount = Math.max(0, Number(formAmountSar) || 0);
    const penaltyPoints = formSeverity === "جسيمة" ? 20 : formSeverity === "متوسطة" ? 10 : 5;
    const composedPlate = [formPlateLetters.trim(), formPlateNumbers.trim()].filter(Boolean).join(" ").trim();
    const matchedEmp =
      formEmployeeId && formEmployeeId !== "external"
        ? employees.find((emp) => emp.id === formEmployeeId)
        : employees.find((emp) => emp.name.trim() === formViolatorName.trim());
    const payloadEmployeeId = matchedEmp ? matchedEmp.id : "external";
    const payloadViolatorName = isParkingType
      ? formViolatorName.trim()
      : matchedEmp?.name || formViolatorName.trim();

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
            severity: formSeverity,
            amountSar: parsedAmount,
            penaltyPoints,
            date: formDate,
            time: formTime,
            location: formLocation.trim() || `مقر ${branding.organizationName}`,
            gate: formGate.trim(),
            vehiclePlateNumbers: formPlateNumbers.trim(),
            vehiclePlateLetters: formPlateLetters.trim(),
            vehiclePlate: composedPlate,
            description: formDescription.trim(),
            notes: formNotes.trim(),
            status: formStatus,
            attachments: formAttachments,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل تعديل المخالفة.");
        showToast("تم تحديث بيانات المخالفة والتقارير بنجاح.");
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
            severity: formSeverity,
            amountSar: parsedAmount,
            penaltyPoints,
            date: formDate,
            time: formTime,
            location: formLocation.trim() || `مقر ${branding.organizationName}`,
            gate: formGate.trim(),
            vehiclePlateNumbers: formPlateNumbers.trim(),
            vehiclePlateLetters: formPlateLetters.trim(),
            vehiclePlate: composedPlate,
            description: formDescription.trim(),
            notes: formNotes.trim(),
            reportedBy: user?.name || "إدارة الأمن والسلامة",
            attachments: formAttachments,
            autoIssueWarning: payloadEmployeeId !== "external" ? formAutoWarning : false,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "فشل رصد المخالفة.");
        const vName = data.violation?.employeeName || payloadViolatorName;
        showToast(
          data.violation?.employeeId && data.violation.employeeId !== "external"
            ? `تم رصد المخالفة باسم (${vName}) وترحيلها للتقييم الشهري مع إشعار فوري.`
            : `تم تسجيل مخالفة (${resolvedType}) باسم المخالف (${vName}) في السجل والتقارير.`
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
      if (detailViolation?.id === id) setDetailViolation(null);
      showToast("تم حذف المخالفة من السجل بنجاح.");
      await loadData();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ أثناء الحذف.", "error");
    }
  };

  // Filtered list for manage/personal tab
  const filteredViolations = violations.filter((v) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery =
      !q ||
      v.employeeName.toLowerCase().includes(q) ||
      v.employeeNumber.toLowerCase().includes(q) ||
      v.type.toLowerCase().includes(q) ||
      v.code.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      (v.location || "").toLowerCase().includes(q) ||
      (v.gate || "").toLowerCase().includes(q) ||
      (v.vehiclePlate || "").toLowerCase().includes(q) ||
      (v.vehiclePlateNumbers || "").toLowerCase().includes(q) ||
      (v.vehiclePlateLetters || "").toLowerCase().includes(q);
    const matchesEmployee =
      !isManager || filterEmployeeId === "all" || v.employeeId === filterEmployeeId;
    const matchesStatus = filterStatus === "all" || v.status === filterStatus;
    return matchesQuery && matchesEmployee && matchesStatus;
  });

  // Financial & count KPIs
  const activeNonCancelled = violations.filter((v) => v.status !== "ملغاة");
  const totalSarAmount = activeNonCancelled.reduce(
    (sum, v) => sum + (Number(v.amountSar) || 0),
    0
  );
  const affectedEmployeesCount = new Set(violations.map((v) => v.employeeId)).size;

  // Per-employee summaries for manager ledger
  const employeeLedgers = employees.map((emp) => {
    const empViolations = violations.filter(
      (v) => v.employeeId === emp.id || v.employeeNumber === emp.employeeId
    );
    const empActive = empViolations.filter((v) => v.status !== "ملغاة");
    const empTotalSar = empActive.reduce((sum, v) => sum + (Number(v.amountSar) || 0), 0);
    return {
      employee: emp,
      violations: empViolations,
      count: empViolations.length,
      totalSar: empTotalSar,
    };
  });

  const activeLedger =
    employeeLedgers.find((l) => l.employee.id === selectedLedgerEmployeeId) || employeeLedgers[0];

  const handleExportEmployeeCsv = () => {
    if (!activeLedger) return;
    const { employee, violations: list, totalSar } = activeLedger;
    const headers = [
      "رقم المخالفة",
      "اسم الموظف",
      "الرقم الوظيفي",
      "نوع المخالفة",
      "الموقع",
      "البوابة",
      "لوحة المركبة",
      "المبلغ (ريال سعودي)",
      "الجسامة",
      "التاريخ",
      "الوقت",
      "الحالة",
      "التفاصيل",
      "ملاحظات",
    ];
    const escapeCsv = (val: any) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = list.map((v) =>
      [
        v.code,
        v.employeeName,
        v.employeeNumber,
        v.type,
        v.location,
        v.gate || "",
        v.vehiclePlate || [v.vehiclePlateLetters, v.vehiclePlateNumbers].filter(Boolean).join(" "),
        Number(v.amountSar) || 0,
        v.severity,
        v.date,
        v.time,
        v.status,
        v.description,
        v.notes || "",
      ]
        .map(escapeCsv)
        .join(",")
    );
    rows.push(
      ["الإجمالي الكلي", employee.name, employee.employeeId, `${list.length} مخالفة`, "", "", "", totalSar, "", "", "", "", "", ""]
        .map(escapeCsv)
        .join(",")
    );
    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `تقرير_مخالفات_${employee.employeeId}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col font-sans overflow-y-auto pb-24 select-none transition-colors" dir="rtl">
      {/* TOP BAR */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30 border-b-2 border-cyan-400/50 print:hidden">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              onClick={onBack}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200 hover:text-white transition-colors cursor-pointer"
              title="رجوع"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-cyan-300" />
              <span>{isManager ? "رصد المخالفات وإدارة السجلات الخاصة" : "سجل مخالفاتي الشخصية"}</span>
            </h2>
            <p className="text-[10px] sm:text-xs text-cyan-200/90">
              {isManager
                ? "رصد المخالفات المالية والإدارية وإرسال إشعار فوري خاص للموظف المعني فقط"
                : `سجل خاص بالموظف: ${user?.name} (${user?.employeeId})`}
            </p>
          </div>
        </div>

        {isManager && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openCreateModal("الوقوف الخاطئ")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-cyan-300/40 text-white text-xs font-black flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
              title="رصد مخالفة وقوف خاطئ"
            >
              <ParkingViolationIcon size="sm" />
              <span className="hidden sm:inline">وقوف خاطئ</span>
            </button>
            <button
              onClick={() => openCreateModal("مخالفة تعليمات السلامة")}
              className="px-3 py-2 rounded-xl brand-primary-btn text-xs font-black flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>رصد مخالفة جديدة</span>
            </button>
          </div>
        )}
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`mx-4 mt-3 p-3 rounded-xl border text-xs font-bold text-center shadow-xs print:hidden ${
            toast.type === "error"
              ? "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-300"
              : "bg-white dark:bg-[#081d33] border-cyan-300 dark:border-cyan-500/40 text-[#0891b2] dark:text-cyan-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="p-4 sm:p-6 max-w-6xl mx-auto w-full space-y-4">
        {/* PUSH NOTIFICATION ACTIVATION BANNER */}
        {pushSupported && !pushSubscribed && (
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs print:hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-950 dark:text-amber-200">
                  تفعيل إشعارات الجوال الفورية الخاصة
                </h4>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/90 mt-0.5">
                  فعّل الإشعارات ليصلك تنبيه فوري على الجوال عند رصد أي مخالفة باسمك حتى لو كان التطبيق مغلقاً.
                </p>
              </div>
            </div>
            <button
              onClick={subscribeToPush}
              disabled={pushLoading}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shrink-0 cursor-pointer transition-all"
            >
              {pushLoading ? "جارٍ التفعيل..." : "تفعيل الإشعارات الآن"}
            </button>
          </div>
        )}

        {pushMessage && (
          <div className="bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-xl px-3.5 py-2 text-xs text-[#0891b2] dark:text-cyan-200 font-semibold flex items-center justify-between print:hidden">
            <span>{pushMessage}</span>
            <button onClick={clearStatusMessage} className="text-[#0891b2] dark:text-cyan-300 hover:opacity-80 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* PRIVACY NOTICE FOR EMPLOYEE */}
        {!isManager && (
          <div className="bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
            <div className="w-9 h-9 rounded-xl bg-[#0a2540] dark:bg-[#06182c] border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-black text-[#0a2540] dark:text-white">
                سجل خاص ومشفر لحسابك ({user?.employeeId})
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                تعرض هذه الصفحة المخالفات المسجلة على رقمك الوظيفي فقط ولا يمكن لأي موظف آخر الاطلاع عليها.
              </p>
            </div>
          </div>
        )}

        {/* KPI CARDS */}
        <div className={`grid grid-cols-2 ${isManager ? "lg:grid-cols-4" : "lg:grid-cols-2"} gap-3 print:hidden`}>
          <div className="bg-white dark:bg-[#081d33] rounded-2xl p-4 border border-[#cadce9] dark:border-cyan-500/25 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold">
              <span>{isManager ? "إجمالي المخالفات المرصودة" : "مخالفاتي المسجلة"}</span>
              <AlertOctagon className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">
              {violations.length}
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] rounded-2xl p-4 border border-amber-200 dark:border-amber-500/30 shadow-xs">
            <div className="flex items-center justify-between text-amber-800 dark:text-amber-300 text-[11px] font-bold">
              <span>{isManager ? "إجمالي مبالغ المخالفات" : "إجمالي مبالغ مخالفاتي"}</span>
              <Coins className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            </div>
            <div className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 mt-1.5 font-mono tabular-nums">
              {totalSarAmount.toLocaleString("en-US")}{" "}
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400">ريال</span>
            </div>
          </div>

          {isManager && (
            <>
              <div className="bg-white dark:bg-[#081d33] rounded-2xl p-4 border border-[#cadce9] dark:border-cyan-500/25 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold">
                  <span>الموظفون المسجل عليهم مخالفات</span>
                  <User className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 font-mono tabular-nums">
                  {affectedEmployeesCount}
                </div>
              </div>

              <div className="bg-white dark:bg-[#081d33] rounded-2xl p-4 border border-rose-200 dark:border-rose-500/30 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-bold">
                  <span>المخالفات النشطة / المعتمدة</span>
                  <ShieldCheck className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                </div>
                <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5 font-mono tabular-nums">
                  {violations.filter((v) => v.status === "معتمدة" || v.status === "قيد المراجعة").length}
                </div>
              </div>
            </>
          )}
        </div>

        {/* MANAGER SUB-TABS */}
        {isManager && (
          <div className="flex items-center gap-2 bg-white dark:bg-[#081d33] p-1.5 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs print:hidden">
            <button
              onClick={() => setActiveSubTab("manage")}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSubTab === "manage"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
              }`}
            >
              <AlertOctagon className="w-4 h-4" />
              <span>رصد وإدارة المخالفات</span>
            </button>
            <button
              onClick={() => setActiveSubTab("ledger")}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSubTab === "ledger"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>سجل المخالفات والتقارير لكل موظف</span>
            </button>
          </div>
        )}

        {/* TAB 1: VIOLATIONS LIST (Manager Manage OR Employee Personal View) */}
        {(!isManager || activeSubTab === "manage") && (
          <div className="space-y-3">
            {/* Search & Filters */}
            <div className="bg-white dark:bg-[#081d33] rounded-2xl p-3.5 border border-[#cadce9] dark:border-cyan-500/25 shadow-xs flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    isManager
                      ? "بحث باسم الموظف، الرقم الوظيفي، نوع المخالفة..."
                      : "ابحث في مخالفاتك..."
                  }
                  className="w-full h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              </div>

              {isManager && (
                <select
                  value={filterEmployeeId}
                  onChange={(e) => setFilterEmployeeId(e.target.value)}
                  className="h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                >
                  <option value="all">جميع الموظفين</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.employeeId})
                    </option>
                  ))}
                </select>
              )}

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-10 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              >
                <option value="all">جميع الحالات</option>
                <option value="معتمدة">معتمدة</option>
                <option value="قيد المراجعة">قيد المراجعة</option>
                <option value="مغلقة">مغلقة</option>
                <option value="ملغاة">ملغاة</option>
              </select>
            </div>

            {/* Cards Grid / List */}
            {loading ? (
              <div className="bg-white dark:bg-[#081d33] rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-[#cadce9] dark:border-cyan-500/25">
                جارٍ تحميل سجل المخالفات...
              </div>
            ) : filteredViolations.length === 0 ? (
              <div className="bg-white dark:bg-[#081d33] rounded-2xl p-10 text-center border border-[#cadce9] dark:border-cyan-500/25 shadow-xs">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 dark:text-emerald-400 mx-auto mb-2.5" />
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  {isManager ? "لا توجد مخالفات مطابقة للبحث" : "لا توجد مخالفات مسجلة عليك"}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {isManager
                    ? "يمكنك رصد مخالفة جديدة من الزر في الأعلى لإشعار الموظف المعني فوراً."
                    : "سجلك الشخصي خالٍ من المخالفات حالياً."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredViolations.map((vio) => {
                  const hasPhoto = Array.isArray(vio.attachments) && vio.attachments.length > 0;
                  const amount = Number(vio.amountSar) || 0;
                  return (
                    <div
                      key={vio.id}
                      className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs hover:border-[#0891b2] dark:hover:border-cyan-400/50 transition-all flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {vio.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                            <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-[10px] font-mono font-bold">
                              {vio.code}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                vio.status === "معتمدة"
                                  ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                                  : vio.status === "مغلقة"
                                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                                  : vio.status === "ملغاة"
                                  ? "bg-slate-100 dark:bg-[#0b2540] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-[#163d61]"
                                  : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                              }`}
                            >
                              {vio.status}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                              {vio.severity}
                            </span>
                          </div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white">{vio.type}</h4>
                          <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 flex items-center gap-1.5 flex-wrap">
                            <User className="w-3.5 h-3.5" />
                            <span>
                              {vio.type === "الوقوف الخاطئ" || vio.employeeId === "external"
                                ? `المخالف: ${vio.employeeName}`
                                : vio.employeeName}
                            </span>
                            {vio.employeeId && vio.employeeId !== "external" && vio.employeeNumber ? (
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                ({vio.employeeNumber})
                              </span>
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#184468]">
                                تسجيل يدوي
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl px-3 py-1.5 text-center shrink-0">
                          <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">قيمة المخالفة</div>
                          <div className="text-sm font-black text-[#0a2540] dark:text-white font-mono tabular-nums">
                            {amount.toLocaleString("en-US")} <span className="text-[10px]">ريال</span>
                          </div>
                        </div>
                      </div>

                      {(vio.location || vio.gate || vio.vehiclePlateNumbers || vio.vehiclePlateLetters) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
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

                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {vio.description}
                      </p>

                      {vio.notes && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-lg px-2.5 py-1.5 border border-[#cadce9] dark:border-[#163d61]">
                          <span className="font-bold text-slate-700 dark:text-white">ملاحظة: </span>
                          {vio.notes}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-3 font-mono" dir="ltr">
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
                              صورة إثبات
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setDetailViolation(vio)}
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
          </div>
        )}

        {/* TAB 2: MANAGER PER-EMPLOYEE LEDGER & REPORT EXPORT */}
        {isManager && activeSubTab === "ledger" && (
          <div className="space-y-4">
            {/* Employee Picker Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 print:hidden">
              {employeeLedgers.map((item) => {
                const isSelected = activeLedger?.employee.id === item.employee.id;
                return (
                  <button
                    key={item.employee.id}
                    onClick={() => setSelectedLedgerEmployeeId(item.employee.id)}
                    className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-gradient-to-l from-[#0a2540] to-[#083358] text-white border-cyan-400/60 shadow-md ring-1 ring-cyan-400/30"
                        : "bg-white dark:bg-[#081d33] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2] dark:hover:border-cyan-400"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black">{item.employee.name}</div>
                      <div
                        className={`text-[11px] font-mono mt-0.5 ${
                          isSelected ? "text-cyan-200" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.employee.employeeId}
                      </div>
                    </div>
                    <div className="text-left">
                      <div
                        className={`text-xs font-black font-mono ${
                          isSelected ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-300"
                        }`}
                      >
                        {item.totalSar.toLocaleString("en-US")} ريال
                      </div>
                      <div
                        className={`text-[10px] ${
                          isSelected ? "text-cyan-100" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.count} مخالفة
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Employee Printable Ledger */}
            {activeLedger && (
              <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-5 shadow-xs space-y-4 print:bg-white print:text-slate-900 print:border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#163d61] print:border-slate-200">
                  <div>
                    <div className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 print:text-[#0a2540]">
                      تقرير وسجل المخالفات الخاص بالموظف
                    </div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white mt-0.5 print:text-slate-900">
                      {activeLedger.employee.name}{" "}
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 print:text-slate-600">
                        ({activeLedger.employee.employeeId})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      onClick={() => window.print()}
                      className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    >
                      <Printer className="w-4 h-4 text-cyan-100" />
                      <span>طباعة تقرير الموظف</span>
                    </button>
                    <button
                      onClick={handleExportEmployeeCsv}
                      className="px-3.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] text-[#0a2540] dark:text-cyan-200 border border-[#cadce9] dark:border-cyan-500/35 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                      <span>تصدير CSV</span>
                    </button>
                  </div>
                </div>

                {/* Summary Box */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] print:bg-slate-50 print:border-slate-200">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">عدد المخالفات</div>
                    <div className="text-lg font-black text-slate-900 dark:text-white font-mono print:text-slate-900">
                      {activeLedger.count}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 print:bg-amber-50 print:border-amber-200">
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 font-bold">إجمالي المبالغ المستحقة</div>
                    <div className="text-lg font-black text-[#0a2540] dark:text-cyan-300 font-mono print:text-slate-900">
                      {activeLedger.totalSar.toLocaleString("en-US")} ريال سعودي
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-cyan-50/70 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 col-span-2 sm:col-span-1 print:bg-slate-50 print:border-slate-200">
                    <div className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold">تاريخ التقرير</div>
                    <div className="text-sm font-black text-[#0a2540] dark:text-white font-mono print:text-slate-900" dir="ltr">
                      {new Date().toISOString().slice(0, 10)}
                    </div>
                  </div>
                </div>

                {/* Itemized Table */}
                {activeLedger.violations.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl">
                    لا توجد مخالفات مسجلة على هذا الموظف.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#0a2540] dark:bg-[#06182c] text-white print:bg-slate-800">
                          <th className="p-2.5 rounded-tr-xl">الرمز</th>
                          <th className="p-2.5">نوع المخالفة</th>
                          <th className="p-2.5">الموقع والبوابة</th>
                          <th className="p-2.5">اللوحة</th>
                          <th className="p-2.5">المبلغ</th>
                          <th className="p-2.5">التاريخ والوقت</th>
                          <th className="p-2.5">الحالة</th>
                          <th className="p-2.5 rounded-tl-xl">التفاصيل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#163d61] print:divide-slate-200">
                        {activeLedger.violations.map((v) => (
                          <tr
                            key={v.id}
                            onClick={() => setDetailViolation(v)}
                            className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] cursor-pointer transition-colors"
                          >
                            <td className="p-2.5 font-mono text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold">{v.code}</td>
                            <td className="p-2.5 font-bold text-slate-900 dark:text-white print:text-slate-900">
                              <div className="flex items-center gap-1.5">
                                {v.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                                <span>{v.type}</span>
                              </div>
                            </td>
                            <td className="p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                              {v.location}
                              {v.gate ? ` — ${v.gate}` : ""}
                            </td>
                            <td className="p-2.5">
                              {v.vehiclePlateLetters || v.vehiclePlateNumbers ? (
                                <VehiclePlateBadge
                                  letters={v.vehiclePlateLetters}
                                  numbers={v.vehiclePlateNumbers}
                                  compact
                                />
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="p-2.5 font-mono font-black text-[#0891b2] dark:text-cyan-300 print:text-slate-900">
                              {(Number(v.amountSar) || 0).toLocaleString("en-US")} ريال
                            </td>
                            <td className="p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400" dir="ltr">
                              {v.date} {v.time}
                            </td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#0b2540] border border-slate-200 dark:border-[#184468] text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                                {v.status}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                              {v.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL (MANAGER ONLY) */}
      {isFormModalOpen && isManager && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-lg shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div>
                <h4 className="font-black text-sm text-white">
                  {editingViolation ? `تعديل مخالفة (${editingViolation.code})` : "رصد مخالفة جديدة"}
                </h4>
                <p className="text-[11px] text-cyan-200/90 mt-0.5">
                  يصل الإشعار الفوري إلى الموظف المحدد فقط ولا يظهر لأي موظف آخر.
                </p>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveViolation} className="p-5 space-y-3 text-xs overflow-y-auto">
              {formType === "الوقوف الخاطئ" ? (
                <div className="space-y-2">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                      اسم المخالف *
                    </label>
                    <input
                      type="text"
                      required
                      list="monitoring-violator-suggestions"
                      value={formViolatorName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormViolatorName(val);
                        const match = employees.find((emp) => emp.name.trim() === val.trim());
                        setFormEmployeeId(match ? match.id : "external");
                      }}
                      placeholder="اكتب اسم المخالف يدوياً (موظف، زائر، متعاقد...)"
                      className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                    <datalist id="monitoring-violator-suggestions">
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
                        value={formEmployeeId !== "external" ? formEmployeeId : ""}
                        onChange={(e) => {
                          const pickedId = e.target.value;
                          if (!pickedId) {
                            setFormEmployeeId("external");
                            return;
                          }
                          const emp = employees.find((item) => item.id === pickedId);
                          setFormEmployeeId(pickedId);
                          if (emp) setFormViolatorName(emp.name);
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
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    الموظف المخالف (الاسم والرقم الوظيفي)
                  </label>
                  <select
                    required
                    value={formEmployeeId === "external" ? "" : formEmployeeId}
                    onChange={(e) => {
                      const pickedId = e.target.value;
                      setFormEmployeeId(pickedId);
                      const emp = employees.find((item) => item.id === pickedId);
                      if (emp) setFormViolatorName(emp.name);
                    }}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="">-- اختر الموظف --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} — {emp.employeeId}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">نوع المخالفة</label>
                  <select
                    value={formType}
                    onChange={(e) => {
                      const nextType = e.target.value as ViolationType;
                      setFormType(nextType);
                      if (nextType === "الوقوف الخاطئ" && !formDescription.trim()) {
                        setFormDescription("مخالفة وقوف خاطئ في موقع أو ممر غير مخصص");
                      }
                      if (nextType !== "الوقوف الخاطئ" && (!formEmployeeId || formEmployeeId === "external")) {
                        setFormEmployeeId(employees[0]?.id || "");
                        if (employees[0]) setFormViolatorName(employees[0].name);
                      }
                    }}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    {VIOLATION_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    مبلغ المخالفة (ريال سعودي)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={formAmountSar}
                    onChange={(e) => setFormAmountSar(e.target.value)}
                    placeholder="مثال: 100"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-[#0891b2] dark:text-cyan-300 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {formType === "أخرى" && (
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    اكتب نوع المخالفة المخصص
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={formCustomType}
                    onChange={(e) => setFormCustomType(e.target.value)}
                    placeholder="اكتب اسم أو نوع المخالفة هنا..."
                    className="w-full bg-amber-50/70 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              )}

              {/* Parking Violation Plate Card */}
              {formType === "الوقوف الخاطئ" && (
                <div className="p-3.5 rounded-2xl bg-cyan-50/80 dark:bg-[#0b2540] border border-cyan-300/70 dark:border-cyan-400/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ParkingViolationIcon size="md" />
                      <div>
                        <div className="font-black text-[#0a2540] dark:text-white text-xs">
                          بيانات المركبة — الوقوف الخاطئ
                        </div>
                        <div className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-semibold">
                          سجّل أحرف وأرقام لوحة السيارة بدقة
                        </div>
                      </div>
                    </div>
                    {(formPlateLetters || formPlateNumbers) && (
                      <VehiclePlateBadge
                        letters={formPlateLetters}
                        numbers={formPlateNumbers}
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
                        value={formPlateLetters}
                        onChange={(e) => setFormPlateLetters(e.target.value)}
                        placeholder="مثال: أ ب ج"
                        className="w-full bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/40 rounded-xl p-2 text-xs text-center font-bold tracking-widest text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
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
                        value={formPlateNumbers}
                        onChange={(e) =>
                          setFormPlateNumbers(e.target.value.replace(/[^\d٠-٩]/g, ""))
                        }
                        placeholder="مثال: 1234"
                        dir="ltr"
                        className="w-full bg-white dark:bg-[#06182c] border border-cyan-300 dark:border-cyan-500/40 rounded-xl p-2 text-xs text-center font-mono font-black tracking-widest text-[#0891b2] dark:text-cyan-300 focus:outline-none focus:border-[#0891b2]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    تاريخ المخالفة
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    dir="ltr"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    وقت المخالفة
                  </label>
                  <input
                    type="time"
                    required
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    dir="ltr"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Location & Gate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    الموقع
                  </label>
                  <input
                    type="text"
                    required
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="مثال: المواقف الشمالية"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    البوابة / نقطة الوقوف
                  </label>
                  <input
                    type="text"
                    list="raseen-gate-options"
                    value={formGate}
                    onChange={(e) => setFormGate(e.target.value)}
                    placeholder="مثال: البوابة الرئيسية"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                  <datalist id="raseen-gate-options">
                    {QUICK_GATES.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">درجة الجسامة</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["بسيطة", "متوسطة", "جسيمة"] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setFormSeverity(sev)}
                      className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                        formSeverity === sev
                          ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468]"
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              {editingViolation && (
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">حالة المخالفة</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as EmployeeViolation["status"])}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="معتمدة">معتمدة</option>
                    <option value="قيد المراجعة">قيد المراجعة</option>
                    <option value="مغلقة">مغلقة</option>
                    <option value="ملغاة">ملغاة</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">تفاصيل المخالفة</label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="اكتب تفاصيل المخالفة المرصودة بوضوح..."
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">ملاحظات إضافية</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="ملاحظات توجيهية أو إدارية للموظف (اختياري)"
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {/* Photo / Evidence Attachment */}
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1.5">
                  صورة أو إثبات المخالفة (اختياري)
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
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1.5 font-semibold">
                    جارٍ معالجة وضغط الصورة...
                  </p>
                )}

                {formAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {formAttachments.map((src, i) => (
                      <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#cadce9] dark:border-cyan-500/30">
                        <img src={src} alt="إثبات" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setFormAttachments((prev) => prev.filter((_, idx) => idx !== i))
                          }
                          className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!editingViolation && (
                <>
                  <div className="p-2.5 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[11px] text-[#0a2540] dark:text-cyan-200 font-semibold flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                    <span>
                      سيتم تسجيل التاريخ والوقت تلقائياً وإرسال إشعار جوال وتنبيه خاص للموظف المحدد فقط.
                    </span>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer pt-1 text-[11px] text-slate-700 dark:text-slate-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={formAutoWarning}
                      onChange={(e) => setFormAutoWarning(e.target.checked)}
                      className="rounded text-[#0891b2]"
                    />
                    <span>إصدار إنذار رسمي مرتبط آلياً بهذه المخالفة</span>
                  </label>
                </>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={submitting || compressingPhoto}
                  className="flex-1 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl font-black shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {submitting
                    ? "جارٍ الحفظ..."
                    : editingViolation
                    ? "حفظ التعديلات"
                    : "اعتماد المخالفة وإشعار الموظف"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL MODAL (MANAGER OR OWNER EMPLOYEE) */}
      {detailViolation && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] font-mono font-bold text-cyan-200 bg-cyan-500/20 border border-cyan-400/40 px-2 py-0.5 rounded-md">
                  {detailViolation.code}
                </span>
                <h4 className="font-black text-sm text-white mt-1">تفاصيل المخالفة</h4>
              </div>
              <button
                onClick={() => setDetailViolation(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto">
              <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">قيمة المخالفة المسجلة</div>
                  <div className="text-lg font-black text-[#0a2540] dark:text-cyan-300 font-mono">
                    {(Number(detailViolation.amountSar) || 0).toLocaleString("en-US")} ريال سعودي
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white dark:bg-[#06182c] border border-amber-300 dark:border-amber-500/40 text-xs font-bold text-amber-900 dark:text-amber-200">
                  {detailViolation.status}
                </span>
              </div>

              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl p-3.5 border border-[#cadce9] dark:border-[#163d61] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-black text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
                    {detailViolation.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                    <span>{detailViolation.type}</span>
                  </div>
                  {(detailViolation.vehiclePlateLetters || detailViolation.vehiclePlateNumbers) && (
                    <VehiclePlateBadge
                      letters={detailViolation.vehiclePlateLetters}
                      numbers={detailViolation.vehiclePlateNumbers}
                    />
                  )}
                </div>
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>
                    {detailViolation.type === "الوقوف الخاطئ" || detailViolation.employeeId === "external"
                      ? "اسم المخالف:"
                      : "الموظف:"}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {detailViolation.employeeName}
                    {detailViolation.employeeId && detailViolation.employeeId !== "external" && detailViolation.employeeNumber
                      ? ` (${detailViolation.employeeNumber})`
                      : " (تسجيل يدوي)"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>التاريخ والوقت:</span>
                  <span className="font-mono font-bold" dir="ltr">
                    {detailViolation.date} — {detailViolation.time}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>درجة الجسامة (التقييم الشهري):</span>
                  <span className="font-bold">
                    {detailViolation.severity} (-{detailViolation.penaltyPoints} نقطة)
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                    الموقع والبوابة:
                  </span>
                  <span className="font-semibold">
                    {detailViolation.location}
                    {detailViolation.gate ? ` — ${detailViolation.gate}` : ""}
                  </span>
                </div>
                {(detailViolation.vehiclePlateLetters || detailViolation.vehiclePlateNumbers) && (
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span className="flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                      لوحة المركبة:
                    </span>
                    <span className="font-bold">
                      {detailViolation.vehiclePlateLetters || "---"} |{" "}
                      <span className="font-mono">{detailViolation.vehiclePlateNumbers || "---"}</span>
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>راصد المخالفة:</span>
                  <span className="font-semibold">{detailViolation.reportedBy}</span>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-[#163d61]">
                  <div className="font-bold text-slate-800 dark:text-slate-100 mb-1">تفاصيل المخالفة:</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{detailViolation.description}</p>
                </div>

                {detailViolation.notes && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#163d61]">
                    <div className="font-bold text-slate-800 dark:text-slate-100 mb-1">ملاحظات:</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{detailViolation.notes}</p>
                  </div>
                )}
              </div>

              {Array.isArray(detailViolation.attachments) && detailViolation.attachments.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">صور / إثباتات المخالفة:</div>
                  <div className="grid grid-cols-2 gap-2">
                    {detailViolation.attachments.map((imgSrc, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setZoomedPhoto(imgSrc)}
                        className="rounded-xl overflow-hidden border border-[#cadce9] dark:border-cyan-500/30 hover:border-[#0891b2] dark:hover:border-cyan-400 cursor-pointer aspect-video bg-slate-100 dark:bg-[#06182c]"
                      >
                        <img src={imgSrc} alt={`إثبات ${idx + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                {isManager && (
                  <>
                    <button
                      onClick={() => {
                        const target = detailViolation;
                        setDetailViolation(null);
                        openEditModal(target);
                      }}
                      className="flex-1 py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                    >
                      تعديل المخالفة
                    </button>
                    <button
                      onClick={() => {
                        setDeleteConfirmId(detailViolation.id);
                      }}
                      className="px-3.5 py-2.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                      title="حذف المخالفة"
                    >
                      حذف
                    </button>
                  </>
                )}
                <button
                  onClick={() => setDetailViolation(null)}
                  className="flex-1 py-2.5 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmId && isManager && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-rose-200 dark:border-rose-500/40 text-right space-y-3">
            <h4 className="font-black text-sm text-rose-700 dark:text-rose-300">تأكيد حذف المخالفة</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف هذه المخالفة نهائياً من السجل؟ سيتم إزالة التنبيه المرتبط بها أيضاً.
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
                className="flex-1 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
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
            alt="إثبات المخالفة"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
