import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Users,
  UserPlus,
  ListPlus,
  Shield,
  KeyRound,
  RotateCcw,
  Ban,
  CheckCircle,
  AlertTriangle,
  Trash2,
  Edit,
  X,
  Search,
  Copy,
  Check,
  Clock,
  Phone,
  FileSpreadsheet,
  FileText,
  Award,
  AlertOctagon,
  Trophy,
  Star,
  Eye,
  ChevronLeft,
  Menu,
  Plus,
  User,
  Archive,
  UserCheck,
  UserX,
  AtSign,
  ScanFace,
  ShieldOff,
} from "lucide-react";
import { AuthUser, Shift, PasswordResetRequest } from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { ParkingViolationIcon, VehiclePlateBadge } from "./ParkingViolationBadge";
import { useSyncRefresh } from "../utils/syncBus";
import { safeReadJson, extractApiErrorMessage } from "../utils/fetchSessionInterceptor";

interface EmployeesViewProps {
  onBack?: () => void;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";
  const [mainTab, setMainTab] = useState<"active" | "archived">("active");
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState<AuthUser | null>(null);
  const [confirmRejectEmp, setConfirmRejectEmp] = useState<AuthUser | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  // 360 Profile Modal State
  const [viewingProfileEmp, setViewingProfileEmp] = useState<AuthUser | null>(null);
  const [profileTab, setProfileTab] = useState<"overview" | "violations" | "warnings" | "achievements" | "evaluation">("overview");
  const [profileData, setProfileData] = useState<{
    violations: any[];
    warnings: any[];
    achievements: any[];
    evaluation: any | null;
  }>({
    violations: [],
    warnings: [],
    achievements: [],
    evaluation: null,
  });
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Single Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<AuthUser | null>(null);

  // Bulk / Batch Add List Modal
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkShiftId, setBulkShiftId] = useState("");
  const [bulkDefaultTitle, setBulkDefaultTitle] = useState("فرد أمن");

  // Form fields for single
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [title, setTitle] = useState("فرد أمن");
  const [shiftId, setShiftId] = useState("");
  const [accountStatus, setAccountStatus] = useState<"active" | "pending_activation" | "suspended">("active");

  // Newly generated activation modal
  const [newActivation, setNewActivation] = useState<{
    name: string;
    code: string;
    phone: string;
    isDirectPassword?: boolean;
  } | null>(null);

  // Bulk generated results modal
  const [bulkResults, setBulkResults] = useState<any[] | null>(null);

  const fetchInFlightRef = useRef<boolean>(false);
  const pendingFetchRef = useRef<boolean>(false);
  const lastSelfMutationAtRef = useRef<number>(0);
  const actionBusyRef = useRef<boolean>(false);

  const fetchData = useCallback(async (silent = false) => {
    if (fetchInFlightRef.current) {
      pendingFetchRef.current = true;
      return;
    }
    fetchInFlightRef.current = true;
    if (!silent) setIsLoading(true);
    try {
      const overviewRes = await fetch("/api/employees/overview", { cache: "no-store" });
      const overviewData = await safeReadJson<any>(overviewRes, {});

      if (!overviewRes.ok) {
        const msg = extractApiErrorMessage(overviewRes, overviewData, "فشل تحميل بيانات الموظفين.");
        if (!silent) setError(msg);
        return;
      }

      const nextList: AuthUser[] = Array.isArray(overviewData.employees) ? overviewData.employees : [];
      setEmployees(nextList);
      setViewingProfileEmp((prev) =>
        prev ? nextList.find((e) => e.id === prev.id) || null : null
      );
      if (Array.isArray(overviewData.shifts)) {
        setShifts(overviewData.shifts);
      }
      if (Array.isArray(overviewData.requests)) {
        setResetRequests(overviewData.requests);
      }
      setError(null);
    } catch (err: any) {
      if (!silent) setError(err?.message || "فشل تحميل بيانات الموظفين.");
    } finally {
      fetchInFlightRef.current = false;
      if (!silent) setIsLoading(false);
      if (pendingFetchRef.current) {
        pendingFetchRef.current = false;
        window.setTimeout(() => {
          void fetchData(true);
        }, 250);
      }
    }
  }, []);

  useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  useSyncRefresh(
    ["employees", "shifts", "auth"],
    () => {
      // Skip duplicate echo refetch right after our own mutation on this device; always sync updates from other devices
      if (Date.now() - lastSelfMutationAtRef.current < 1400) return;
      void fetchData(true);
    },
    true
  );

  const showToast = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleOpenCreateSingle = () => {
    setEditingEmp(null);
    setName("");
    setUsername("");
    setEmployeeId(`SEC-${Math.floor(100 + Math.random() * 900)}`);
    setPhone("");
    setPassword("");
    setTitle("فرد أمن");
    setShiftId(shifts[0]?.id || "");
    setAccountStatus("active");
    setIsModalOpen(true);
  };

  const handleOpenBulkAdd = () => {
    setBulkText("");
    setBulkShiftId(shifts[0]?.id || "");
    setBulkDefaultTitle("فرد أمن");
    setIsBulkModalOpen(true);
  };

  const handleOpenEdit = (emp: AuthUser) => {
    setEditingEmp(emp);
    setName(emp.name);
    setUsername(emp.username || "");
    setEmployeeId(emp.employeeId);
    setPhone(emp.phone);
    setPassword("");
    setTitle(emp.title);
    setShiftId(emp.shiftId || "");
    setAccountStatus(emp.status || "active");
    setIsModalOpen(true);
  };

  const handleOpenProfile = async (emp: AuthUser) => {
    setViewingProfileEmp(emp);
    setProfileTab("overview");
    setLoadingProfile(true);
    try {
      const [vRes, wRes, aRes, eRes] = await Promise.all([
        fetch(`/api/violations?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
          headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
        }).catch(() => null),
        fetch("/api/warnings").catch(() => null),
        fetch("/api/achievements").catch(() => null),
        fetch("/api/evaluations").catch(() => null),
      ]);
      const vData = vRes?.ok ? await safeReadJson(vRes, { violations: [] }) : { violations: [] };
      const wData = wRes?.ok ? await safeReadJson(wRes, { warnings: [] }) : { warnings: [] };
      const aData = aRes?.ok ? await safeReadJson(aRes, { achievements: [] }) : { achievements: [] };
      const eData = eRes?.ok ? await safeReadJson(eRes, { evaluations: [] }) : { evaluations: [] };

      setProfileData({
        violations: (vData.violations || []).filter((v: any) => v.employeeId === emp.id || v.employeeName === emp.name),
        warnings: (wData.warnings || []).filter((w: any) => w.employeeId === emp.id || w.employeeName === emp.name),
        achievements: (aData.achievements || []).filter((a: any) => a.employeeId === emp.id || a.employeeName === emp.name),
        evaluation: (eData.evaluations || []).find((ev: any) => ev.employeeId === emp.id) || null,
      });
    } catch (e) {
      console.error("Error loading profile details", e);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSaveSingleEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const url = editingEmp ? `/api/employees/${editingEmp.id}` : "/api/employees";
      const method = editingEmp ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          name,
          username: username.trim() ? username.trim().toLowerCase() : null,
          employeeId,
          phone,
          title,
          shiftId: shiftId || null,
          password: password.trim() ? password.trim() : undefined,
          ...(editingEmp
            ? { status: accountStatus }
            : { initialStatus: accountStatus === "pending_activation" ? "pending_activation" : "active" }),
        }),
      });

      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل حفظ بيانات الموظف."));

      setIsModalOpen(false);
      showToast(
        editingEmp
          ? "تم تعديل بيانات الموظف بنجاح وحفظها بشكل دائم."
          : data.message || "تم إنشاء حساب الموظف وحفظه في المنظومة بنجاح."
      );

      if (!editingEmp) {
        setNewActivation({
          name,
          phone,
          code: data.assignedPassword ? data.assignedPassword : data.activationCode,
          isDirectPassword: !!data.assignedPassword,
        });
      }

      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل حفظ بيانات الموظف.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleSaveBulkEmployees = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) {
      return setError("الرجاء إدخال قائمة الأسماء أولاً.");
    }
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    try {
      const res = await fetch("/api/employees/batch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          textList: bulkText,
          defaultShiftId: bulkShiftId || null,
        }),
      });

      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل حفظ قائمة الأسماء."));

      setIsBulkModalOpen(false);
      showToast(data.message || "تمت إضافة قائمة الأسماء وحفظها بنجاح.");
      if (Array.isArray(data.employees)) {
        setBulkResults(data.employees);
      }
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل حفظ قائمة الأسماء.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleClearAllEmployees = async () => {
    if (
      !confirm(
        "تحذير: هل أنت متأكد من حذف كافة أسماء الموظفين من المنظومة نهائياً؟ (سيبقى حساب المدير العام فقط)"
      )
    )
      return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    try {
      const res = await fetch("/api/employees/clear-all", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل حذف الأسماء."));

      showToast(data.message);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل حذف الأسماء.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleToggleStatus = async (emp: AuthUser) => {
    const action = emp.status === "suspended" ? "إعادة تفعيل" : "تعطيل";
    if (!confirm(`هل أنت متأكد من ${action} حساب الموظف: ${emp.name}؟`)) return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    try {
      const res = await fetch(`/api/employees/${emp.id}/toggle-status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل تعديل حالة الحساب."));

      showToast(data.message);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل تعديل حالة الحساب.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleRegenerateCode = async (emp: AuthUser) => {
    if (!confirm(`هل ترغب في توليد رمز تفعيل جديد للموظف: ${emp.name}؟`)) return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    try {
      const res = await fetch(`/api/employees/${emp.id}/regenerate-code`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل توليد رمز التفعيل."));

      setNewActivation({
        name: emp.name,
        phone: emp.phone,
        code: data.activationCode,
      });
      showToast("تم توليد رمز تفعيل جديد بنجاح.");
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل توليد رمز التفعيل.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleQuickPasswordReset = async (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (
      !confirm(
        `هل تريد إعادة تعيين كلمة مرور الموظف (${emp.name}) فوراً إلى (123456) وتفعيل حسابه؟`
      )
    ) {
      return;
    }
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    try {
      const res = await fetch(`/api/employees/${emp.id}/reset-default-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل إعادة تعيين كلمة المرور."));

      showToast(data.message || `تم تعيين كلمة المرور إلى 123456 وتفعيل الحساب بنجاح.`);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل إعادة تعيين كلمة المرور.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleApproveEmployeeAccount = async (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const res = await fetch(`/api/employees/${emp.id}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "تعذر اعتماد حساب الموظف."));
      showToast(data.message || `تم اعتماد حساب الموظف (${emp.name}) بنجاح.`);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "تعذر اعتماد حساب الموظف.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleConfirmRejectEmployee = async () => {
    if (!confirmRejectEmp || actionBusyRef.current) return;
    actionBusyRef.current = true;
    setIsRejecting(true);
    try {
      const res = await fetch(`/api/employees/${confirmRejectEmp.id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "تعذر رفض طلب التفعيل."));
      showToast(data.message || `تم رفض طلب تفعيل حساب (${confirmRejectEmp.name}).`);
      setConfirmRejectEmp(null);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "تعذر رفض طلب التفعيل.");
    } finally {
      setIsRejecting(false);
      actionBusyRef.current = false;
    }
  };

  const handleRevokeEmployeeBiometrics = async (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const res = await fetch(`/api/employees/${emp.id}/revoke-biometric`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "تعذر إلغاء صلاحية البصمة."));
      showToast(data.message || `تم إلغاء مفاتيح البصمة لحساب (${emp.name}).`);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "تعذر إلغاء صلاحية البصمة.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  // Open confirmation modal for employee deletion
  const handleInitiateDelete = (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmDeleteEmp(emp);
  };

  // Confirm soft delete & archival
  const handleConfirmDelete = async () => {
    if (!confirmDeleteEmp || actionBusyRef.current) return;
    actionBusyRef.current = true;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/employees/${confirmDeleteEmp.id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل حذف الموظف."));

      showToast(data.message || `تم حذف وأرشفة الموظف (${confirmDeleteEmp.name}) وإيقاف حسابه بنجاح.`);
      setConfirmDeleteEmp(null);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل حذف الموظف.");
    } finally {
      setIsDeleting(false);
      actionBusyRef.current = false;
    }
  };

  // Restore archived employee to active roster
  const handleRestoreEmployee = async (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    setIsRestoring(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/restore`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل استرجاع الموظف."));

      showToast(data.message || `تم استرجاع الموظف (${emp.name}) بنجاح وإعادة تفعيل حسابه.`);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل استرجاع الموظف.");
    } finally {
      setIsRestoring(false);
      actionBusyRef.current = false;
    }
  };

  // Permanent deletion from database (for archived records when explicitly requested)
  const handlePermanentDelete = async (emp: AuthUser, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm(`تحذير نهائي: هل أنت متأكد من مسح بيانات الموظف (${emp.name}) نهائياً من قاعدة البيانات؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const res = await fetch(`/api/employees/${emp.id}?permanent=true`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل الحذف النهائي."));

      showToast(data.message || "تم الحذف النهائي للموظف بنجاح.");
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل الحذف النهائي.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleApproveReset = async (requestId: string) => {
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const res = await fetch(`/api/password-resets/${requestId}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل الموافقة على الطلب."));

      showToast(`تمت الموافقة! رمز إعادة التعيين: ${data.resetCode}`);
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل الموافقة على الطلب.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const handleRejectReset = async (requestId: string) => {
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;
    try {
      const res = await fetch(`/api/password-resets/${requestId}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "manager",
          "x-user-id": user?.id || "",
        },
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "فشل رفض الطلب."));

      showToast("تم رفض الطلب.");
      lastSelfMutationAtRef.current = Date.now();
      await fetchData(true);
    } catch (err: any) {
      setError(err?.message || "فشل رفض الطلب.");
    } finally {
      actionBusyRef.current = false;
    }
  };

  const nonManagerEmployees = employees.filter((e) => e.role !== "manager" && e.role !== "owner");
  const activeEmployees = nonManagerEmployees.filter((e) => !e.isArchived);
  const archivedEmployees = nonManagerEmployees.filter((e) => !!e.isArchived);
  const pendingActivationRequests = activeEmployees.filter((e) => e.status === "pending_activation");

  const displayedList = mainTab === "active" ? activeEmployees : archivedEmployees;
  const pendingResets = resetRequests.filter((r) => r.status === "pending");

  const filteredEmployees = displayedList.filter((emp) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (emp.name || "").toLowerCase().includes(q) ||
      (emp.username || "").toLowerCase().includes(q) ||
      (emp.employeeId || "").toLowerCase().includes(q) ||
      (emp.phone || "").includes(q);
    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "active" && emp.status === "active") ||
      (filterStatus === "pending" && emp.status === "pending_activation") ||
      (filterStatus === "suspended" && emp.status === "suspended");
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-4 select-none pb-24 font-sans text-slate-900 dark:text-slate-100">
      {/* 1. TOP APP BAR */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30 -mx-4 -mt-4 mb-4 rounded-b-2xl">
        <button
          onClick={onBack}
          className="p-1.5 text-white hover:text-cyan-300 hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-cyan-500/15 border border-cyan-400/35 rounded-lg text-cyan-300">
            <Users className="w-4 h-4" />
          </div>
          <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
            إدارة الموظفين
          </h2>
        </div>
        <button
          onClick={() => setIsBulkModalOpen(true)}
          className="p-1.5 text-white hover:text-cyan-300 hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          title="خيارات وإضافة دفعة"
        >
          <Menu className="w-6 h-6" />
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 rounded-xl text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchData(false)}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
            <button onClick={() => setError(null)} className="font-bold cursor-pointer">✕</button>
          </div>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/40 rounded-xl text-xs text-[#0369a1] dark:text-cyan-200 flex items-center gap-2">
          <Check className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
          <span>{success}</span>
        </div>
      )}

      {/* Pending Self-Registration & Activation Requests (Manager Approval Required) */}
      {isManager && pendingActivationRequests.length > 0 && (
        <div className="mb-4 p-4 bg-cyan-50 dark:bg-cyan-950/35 border border-cyan-300 dark:border-cyan-500/40 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 font-black text-[#0a2540] dark:text-cyan-100 text-xs sm:text-sm">
              <UserCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>طلبات تفعيل الحسابات الجديدة (بانتظار موافقة المدير: {pendingActivationRequests.length})</span>
            </div>
          </div>
          <div className="space-y-2">
            {pendingActivationRequests.map((emp) => (
              <div
                key={emp.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-white dark:bg-[#081d33] rounded-xl border border-cyan-200 dark:border-cyan-500/30"
              >
                <div className="space-y-0.5 text-right">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {emp.name}
                    </span>
                    {emp.username && (
                      <span className="text-[11px] font-mono text-[#0891b2] dark:text-cyan-300 font-bold" dir="ltr">
                        @{emp.username}
                      </span>
                    )}
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0b2540] text-slate-600 dark:text-slate-300">
                      {emp.employeeId}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {emp.registrationSource === "self_registration" ? "تسجيل ذاتي جديد" : "حساب قيد الاعتماد"} •{" "}
                    {new Date(emp.createdAt).toLocaleString("ar-SA", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleApproveEmployeeAccount(emp, e)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>موافقة وتفعيل الحساب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRejectEmp(emp)}
                    className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 hover:text-white text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>رفض الطلب</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Reset Requests */}
      {pendingResets.length > 0 && (
        <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 rounded-2xl">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 text-xs mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>يوجد ({pendingResets.length}) طلب استعادة كلمة مرور بحاجة لموافقتك</span>
          </div>
          <div className="space-y-2">
            {pendingResets.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-white dark:bg-[#081d33] rounded-xl border border-amber-200 dark:border-amber-500/30"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {req.userName} ({req.employeeId})
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    رقم الجوال: {req.phone}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApproveReset(req.id)}
                    className="px-3 py-1 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    موافقة
                  </button>
                  <button
                    onClick={() => handleRejectReset(req.id)}
                    className="px-3 py-1 bg-slate-200 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 rounded-lg text-xs cursor-pointer"
                  >
                    رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. TOP SEGMENTED TABS: ACTIVE vs. ARCHIVED & DELETED */}
      <div className="flex items-center gap-2 p-1.5 bg-white dark:bg-[#081d33] rounded-2xl mb-3 text-xs font-bold border border-[#cadce9] dark:border-cyan-500/25 shadow-xs">
        <button
          type="button"
          onClick={() => {
            setMainTab("active");
            setFilterStatus("all");
          }}
          className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
            mainTab === "active"
              ? "bg-[#0891b2] text-white shadow-xs font-bold"
              : "text-slate-600 dark:text-slate-300 hover:text-[#0a2540] dark:hover:text-white hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] font-semibold"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>الموظفون النشطون ({activeEmployees.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMainTab("archived");
            setFilterStatus("all");
          }}
          className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
            mainTab === "archived"
              ? "bg-[#0891b2] text-white shadow-xs font-bold"
              : "text-slate-600 dark:text-slate-300 hover:text-[#0a2540] dark:hover:text-white hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] font-semibold"
          }`}
        >
          <Archive className="w-4 h-4" />
          <span>المؤرشفون والمحذوفون ({archivedEmployees.length})</span>
        </button>
      </div>

      {/* VIEW MODE 1: CARDS */}
      {viewMode === "cards" ? (
        <div className="space-y-3">
          {/* Search Bar */}
          <div className="relative">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={mainTab === "active" ? "بحث عن موظف نشط..." : "بحث في قائمة الموظفين المؤرشفين..."}
              className="w-full h-11 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-10 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          </div>

          {/* + إضافة موظف Button (Active tab only) */}
          {mainTab === "active" && (
            <button
              onClick={handleOpenCreateSingle}
              className="w-full h-12 bg-[#0891b2] hover:bg-[#0284c7] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة موظف جديد</span>
            </button>
          )}

          {/* Archived Info Banner */}
          {mainTab === "archived" && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Archive className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                تحتوي هذه القائمة على حسابات الموظفين المحذوفين والموقوفة صلاحياتهم. يتم الاحتفاظ بكافة سجلاتهم السابقة ويمكنك استرجاع أي موظف بضغطة زر.
              </span>
            </div>
          )}

          {/* Employee Cards List */}
          <div className="space-y-2.5 pt-1">
            {filteredEmployees.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 text-slate-400 shadow-xs">
                {mainTab === "active" ? (
                  <>
                    <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <div className="font-bold text-sm text-[#0a2540] dark:text-white">قائمة الموظفين فارغة حالياً</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto mb-4">
                      يمكنك كمدير عام البدء بإضافة أسماء موظفيك إما بلصق قائمة كاملة دفعة واحدة أو إدخال كل اسم على حدة.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={handleOpenCreateSingle}
                        className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        + إضافة موظف
                      </button>
                      <button
                        onClick={handleOpenBulkAdd}
                        className="px-4 py-2 bg-[#0a2540] hover:bg-[#0e3257] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        + إضافة قائمة أسماء
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <Archive className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <div className="font-bold text-sm text-[#0a2540] dark:text-white">سجل الأرشيف فارغ</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">لا يوجد أي موظف محذوف أو معطّل حالياً.</p>
                  </>
                )}
              </div>
            ) : (
              filteredEmployees.map((emp) => (
                <div
                  key={emp.id}
                  onClick={() => handleOpenProfile(emp)}
                  className="cursor-pointer bg-white dark:bg-[#081d33] hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between shadow-xs transition-all hover:scale-[1.005]"
                >
                  {/* Left Action Controls: Edit, Red Delete (or Restore) & Chevron */}
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {mainTab === "active" ? (
                      <>
                        {isManager && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEdit(emp);
                              }}
                              title="تعديل بيانات الموظف"
                              className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-[#0d2c4b] rounded-xl border border-slate-200 dark:border-[#184468] transition-colors cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleInitiateDelete(emp, e)}
                              title="حذف الموظف"
                              className="p-2 text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 rounded-xl bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 transition-all cursor-pointer shadow-xs active:scale-95"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleQuickPasswordReset(emp, e)}
                              title="إعادة تعيين كلمة المرور إلى 123456 وتفعيل الحساب فوراً"
                              className="p-2 text-amber-600 dark:text-amber-300 hover:text-white hover:bg-amber-600 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/35 transition-all cursor-pointer shadow-xs active:scale-95"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>

                            {emp.status === "pending_activation" && (
                              <button
                                type="button"
                                onClick={(e) => handleApproveEmployeeAccount(emp, e)}
                                title="اعتماد وموافقة المشرف على الحساب"
                                className="px-2.5 py-1.5 text-emerald-700 dark:text-emerald-200 hover:text-white hover:bg-emerald-600 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>اعتماد</span>
                              </button>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProfile(emp);
                          }}
                          title="عرض السجل والملف الشامل"
                          className="p-2 text-slate-400 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-[#0d2c4b] rounded-xl transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {isManager && (
                          <>
                            <button
                              type="button"
                              disabled={isRestoring}
                              onClick={(e) => handleRestoreEmployee(emp, e)}
                              title="استرجاع الموظف وإعادة تفعيل حسابه"
                              className="px-3 py-1.5 bg-[#0891b2] hover:bg-[#0284c7] active:scale-95 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>استرجاع الموظف</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handlePermanentDelete(emp, e)}
                              title="حذف نهائي من قاعدة البيانات"
                              className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl border border-slate-200 dark:border-[#184468] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProfile(emp);
                          }}
                          title="عرض السجل السابق"
                          className="p-2 text-slate-400 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-[#0d2c4b] rounded-xl transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right: Info & Avatar */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="flex flex-wrap items-center gap-1.5 justify-end">
                        <h4 className="text-xs sm:text-sm font-bold text-[#0a2540] dark:text-white leading-tight">
                          {emp.name}
                        </h4>
                        {emp.isArchived && (
                          <span className="text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-500/35">
                            مؤرشف ومحذوف
                          </span>
                        )}
                        {!emp.isArchived && emp.status === "pending_activation" && (
                          <span className="text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-500/35">
                            بانتظار اعتماد المشرف
                          </span>
                        )}
                        {!emp.isArchived && emp.status === "suspended" && (
                          <span className="text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold px-2 py-0.5 rounded-full">
                            موقوف
                          </span>
                        )}
                        {!emp.isArchived && emp.biometricEnabled && (
                          <span
                            title="المصادقة ببصمة الوجه/الإصبع مفعلة على جهاز الموظف"
                            className="inline-flex items-center gap-1 text-[10px] bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 font-semibold px-2 py-0.5 rounded-full border border-cyan-200 dark:border-cyan-500/30"
                          >
                            <ScanFace className="w-3 h-3" />
                            <span>بصمة مفعلة</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 justify-end">
                        {emp.username && (
                          <>
                            <span className="font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                              @{emp.username}
                            </span>
                            <span>•</span>
                          </>
                        )}
                        <span className="font-mono text-[#0891b2] dark:text-cyan-300 font-semibold">{emp.employeeId}</span>
                        <span>•</span>
                        <span>{emp.title || "فرد أمن"}</span>
                      </div>
                    </div>
                    <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 border ${
                      emp.isArchived
                        ? "bg-slate-500 border-slate-400 text-white"
                        : "bg-[#0a2540] border-cyan-400/40 text-cyan-300"
                    }`}>
                      <User className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Toggle to Table Mode or Bulk */}
          <div className="flex items-center justify-between pt-3 text-xs">
            <button
              onClick={() => setViewMode("table")}
              className="text-[#0891b2] dark:text-cyan-300 hover:underline font-bold cursor-pointer"
            >
              عرض الجدول التفصيلي وإدارة الصلاحيات ←
            </button>
            {mainTab === "active" && (
              <button
                onClick={handleOpenBulkAdd}
                className="text-[#0a2540] dark:text-cyan-200 hover:underline font-bold cursor-pointer"
              >
                + إضافة دفعة أسماء
              </button>
            )}
          </div>
        </div>
      ) : (
        /* VIEW MODE 2: DETAILED TABLE */
        <div>
          <div className="flex items-center justify-between pb-3">
            <button
              onClick={() => setViewMode("cards")}
              className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
            >
              → العودة لعرض البطاقات
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={handleOpenBulkAdd}
                className="px-3 py-1.5 bg-[#0a2540] hover:bg-[#0e3257] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
              >
                + إضافة دفعة أسماء
              </button>
              <button
                onClick={handleOpenCreateSingle}
                className="px-3 py-1.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                + إضافة موظف
              </button>
            </div>
          </div>

      {/* Employees Table */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
        {nonManagerEmployees.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-[#0a2540] dark:text-slate-100">
              قائمة الموظفين فارغة حالياً
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1 mb-6">
              تم حذف كافة الأسماء السابقة. يمكنك كمدير إضافة الأسماء الخاصة بك سواءً بلصق قائمة أسماء دفعة واحدة أو إدخال كل موظف على حدة.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={handleOpenBulkAdd}
                className="px-4 py-2 bg-[#0a2540] hover:bg-[#0e3257] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-xs font-bold rounded-xl cursor-pointer"
              >
                + إضافة قائمة الأسماء دفعة واحدة
              </button>
              <button
                onClick={handleOpenCreateSingle}
                className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                + إضافة اسم مفرد
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white border-b border-cyan-500/30">
                <tr>
                  <th className="py-3.5 px-4 font-bold">الموظف</th>
                  <th className="py-3.5 px-4 font-bold">الرقم الوظيفي</th>
                  <th className="py-3.5 px-4 font-bold">رقم الجوال</th>
                  <th className="py-3.5 px-4 font-bold">الوردية المعين بها</th>
                  <th className="py-3.5 px-4 font-bold">حالة الحساب</th>
                  <th className="py-3.5 px-4 font-bold">رمز التفعيل الآمن</th>
                  <th className="py-3.5 px-4 font-bold text-center">إجراءات المدير</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                {filteredEmployees.map((emp) => {
                  const shift = shifts.find((s) => s.id === emp.shiftId);
                  const isManagerUser = emp.role === "manager";

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-[#e4f3fa] dark:bg-[#0d2c4b] border border-cyan-300/60 dark:border-cyan-500/30 flex items-center justify-center font-bold text-[#0369a1] dark:text-cyan-300">
                            {emp.name.charAt(0)}
                          </div>
                          <div>
                            <div>{emp.name}</div>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {emp.title} {isManagerUser && "· مدير عام"}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[#0891b2] dark:text-cyan-300 font-semibold">
                        {emp.employeeId}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300" dir="ltr">
                        {emp.phone || (emp.username ? `@${emp.username}` : "غير مسجل")}
                      </td>

                      <td className="py-3.5 px-4">
                        {shift ? (
                          <span className="text-slate-800 dark:text-slate-200 font-medium">
                            {shift.name}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">غير معين</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {emp.status === "active" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full">
                            <CheckCircle className="w-3 h-3" />
                            <span>مفعّل ونشط</span>
                          </span>
                        )}
                        {emp.status === "pending_activation" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full">
                            <Clock className="w-3 h-3" />
                            <span>بانتظار التفعيل</span>
                          </span>
                        )}
                        {emp.status === "suspended" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 rounded-full">
                            <Ban className="w-3 h-3" />
                            <span>معطّل</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {emp.activationCode ? (
                          <div className="flex items-center gap-1.5 font-mono text-[#0891b2] dark:text-cyan-300 font-bold bg-[#f7fbfe] dark:bg-[#0b2540] border border-cyan-200 dark:border-cyan-500/30 px-2 py-1 rounded-md w-fit">
                            <span>{emp.activationCode}</span>
                            <button
                              onClick={() => handleCopy(emp.activationCode!)}
                              title="نسخ رمز التفعيل لتسليمه للموظف"
                              className="hover:text-[#0284c7] p-0.5 cursor-pointer"
                            >
                              {copiedCode === emp.activationCode ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">مفعّل بكلمة مرور خاصة</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {!isManagerUser ? (
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => handleOpenProfile(emp)}
                              title="عرض السجل والملف الشامل للموظف (360°)"
                              className="p-1.5 text-[#0891b2] dark:text-cyan-300 hover:text-[#0284c7] rounded-lg hover:bg-cyan-50 dark:hover:bg-cyan-950/60 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {mainTab === "active" ? (
                              <>
                                <button
                                  onClick={() => handleOpenEdit(emp)}
                                  title="تعديل بيانات الموظف"
                                  className="p-1.5 text-slate-500 dark:text-slate-300 hover:text-[#0891b2] rounded-lg hover:bg-slate-100 dark:hover:bg-[#0d2c4b] cursor-pointer"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={() => handleInitiateDelete(emp)}
                                  title="حذف الموظف"
                                  className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={(e) => handleQuickPasswordReset(emp, e)}
                                  title="إعادة تعيين كلمة المرور إلى 123456 وتفعيل الحساب"
                                  className="p-1.5 text-amber-600 dark:text-amber-300 hover:text-white hover:bg-amber-600 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/35 transition-colors cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={() => handleToggleStatus(emp)}
                                  title={emp.status === "suspended" ? "إعادة تفعيل الحساب" : "تعطيل الحساب"}
                                  className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0d2c4b] cursor-pointer ${
                                    emp.status === "suspended"
                                      ? "text-emerald-600 hover:text-emerald-700"
                                      : "text-amber-600 hover:text-amber-700"
                                  }`}
                                >
                                  {emp.status === "suspended" ? (
                                    <CheckCircle className="w-3.5 h-3.5" />
                                  ) : (
                                    <Ban className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <button
                                  onClick={() => handleRegenerateCode(emp)}
                                  title="إعادة توليد رمز التفعيل"
                                  className="p-1.5 text-slate-500 dark:text-slate-300 hover:text-[#0891b2] rounded-lg hover:bg-slate-100 dark:hover:bg-[#0d2c4b] cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => handleRestoreEmployee(emp)}
                                  title="استرجاع الموظف وإعادة تفعيل حسابه"
                                  className="px-2.5 py-1 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>استرجاع</span>
                                </button>

                                <button
                                  onClick={() => handlePermanentDelete(emp)}
                                  title="حذف نهائي من قاعدة البيانات"
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">حساب محمي</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )}

  {/* MODAL 1: BULK / BATCH ADD LIST OF NAMES */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl w-full max-w-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-[#143554]">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center">
                  <ListPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0a2540] dark:text-white">
                    إضافة قائمة الأسماء دفعة واحدة
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    الصق أو اكتب الأسماء الموجودة عندك (كل اسم في سطر مستقل).
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBulkEmployees} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  قائمة الأسماء (اكتب أو الصق الأسماء - كل اسم في سطر)
                </label>
                <textarea
                  rows={6}
                  required
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`مثال:\nفيصل محمد القحطاني\nسعود عبدالله الحربي\nمحمد سلطان السبيعي\nخالد أحمد الشهري`}
                  className="w-full p-3.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm leading-relaxed focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  * سيقوم النظام تلقائياً بإنشاء أرقام وظيفية تسلسلية وتوليد رمز تفعيل آمن وخاص لكل موظف.
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  تعيين هذه القائمة في وردية محددة (اختياري)
                </label>
                <select
                  value={bulkShiftId}
                  onChange={(e) => setBulkShiftId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                >
                  <option value="">-- بدون تعيين وردية حالياً --</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime} - {s.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-[#143554]">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0b2540] rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  إضافة القائمة وتوليد رموز التفعيل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: SINGLE ADD / EDIT EMPLOYEE */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-[#143554]">
              <h3 className="text-base font-bold text-[#0a2540] dark:text-white">
                {editingEmp ? "تعديل بيانات الموظف" : "إضافة موظف فردي جديد"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSingleEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم الموظف الكامل
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثلاً: فيصل محمد القحطاني"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    الرقم الوظيفي
                  </label>
                  <input
                    type="text"
                    required
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="SEC-XXX"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الجوال
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm text-right focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  المسمى الوظيفي
                </label>
                <select
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 font-bold"
                >
                  <option value="فرد أمن">فرد أمن</option>
                  <option value="ضابط أمن وسلامة">ضابط أمن وسلامة</option>
                  <option value="مشرف وردية الأمن والسلامة">مشرف وردية الأمن والسلامة</option>
                  <option value="فني أنظمة إنذار وسلامة">فني أنظمة إنذار وسلامة</option>
                  <option value="مراقب غرفة التحكم والعمليات">مراقب غرفة التحكم والعمليات</option>
                  <option value="مسؤول إخلاء وطوارئ">مسؤول إخلاء وطوارئ</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  تعيين في وردية عمل (اختياري)
                </label>
                <select
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                >
                  <option value="">-- بدون تعيين وردية --</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime} - {s.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم المستخدم لتسجيل الدخول (اختياري)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="مثال: marwan.sec (حروف إنجليزية وأرقام)"
                    className="w-full px-3.5 pl-9 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                  <AtSign className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {editingEmp ? "تعيين أو تحديث كلمة المرور (اختياري)" : "كلمة المرور للموظف (افتراضياً 123456)"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingEmp ? "اتركه فارغاً للإبقاء على كلمة المرور الحالية" : "123456 (افتراضي لتسجيل الدخول الفوري)"}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  * أول دخول للموظف يكون باسم المستخدم/الجوال وكلمة المرور، ثم يمكنه تفعيل البصمة أو Face ID بعد اعتماد الحساب.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  حالة اعتماد المشرف على الحساب
                </label>
                <select
                  value={accountStatus}
                  onChange={(e) =>
                    setAccountStatus(e.target.value as "active" | "pending_activation" | "suspended")
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-900 dark:text-slate-100 text-sm font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                >
                  <option value="active">معتمد ونشط (يسمح بالدخول وتفعيل البصمة لاحقاً)</option>
                  <option value="pending_activation">بانتظار اعتماد المشرف (يمنع الدخول والبصمة حتى الاعتماد)</option>
                  {editingEmp && <option value="suspended">موقوف مؤقتاً من المشرف</option>}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-[#143554]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0b2540] rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  {editingEmp ? "تحديث البيانات" : "حفظ وإنشاء الحساب"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: BULK RESULTS WITH ACTIVATION CODES */}
      {bulkResults && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-cyan-500/40 rounded-2xl w-full max-w-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-[#143554]">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
                <h3 className="text-base font-bold text-[#0a2540] dark:text-white">
                  تمت إضافة ({bulkResults.length}) موظف بنجاح
                </h3>
              </div>
              <button
                onClick={() => setBulkResults(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              هذه قائمة رموز التفعيل التي يمكنك نسخها وتسليمها لكل موظف لتفعيل حسابه:
            </p>

            <div className="max-h-60 overflow-y-auto space-y-2 mb-4 bg-[#f7fbfe] dark:bg-[#06182c] p-3 rounded-xl border border-slate-200 dark:border-[#163d61]">
              {bulkResults.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between p-2 bg-white dark:bg-[#081d33] rounded-lg text-xs border border-slate-100 dark:border-[#143554]"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{b.name}</span>
                    <span className="text-slate-400 text-[11px] block">
                      الرقم: {b.employeeId} · الجوال: {b.phone}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono font-bold text-[#0891b2] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 px-2.5 py-1 rounded-md">
                    <span>{b.activationCode}</span>
                    <button
                      onClick={() => handleCopy(b.activationCode)}
                      title="نسخ الرمز"
                      className="hover:text-[#0284c7] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  const fullText = bulkResults
                    .map((b) => `${b.name} | رقم: ${b.employeeId} | جوال: ${b.phone} | رمز التفعيل: ${b.activationCode}`)
                    .join("\n");
                  handleCopy(fullText);
                }}
                className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>نسخ القائمة كاملة مع الرموز</span>
              </button>
              <button
                onClick={() => setBulkResults(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-[#0b2540] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: SINGLE ACTIVATION CODE OR ASSIGNED PASSWORD */}
      {newActivation && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-cyan-500/40 rounded-2xl w-full max-w-md p-6 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mx-auto mb-3">
              <KeyRound className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-[#0a2540] dark:text-white mb-1">
              {newActivation.isDirectPassword ? "تم تعيين بيانات الدخول بنجاح" : "تم إصدار رمز التفعيل المعتمد"}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
              أرسل هذه البيانات للموظف <span className="font-bold text-slate-900 dark:text-white">{newActivation.name}</span> ليدخل بها للمنظومة برقم جواله.
            </p>

            <div className="p-4 bg-[#f7fbfe] dark:bg-[#06182c] rounded-2xl border border-slate-200 dark:border-[#163d61] mb-4 text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                رقم جوال الموظف للدخول: <span className="font-bold text-slate-900 dark:text-white font-mono" dir="ltr">{newActivation.phone}</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                {newActivation.isDirectPassword ? "كلمة المرور المحددة:" : "رمز التفعيل المستلم من المدير:"}
              </div>
              <div className="text-2xl font-mono font-bold text-[#0891b2] dark:text-cyan-300 tracking-wider text-center my-2">
                {newActivation.code}
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => {
                  const msg = `مرحباً بك ${newActivation.name}،
تم تسجيل حسابك في ${branding.systemName} - ${branding.organizationName}.
بيانات الدخول المعتمدة:
• رقم الجوال: ${newActivation.phone}
• ${newActivation.isDirectPassword ? "كلمة المرور" : "رمز التفعيل"}: ${newActivation.code}
• الرابط: ${window.location.origin}`;
                  handleCopy(msg);
                }}
                className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                {copiedCode?.includes("مرحباً بك") ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode?.includes("مرحباً بك") ? "تم نسخ نص الرسالة بالكامل!" : "نسخ رسالة البيانات كاملة لإرسالها للموظف"}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopy(newActivation.code)}
                  className="flex-1 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedCode === newActivation.code ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode === newActivation.code ? "تم نسخ الكود" : "نسخ الكلمة/الرمز فقط"}</span>
                </button>
                <button
                  onClick={() => setNewActivation(null)}
                  className="px-5 py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: 360-DEGREE EMPLOYEE PROFILE (الملف الشامل للموظف) */}
      {viewingProfileEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl text-slate-800 dark:text-slate-100 my-auto">
            {/* Modal Header */}
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 p-4 sm:p-5 flex items-start justify-between text-white">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/15 flex items-center justify-center font-black text-xl text-cyan-300 shadow-sm border border-cyan-400/35">
                  {viewingProfileEmp.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      {viewingProfileEmp.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-white/15 text-cyan-100 border border-white/20">
                      {viewingProfileEmp.title || "فرد أمن"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-cyan-100/90 mt-1">
                    <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                      الرقم: {viewingProfileEmp.employeeId}
                    </span>
                    <span>•</span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {viewingProfileEmp.phone}
                    </span>
                    <span>•</span>
                    <span className="text-cyan-100">
                      {shifts.find((s) => s.id === viewingProfileEmp.shiftId)?.name || "وردية عامة"}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => viewingProfileEmp && setViewingProfileEmp(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick KPI stats summary strip */}
            <div className="grid grid-cols-4 gap-2 p-3 bg-[#f7fbfe] dark:bg-[#06182c] border-b border-slate-200 dark:border-[#143554] text-center text-xs">
              <div className="p-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25">
                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-semibold">التقييم العام</span>
                <span className="text-base font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                  {typeof profileData.evaluation?.finalScore === "number"
                    ? `${profileData.evaluation.finalScore}%`
                    : "لا توجد بيانات"}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/30">
                <span className="block text-[10px] text-rose-700 dark:text-rose-300 font-semibold">المخالفات</span>
                <span className="text-base font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                  {profileData.violations.length}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-[#081d33] border border-amber-200 dark:border-amber-500/30">
                <span className="block text-[10px] text-amber-700 dark:text-amber-300 font-semibold">الإنذارات</span>
                <span className="text-base font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  {profileData.warnings.length}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-[#081d33] border border-emerald-200 dark:border-emerald-500/30">
                <span className="block text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">الأعمال المتميزة</span>
                <span className="text-base font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  {profileData.achievements.length}
                </span>
              </div>
            </div>

            {/* Sub-tabs navigation */}
            <div className="flex items-center gap-1 p-2 bg-slate-100 dark:bg-[#06182c] border-b border-slate-200 dark:border-[#143554] overflow-x-auto text-xs font-semibold">
              <button
                onClick={() => setProfileTab("overview")}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  profileTab === "overview"
                    ? "bg-[#0891b2] text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0b2540] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                البيانات والوردية
              </button>
              <button
                onClick={() => setProfileTab("violations")}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                  profileTab === "violations"
                    ? "bg-[#0891b2] text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0b2540] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>المخالفات</span>
                <span className="px-1.5 py-0.2 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-md text-[10px] font-mono">
                  {profileData.violations.length}
                </span>
              </button>
              <button
                onClick={() => setProfileTab("warnings")}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                  profileTab === "warnings"
                    ? "bg-[#0891b2] text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0b2540] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>الإنذارات</span>
                <span className="px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-md text-[10px] font-mono">
                  {profileData.warnings.length}
                </span>
              </button>
              <button
                onClick={() => setProfileTab("achievements")}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                  profileTab === "achievements"
                    ? "bg-[#0891b2] text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0b2540] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>الأعمال المتميزة</span>
                <span className="px-1.5 py-0.2 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-md text-[10px] font-mono">
                  {profileData.achievements.length}
                </span>
              </button>
              <button
                onClick={() => setProfileTab("evaluation")}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                  profileTab === "evaluation"
                    ? "bg-[#0891b2] text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0b2540] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>كشف التقييم (100%)</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 max-h-[55vh] overflow-y-auto space-y-3 text-xs bg-white dark:bg-[#081d33]">
              {loadingProfile ? (
                <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                  <div className="w-8 h-8 border-2 border-[#0891b2] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <span>جارٍ جلب السجلات والتقييم...</span>
                </div>
              ) : (
                <>
                  {/* TAB 1: OVERVIEW & SHIFT */}
                  {profileTab === "overview" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-slate-200 dark:border-[#163d61]">
                          <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold block mb-2">البيانات الوظيفية</span>
                          <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">الرقم الوظيفي:</span>
                              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">{viewingProfileEmp.employeeId}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">المسمى الوظيفي:</span>
                              <span className="font-medium text-slate-900 dark:text-white">{viewingProfileEmp.title || "فرد أمن"}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">القسم / الإدارة:</span>
                              <span className="font-medium text-slate-900 dark:text-white">إدارة الأمن والسلامة - فرع جدة</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">اسم المستخدم:</span>
                              <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300" dir="ltr">
                                {viewingProfileEmp.username || "غير محدد"}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">اعتماد المشرف:</span>
                              <span
                                className={`font-bold ${
                                  viewingProfileEmp.status === "active"
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : viewingProfileEmp.status === "suspended"
                                    ? "text-rose-700 dark:text-rose-300"
                                    : "text-amber-700 dark:text-amber-300"
                                }`}
                              >
                                {viewingProfileEmp.status === "active"
                                  ? "معتمد ونشط"
                                  : viewingProfileEmp.status === "suspended"
                                  ? "موقوف من المشرف"
                                  : "بانتظار اعتماد المشرف"}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">المصادقة بالبصمة:</span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {viewingProfileEmp.biometricEnabled
                                  ? `مفعلة (${viewingProfileEmp.biometricDevicesCount || 1} جهاز)`
                                  : viewingProfileEmp.hasPasswordLoginCompleted
                                  ? "متاحة للتفعيل من حساب الموظف"
                                  : "بانتظار أول دخول بكلمة المرور"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-slate-200 dark:border-[#163d61]">
                          <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold block mb-2">بيانات الوردية الميدانية</span>
                          <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">الوردية المعين بها:</span>
                              <span className="font-bold text-amber-700 dark:text-amber-300">
                                {shifts.find((s) => s.id === viewingProfileEmp.shiftId)?.name || "الوردية الصباحية"}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">ساعات العمل:</span>
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white" dir="ltr">08:00 - 16:00</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">نطاق الرادار:</span>
                              <span className="text-[#0891b2] dark:text-cyan-300 font-semibold">180 متراً (مقر فرع الأندلس)</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">حالة استلام الوردية:</span>
                              <span className="text-emerald-700 dark:text-emerald-300 font-semibold">استلام موثق إلكترونياً</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-slate-200 dark:border-[#163d61] space-y-2.5">
                        <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-bold block">صلاحية الدخول والمصادقة البيومترية (إدارة المشرف)</span>
                        <div className="flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-[#06182c] border border-slate-200 dark:border-[#163d61]">
                          <div>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">رمز التفعيل / حالة كلمة المرور:</span>
                            <span className="font-mono tabular-nums text-[#0891b2] dark:text-cyan-300 font-bold text-sm">
                              {viewingProfileEmp.activationCode || "تم تعيين كلمة مرور شخصية"}
                            </span>
                          </div>
                          {viewingProfileEmp.activationCode && (
                            <button
                              onClick={() => handleCopy(viewingProfileEmp.activationCode!)}
                              className="px-3 py-1.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>نسخ</span>
                            </button>
                          )}
                        </div>
                        {isManager && (
                          <div className="flex flex-wrap items-center gap-2">
                            {viewingProfileEmp.status !== "active" && (
                              <button
                                type="button"
                                onClick={() => handleApproveEmployeeAccount(viewingProfileEmp)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>اعتماد وتفعيل الحساب الآن</span>
                              </button>
                            )}
                            {viewingProfileEmp.biometricEnabled && (
                              <button
                                type="button"
                                onClick={() => handleRevokeEmployeeBiometrics(viewingProfileEmp)}
                                className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-600 text-rose-700 dark:text-rose-200 hover:text-white border border-rose-200 dark:border-rose-500/35 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <ShieldOff className="w-3.5 h-3.5" />
                                <span>إلغاء صلاحية البصمة والوجه</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: VIOLATIONS */}
                  {profileTab === "violations" && (
                    <div className="space-y-2">
                      {profileData.violations.length === 0 ? (
                        <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                          <CheckCircle className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
                          <p className="font-semibold text-slate-900 dark:text-white">سجل نظيف! لا توجد مخالفات مسجلة بحق الموظف.</p>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">الموظف ملتزم بكافة تعليمات وضوابط الأمن والسلامة.</span>
                        </div>
                      ) : (
                        profileData.violations.map((v) => (
                          <div
                            key={v.id}
                            className="p-3 bg-rose-50/60 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/30 rounded-xl flex items-start justify-between gap-2"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {v.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                                <span className="font-bold text-rose-700 dark:text-rose-300">{v.type}</span>
                                <span className="px-2 py-0.5 rounded-md text-[9px] bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-bold">
                                  خصم {v.penaltyPoints} نقاط
                                </span>
                                {(v.vehiclePlateLetters || v.vehiclePlateNumbers) && (
                                  <VehiclePlateBadge
                                    letters={v.vehiclePlateLetters}
                                    numbers={v.vehiclePlateNumbers}
                                    compact
                                  />
                                )}
                              </div>
                              {(v.location || v.gate) && (
                                <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold">
                                  {v.location}{v.gate ? ` — ${v.gate}` : ""}
                                </div>
                              )}
                              <p className="text-slate-700 dark:text-slate-300 text-[11px]">{v.description}</p>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums" dir="ltr">
                                {v.date} • {v.time}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 shrink-0">
                              {v.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 3: WARNINGS */}
                  {profileTab === "warnings" && (
                    <div className="space-y-2">
                      {profileData.warnings.length === 0 ? (
                        <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                          <CheckCircle className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
                          <p className="font-semibold text-slate-900 dark:text-white">لا توجد إنذارات رسمية بحق الموظف.</p>
                        </div>
                      ) : (
                        profileData.warnings.map((w) => (
                          <div
                            key={w.id}
                            className="p-3 bg-amber-50/60 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 rounded-xl flex items-start justify-between"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-amber-800 dark:text-amber-300">{w.type}</span>
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">#{w.id}</span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 text-[11px]">{w.reason}</p>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                مصدر الإنذار: {w.issuedBy} • <span className="font-mono">{w.date}</span>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                              {w.status === "issued" ? "سارٍ" : "مغلق"}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 4: ACHIEVEMENTS */}
                  {profileTab === "achievements" && (
                    <div className="space-y-2">
                      {profileData.achievements.length === 0 ? (
                        <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                          <Trophy className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                          <p className="font-semibold text-slate-900 dark:text-white">لم يتم رصد إنجازات خاصة بعد في هذا الشهر.</p>
                        </div>
                      ) : (
                        profileData.achievements.map((a) => (
                          <div
                            key={a.id}
                            className="p-3 bg-cyan-50/50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-500/30 rounded-xl flex items-start justify-between"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#0a2540] dark:text-white">{a.title}</span>
                                <span className="px-2 py-0.5 rounded-md text-[9px] bg-cyan-100 dark:bg-cyan-950 text-[#0369a1] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 font-bold">
                                  +{a.bonusPoints} نقاط إضافية
                                </span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 text-[11px]">{a.description}</p>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                توثيق: {a.recordedBy} • <span className="font-mono">{a.date}</span>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-cyan-100 dark:bg-cyan-950 text-[#0369a1] dark:text-cyan-300">
                              {a.category}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 5: EVALUATION SCORECARD */}
                  {profileTab === "evaluation" && (
                    <div className="space-y-3">
                      <div className="p-4 rounded-xl bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border border-cyan-500/40 text-white flex items-center justify-between">
                        <div>
                          <span className="text-[11px] text-cyan-200/90">النتيجة النهائية للتقييم الشهري</span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-2xl font-black text-white font-mono tabular-nums">
                              {profileData.evaluation?.finalScore || 95}%
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-[#0891b2] text-white">
                              {profileData.evaluation?.rating || "ممتاز"}
                            </span>
                          </div>
                        </div>
                        <div className="text-left text-[11px] text-cyan-100">
                          <div>شهر: نوفمبر 2026</div>
                          <div className="text-cyan-300 font-semibold">{branding.organizationName}</div>
                        </div>
                      </div>

                      {/* Breakdown Bars */}
                      <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-slate-200 dark:border-[#163d61] space-y-2.5">
                        <span className="text-[11px] font-bold text-[#0a2540] dark:text-cyan-300 block">تفصيل عناصر التقييم (من 100%)</span>

                        <div>
                          <div className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 mb-1">
                            <span>الالتزام بالحضور والانصراف (الوزن: 30%)</span>
                            <span className="font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                              {profileData.evaluation?.breakdown?.attendanceScore || 30} / 30
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-[#06182c] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-[#0891b2] h-full rounded-full"
                              style={{ width: `${((profileData.evaluation?.breakdown?.attendanceScore || 30) / 30) * 100}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 mb-1">
                            <span>الانضباط الميداني والسلامة (الوزن: 30%)</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                              {profileData.evaluation?.breakdown?.disciplineScore || 30} / 30
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-[#06182c] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full"
                              style={{ width: `${((profileData.evaluation?.breakdown?.disciplineScore || 30) / 30) * 100}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 mb-1">
                            <span>تنفيذ الجولات والمهام (الوزن: 30%)</span>
                            <span className="font-bold text-sky-700 dark:text-sky-300 font-mono tabular-nums">
                              {profileData.evaluation?.breakdown?.dutiesScore || 28} / 30
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-[#06182c] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-sky-500 h-full rounded-full"
                              style={{ width: `${((profileData.evaluation?.breakdown?.dutiesScore || 28) / 30) * 100}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 mb-1">
                            <span>المكافآت الإضافية والتميز (الوزن: 10%)</span>
                            <span className="font-bold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                              +{profileData.evaluation?.breakdown?.bonusScore || 5} / 10
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-[#06182c] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-amber-500 h-full rounded-full"
                              style={{ width: `${((profileData.evaluation?.breakdown?.bonusScore || 5) / 10) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 bg-[#f7fbfe] dark:bg-[#06182c] border-t border-slate-200 dark:border-[#143554] flex items-center justify-between">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {branding.systemName} • {branding.organizationName}
              </div>
              <button
                onClick={() => setViewingProfileEmp(null)}
                className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: DELETE EMPLOYEE CONFIRMATION (Manager Only) */}
      {confirmDeleteEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/40 rounded-3xl w-full max-w-md p-6 shadow-2xl text-right animate-in fade-in zoom-in-95 duration-200">
            {/* Warning Icon Badge */}
            <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-500/40">
              <Trash2 className="w-7 h-7" />
            </div>

            {/* Header and Required Prompt Message */}
            <h3 className="text-base font-bold text-[#0a2540] dark:text-white text-center mb-1">
              تأكيد حذف الموظف
            </h3>
            <p className="text-sm font-bold text-rose-600 dark:text-rose-400 text-center mb-4">
              هل أنت متأكد من حذف هذا الموظف؟
            </p>

            {/* Employee Preview Card */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] rounded-2xl p-3.5 mb-4 text-xs space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#143554]">
                <span className="text-slate-500 dark:text-slate-400 font-medium">اسم الموظف:</span>
                <span className="font-bold text-slate-900 dark:text-white text-sm">{confirmDeleteEmp.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">الرقم الوظيفي:</span>
                <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">{confirmDeleteEmp.employeeId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">رقم الجوال:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300" dir="ltr">{confirmDeleteEmp.phone}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-medium">المسمى الوظيفي:</span>
                <span className="text-slate-700 dark:text-slate-300">{confirmDeleteEmp.title || "فرد أمن"}</span>
              </div>
            </div>

            {/* Security Preservation Notice */}
            <div className="p-3 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed mb-6 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-200">
                <Shield className="w-3.5 h-3.5" />
                <span>إجراء الحذف والأرشفة المعتمد:</span>
              </div>
              <p>
                • سيتم <strong>إيقاف حساب الموظف فوراً</strong> ومنعه من تسجيل الدخول إلى المنظومة.
              </p>
              <p>
                • سيتم <strong>حفظ كافة سجلاته السابقة</strong> (الحضور والانصراف، المخالفات، الجزاءات، الأعمال المتميزة، والتقييم) في قاعدة البيانات دون مساس.
              </p>
              <p>
                • يمكنك في أي وقت <strong>استرجاع الموظف وإعادة تفعيله</strong> من خلال تبويب (المؤرشفون والمحذوفون).
              </p>
            </div>

            {/* Actions: Cancel or Confirm Delete */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteEmp(null)}
                className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] active:scale-98 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="flex-1 h-11 bg-rose-600 hover:bg-rose-700 active:scale-98 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isDeleting ? (
                  <span>جاري الحذف...</span>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>تأكيد الحذف</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 6: REJECT PENDING SELF-REGISTRATION CONFIRMATION */}
      {confirmRejectEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/40 rounded-3xl w-full max-w-md p-6 shadow-2xl text-right">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-3 border border-rose-200 dark:border-rose-500/40">
              <UserX className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#0a2540] dark:text-white text-center mb-1">
              رفض طلب تفعيل الحساب
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 text-center mb-4 leading-relaxed">
              هل تريد رفض طلب تفعيل حساب <strong>{confirmRejectEmp.name}</strong>
              {confirmRejectEmp.username ? ` (@${confirmRejectEmp.username})` : ""}؟ سيتم إغلاق الطلب ومنع الحساب من دخول المنظومة.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isRejecting}
                onClick={() => setConfirmRejectEmp(null)}
                className="flex-1 h-10 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleConfirmRejectEmployee}
                className="flex-1 h-10 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {isRejecting ? "جارٍ الرفض..." : "تأكيد الرفض"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
