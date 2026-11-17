import React, { useState, useEffect, useRef } from "react";
import {
  ClipboardList,
  Calendar,
  Clock,
  MapPin,
  Users,
  Plus,
  Pencil,
  Trash2,
  Check,
  AlertCircle,
  X,
  Search,
  Camera,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  ShieldCheck,
  Wrench,
  UserCheck,
  Maximize2,
  SlidersHorizontal,
  Sun,
  Moon,
  Sunset,
  Coffee,
  RotateCw,
  Sparkles,
  Layers,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  FileCheck2,
  TrendingUp,
} from "lucide-react";
import { Shift, AuthUser, InspectionTour, EmployeeWeeklySchedule, DaySchedule, ShiftType } from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";

interface ShiftsViewProps {
  isManager: boolean;
  mode?: "shifts_only" | "tours_only";
}

const DAYS_NAMES = [
  { index: 0, name: "السبت", short: "سبت" },
  { index: 1, name: "الأحد", short: "أحد" },
  { index: 2, name: "الاثنين", short: "اثنين" },
  { index: 3, name: "الثلاثاء", short: "ثلاثاء" },
  { index: 4, name: "الأربعاء", short: "أربعاء" },
  { index: 5, name: "الخميس", short: "خميس" },
  { index: 6, name: "الجمعة", short: "جمعة" },
];

const createDefaultDays = (preset: "morning" | "evening" | "night" = "morning"): DaySchedule[] =>
  DAYS_NAMES.map((d) => {
    const isWork = d.index < 5;
    if (!isWork) {
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: false,
        shiftType: "off",
        shiftName: "راحة أسبوعية",
        startTime: "",
        endTime: "",
      };
    }
    if (preset === "evening") {
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: true,
        shiftType: "evening",
        shiftName: "وردية المساء (ب)",
        startTime: "15:00",
        endTime: "23:00",
      };
    }
    if (preset === "night") {
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: true,
        shiftType: "night",
        shiftName: "وردية الليل (ج)",
        startTime: "23:00",
        endTime: "07:00",
      };
    }
    return {
      dayIndex: d.index,
      dayName: d.name,
      isWorkDay: true,
      shiftType: "morning",
      shiftName: "وردية الصباح (أ)",
      startTime: "07:00",
      endTime: "15:00",
    };
  });

export const ShiftsView: React.FC<ShiftsViewProps> = ({ isManager, mode = "shifts_only" }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  
  // Primary Tab: "schedules" | "inspections" | "templates"
  const [activeTab, setActiveTab] = useState<"schedules" | "inspections" | "templates">(
    mode === "tours_only" ? "inspections" : "schedules"
  );

  useEffect(() => {
    setActiveTab(mode === "tours_only" ? "inspections" : "schedules");
  }, [mode]);

  // Data states
  const [schedules, setSchedules] = useState<EmployeeWeeklySchedule[]>([]);
  const [weekInfo, setWeekInfo] = useState<any>(null);
  const [scheduleStats, setScheduleStats] = useState<any>(null);
  const [inspections, setInspections] = useState<InspectionTour[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<AuthUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Schedules View Controls
  const [viewMode, setViewMode] = useState<"matrix" | "cards">("matrix");
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | "all">("all");
  const [weekOffset, setWeekOffset] = useState<number>(0); // 0 = current week, 1 = next week, -1 = last week

  // Modals for Schedules (Manager Only)
  const [editingSchedule, setEditingSchedule] = useState<EmployeeWeeklySchedule | null>(null);
  const [editDaysForm, setEditDaysForm] = useState<DaySchedule[]>([]);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddScheduleModalOpen, setIsAddScheduleModalOpen] = useState(false);
  const [addScheduleUserId, setAddScheduleUserId] = useState<string>("");
  const [addScheduleDays, setAddScheduleDays] = useState<DaySchedule[]>(createDefaultDays("morning"));
  const [deletingSchedule, setDeletingSchedule] = useState<EmployeeWeeklySchedule | null>(null);
  const [deletingShiftTemplate, setDeletingShiftTemplate] = useState<Shift | null>(null);
  const [isBatchPresetModalOpen, setIsBatchPresetModalOpen] = useState(false);
  const [selectedBatchUsers, setSelectedBatchUsers] = useState<string[]>([]);
  const [batchPresetType, setBatchPresetType] = useState<ShiftType>("morning");
  const [batchCustomStart, setBatchCustomStart] = useState("08:00");
  const [batchCustomEnd, setBatchCustomEnd] = useState("16:00");
  const [batchWorkDays, setBatchWorkDays] = useState<number[]>([0, 1, 2, 3, 4]); // Sat to Wed

  // Search & Filters for Inspections
  const [inspectionSearch, setInspectionSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals for Inspection Tours
  const [showAddTourModal, setShowAddTourModal] = useState(false);
  const [editingTour, setEditingTour] = useState<InspectionTour | null>(null);
  const [deletingTour, setDeletingTour] = useState<InspectionTour | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);

  // Inspection Tour Form State
  const [tourForm, setTourForm] = useState({
    inspectorName: user?.name || "مشرف أمن وسلامة",
    inspectorRole: user?.title || "مشرف أمن وسلامة",
    inspectorPhone: user?.phone || "",
    date: new Date().toISOString().split("T")[0],
    time: new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" }),
    location: "الدور الأرضي ومسارات الطوارئ",
    shiftName: "وردية الصباح (أ)",
    status: "مكتملة بنجاح" as InspectionTour["status"],
    generalNotes: "",
    equipmentName: "",
    equipmentNotes: "",
    photos: [] as string[],
  });

  // Shift Template Modal States
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [shiftName, setShiftName] = useState("");
  const [startTime, setStartTime] = useState("07:00");
  const [endTime, setEndTime] = useState("15:00");
  const [locationName, setLocationName] = useState("");
  const [shiftNotes, setShiftNotes] = useState("");
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);

  // Toast notification
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4500);
  };

  // Fetch all initial data
  const fetchData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [schedRes, inspecRes, shiftsRes, empRes] = await Promise.all([
        fetch("/api/schedules", { cache: "no-store" }),
        fetch("/api/inspections", { cache: "no-store" }),
        fetch("/api/shifts", { cache: "no-store" }),
        fetch("/api/employees", { cache: "no-store" }),
      ]);

      const schedData = await schedRes.json();
      const inspecData = await inspecRes.json();
      const shiftsData = await shiftsRes.json();
      const empData = await empRes.json();

      setSchedules(schedData.schedules || []);
      setWeekInfo(schedData.weekInfo || null);
      setScheduleStats(schedData.stats || null);
      setInspections(inspecData.inspections || []);
      setShifts(shiftsData.shifts || []);
      setEmployees(empData.employees || []);
    } catch {
      if (!silent) showToast("فشل تحميل بيانات الورديات والجولات.", "error");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData(false);
  }, []);

  useSyncRefresh(
    ["shifts", "schedules", "inspections", "employees"],
    () => {
      fetchData(true);
    },
    true
  );

  // Calculate schedule total hours live
  const calculateTotalHours = (days: DaySchedule[]): number => {
    let totalMinutes = 0;
    days.forEach((d) => {
      if (d.isWorkDay && d.startTime && d.endTime) {
        const [sH, sM] = d.startTime.split(":").map(Number);
        const [eH, eM] = d.endTime.split(":").map(Number);
        let startMins = (sH || 0) * 60 + (sM || 0);
        let endMins = (eH || 0) * 60 + (eM || 0);
        if (endMins <= startMins) endMins += 24 * 60;
        totalMinutes += Math.max(0, endMins - startMins);
      }
    });
    return Math.round((totalMinutes / 60) * 10) / 10;
  };

  // Open Edit Schedule Modal for an Employee
  const handleOpenEditSchedule = (sched: EmployeeWeeklySchedule) => {
    setEditingSchedule(sched);
    // Deep copy days so user can edit cleanly
    setEditDaysForm(JSON.parse(JSON.stringify(sched.days)));
    setIsEditModalOpen(true);
  };

  // Update a single day inside editDaysForm
  const handleUpdateDay = (index: number, updates: Partial<DaySchedule>) => {
    setEditDaysForm((prev) => {
      const next = [...prev];
      const target = { ...next[index], ...updates };

      // If user switched to off day
      if (updates.isWorkDay === false) {
        target.isWorkDay = false;
        target.shiftType = "off";
        target.shiftName = "راحة أسبوعية";
        target.startTime = "";
        target.endTime = "";
      } else if (updates.isWorkDay === true && !target.startTime) {
        // Defaults if turned into work day
        target.isWorkDay = true;
        target.shiftType = target.shiftType === "off" ? "morning" : target.shiftType;
        target.shiftName = "وردية الصباح (أ)";
        target.startTime = "07:00";
        target.endTime = "15:00";
      }

      // If shiftType changed
      if (updates.shiftType) {
        if (updates.shiftType === "morning") {
          target.shiftName = "وردية الصباح (أ)";
          target.startTime = "07:00";
          target.endTime = "15:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "evening") {
          target.shiftName = "وردية المساء (ب)";
          target.startTime = "15:00";
          target.endTime = "23:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "night") {
          target.shiftName = "وردية الليل (ج)";
          target.startTime = "23:00";
          target.endTime = "07:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "off") {
          target.shiftName = "راحة أسبوعية";
          target.isWorkDay = false;
          target.startTime = "";
          target.endTime = "";
        } else if (updates.shiftType === "custom") {
          target.shiftName = target.shiftName === "راحة أسبوعية" ? "وردية خاصة" : target.shiftName;
          target.isWorkDay = true;
          if (!target.startTime) target.startTime = "08:00";
          if (!target.endTime) target.endTime = "16:00";
        }
      }

      next[index] = target;
      return next;
    });
  };

  // Quick preset within edit modal
  const handleApplyPresetToEditForm = (type: "morning" | "evening" | "night" | "standard_5_days") => {
    setEditDaysForm((prev) =>
      prev.map((d) => {
        const isWork = d.dayIndex < 5; // Sat-Wed work, Thu-Fri off
        if (!isWork) {
          return {
            ...d,
            isWorkDay: false,
            shiftType: "off",
            shiftName: "راحة أسبوعية",
            startTime: "",
            endTime: "",
          };
        }
        if (type === "morning" || type === "standard_5_days") {
          return {
            ...d,
            isWorkDay: true,
            shiftType: "morning",
            shiftName: "وردية الصباح (أ)",
            startTime: "07:00",
            endTime: "15:00",
          };
        }
        if (type === "evening") {
          return {
            ...d,
            isWorkDay: true,
            shiftType: "evening",
            shiftName: "وردية المساء (ب)",
            startTime: "15:00",
            endTime: "23:00",
          };
        }
        if (type === "night") {
          return {
            ...d,
            isWorkDay: true,
            shiftType: "night",
            shiftName: "وردية الليل (ج)",
            startTime: "23:00",
            endTime: "07:00",
          };
        }
        return d;
      })
    );
  };

  // Copy Saturday hours to all other work days
  const handleCopyFirstDayToAll = () => {
    const firstDay = editDaysForm[0];
    if (!firstDay) return;
    setEditDaysForm((prev) =>
      prev.map((d) => {
        if (!d.isWorkDay) return d;
        return {
          ...d,
          startTime: firstDay.startTime,
          endTime: firstDay.endTime,
          shiftType: firstDay.shiftType,
          shiftName: firstDay.shiftName,
        };
      })
    );
    showToast("تم نسخ مواعيد يوم السبت إلى جميع أيام العمل المحددة.");
  };

  // Submit Schedule Edit
  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;

    try {
      const res = await fetch(`/api/schedules/${editingSchedule.userId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          days: editDaysForm,
          isAutoRenew: true,
        }),
      });

      const data = await res.json();
      if (res.ok && data.schedule) {
        setSchedules((prev) =>
          prev.map((s) => (s.userId === editingSchedule.userId ? data.schedule : s))
        );
        setIsEditModalOpen(false);
        showToast(`تم حفظ جدول الوردية الأسبوعي للموظف (${editingSchedule.userName}) بنجاح.`);
        fetchData(); // Refresh indicators and KPIs
      } else {
        showToast(data.error || "فشل حفظ جدول الموظف.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Trigger Weekly Renewal Confirmation
  const handleConfirmWeeklyRenewal = async () => {
    try {
      const res = await fetch("/api/schedules/renew-confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (res.ok) {
        showToast("✓ تم تأكيد تجديد وترحيل جداول الورديات بنجاح! التجديد مستمر تلقائياً كل أسبوع.");
        if (data.weekInfo) setWeekInfo(data.weekInfo);
      } else {
        showToast(data.error || "فشل تأكيد التجديد.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Batch Presets Submit
  const handleApplyBatchPreset = async () => {
    try {
      const res = await fetch("/api/schedules/batch-preset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          userIds: selectedBatchUsers.length > 0 ? selectedBatchUsers : undefined,
          presetType: batchPresetType,
          customStartTime: batchCustomStart,
          customEndTime: batchCustomEnd,
          workDaysIndices: batchWorkDays,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "تم تطبيق نموذج الوردية بنجاح.");
        setIsBatchPresetModalOpen(false);
        fetchData();
      } else {
        showToast(data.error || "فشل تطبيق النموذج.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Add Employee to Weekly Schedule (Manager only)
  const activeNonManagerEmployees = employees.filter(
    (e) => e.role !== "manager" && !e.isArchived && e.status === "active"
  );

  const handleOpenAddSchedule = () => {
    if (!isManager) return;
    const unscheduled = activeNonManagerEmployees.find(
      (emp) => !schedules.some((s) => s.userId === emp.id)
    );
    setAddScheduleUserId(unscheduled?.id || activeNonManagerEmployees[0]?.id || "");
    setAddScheduleDays(createDefaultDays("morning"));
    setIsAddScheduleModalOpen(true);
  };

  const handleUpdateAddDay = (index: number, updates: Partial<DaySchedule>) => {
    setAddScheduleDays((prev) => {
      const next = [...prev];
      const target = { ...next[index], ...updates };
      if (updates.isWorkDay === false) {
        target.isWorkDay = false;
        target.shiftType = "off";
        target.shiftName = "راحة أسبوعية";
        target.startTime = "";
        target.endTime = "";
      } else if (updates.isWorkDay === true && !target.startTime) {
        target.isWorkDay = true;
        target.shiftType = target.shiftType === "off" ? "morning" : target.shiftType;
        target.shiftName = "وردية الصباح (أ)";
        target.startTime = "07:00";
        target.endTime = "15:00";
      }
      if (updates.shiftType) {
        if (updates.shiftType === "morning") {
          target.shiftName = "وردية الصباح (أ)";
          target.startTime = "07:00";
          target.endTime = "15:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "evening") {
          target.shiftName = "وردية المساء (ب)";
          target.startTime = "15:00";
          target.endTime = "23:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "night") {
          target.shiftName = "وردية الليل (ج)";
          target.startTime = "23:00";
          target.endTime = "07:00";
          target.isWorkDay = true;
        } else if (updates.shiftType === "off") {
          target.shiftName = "راحة أسبوعية";
          target.isWorkDay = false;
          target.startTime = "";
          target.endTime = "";
        } else if (updates.shiftType === "custom") {
          target.shiftName = target.shiftName === "راحة أسبوعية" ? "وردية خاصة" : target.shiftName;
          target.isWorkDay = true;
          if (!target.startTime) target.startTime = "08:00";
          if (!target.endTime) target.endTime = "16:00";
        }
      }
      next[index] = target;
      return next;
    });
  };

  const handleSaveAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !addScheduleUserId) {
      showToast("يرجى اختيار الموظف أولاً.", "error");
      return;
    }
    try {
      const res = await fetch(`/api/schedules/${addScheduleUserId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          days: addScheduleDays,
          isAutoRenew: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.schedule) {
        setIsAddScheduleModalOpen(false);
        showToast(`تمت إضافة جدول الورديات للموظف (${data.schedule.userName}) بنجاح.`);
        fetchData();
      } else {
        showToast(data.error || "فشل إضافة جدول الورديات.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  const handleConfirmDeleteSchedule = async () => {
    if (!isManager || !deletingSchedule) return;
    try {
      const res = await fetch(`/api/schedules/${deletingSchedule.userId}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDeletingSchedule(null);
        showToast(data.message || "تم حذف الموظف من جدول الورديات بنجاح.");
        fetchData();
      } else {
        showToast(data.error || "فشل حذف الجدول.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  // Shift Template Handlers (General Shift Definitions)
  const handleOpenCreateShift = () => {
    setEditingShift(null);
    setShiftName("");
    setStartTime("07:00");
    setEndTime("15:00");
    setLocationName("المقر الرئيسي - مبنى فرع جدة");
    setShiftNotes("");
    setSelectedEmployees([]);
    setIsShiftModalOpen(true);
  };

  const handleOpenEditShift = (shift: Shift) => {
    setEditingShift(shift);
    setShiftName(shift.name);
    setStartTime(shift.startTime);
    setEndTime(shift.endTime);
    setLocationName(shift.locationName);
    setShiftNotes(shift.notes);
    setSelectedEmployees(shift.assignedEmployees || []);
    setIsShiftModalOpen(true);
  };

  const handleConfirmDeleteShift = async () => {
    if (!isManager || !deletingShiftTemplate) return;
    try {
      const res = await fetch(`/api/shifts/${deletingShiftTemplate.id}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      if (res.ok) {
        setShifts((prev) => prev.filter((s) => s.id !== deletingShiftTemplate.id));
        setDeletingShiftTemplate(null);
        showToast("تم حذف الوردية بنجاح.");
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || "فشل حذف الوردية.", "error");
      }
    } catch {
      showToast("فشل حذف الوردية.", "error");
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingShift ? `/api/shifts/${editingShift.id}` : "/api/shifts";
      const method = editingShift ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          name: shiftName,
          startTime,
          endTime,
          locationName,
          assignedEmployees: selectedEmployees,
          notes: shiftNotes,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsShiftModalOpen(false);
        showToast(editingShift ? "تم تعديل الوردية بنجاح." : "تمت إضافة الوردية بنجاح.");
        fetchData();
      }
    } catch {
      showToast("فشل حفظ بيانات الوردية.", "error");
    }
  };

  // Inspection Tours Handlers
  const handleOpenAddTour = () => {
    const defaultInspector = user?.name
      ? `${user.name} (${user.title || (isManager ? "المدير العام" : "فرد أمن")})`
      : employees.length > 0
      ? employees[0].name
      : "مشرف الأمن والسلامة";
    setTourForm({
      inspectorName: defaultInspector,
      inspectorRole: user?.title || (isManager ? "مشرف أمن وسلامة" : "فرد أمن"),
      inspectorPhone: user?.phone || "",
      date: new Date().toISOString().split("T")[0],
      time: new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" }),
      location: "الدور الأرضي ومسارات الطوارئ",
      shiftName: "وردية الصباح (أ)",
      status: "مكتملة بنجاح",
      generalNotes: "",
      equipmentName: "",
      equipmentNotes: "",
      photos: [],
    });
    setShowAddTourModal(true);
  };

  const handleOpenEditTour = (tour: InspectionTour) => {
    setEditingTour(tour);
    setTourForm({
      inspectorName: tour.inspectorName,
      inspectorRole: tour.inspectorRole || "",
      inspectorPhone: tour.inspectorPhone || "",
      date: tour.date,
      time: tour.time,
      location: tour.location,
      shiftName: tour.shiftName || "",
      status: tour.status,
      generalNotes: tour.generalNotes || "",
      equipmentName: tour.equipmentName || "",
      equipmentNotes: tour.equipmentNotes || "",
      photos: tour.photos || [],
    });
  };

  const handleAddTourSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tourForm.inspectorName.trim()) {
      showToast("يرجى إدخال اسم القائم بالجولة التفتيشية.", "error");
      return;
    }
    try {
      const res = await fetch("/api/inspections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(tourForm),
      });
      const data = await res.json();
      if (res.ok && data.tour) {
        setInspections((prev) => [data.tour, ...prev]);
        setShowAddTourModal(false);
        showToast("تم تسجيل الجولة التفتيشية والملاحظات بنجاح.");
      } else {
        showToast(data.error || "فشل تسجيل الجولة.", "error");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  const handleEditTourSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTour) return;
    try {
      const res = await fetch(`/api/inspections/${editingTour.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify(tourForm),
      });
      const data = await res.json();
      if (res.ok && data.tour) {
        setInspections((prev) => prev.map((t) => (t.id === editingTour.id ? data.tour : t)));
        setEditingTour(null);
        showToast("تم تحديث بيانات الجولة والملاحظات بنجاح.");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  const handleDeleteTourConfirm = async () => {
    if (!deletingTour) return;
    try {
      const res = await fetch(`/api/inspections/${deletingTour.id}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "employee",
          "x-user-id": user?.id || "",
        },
      });
      if (res.ok) {
        setInspections((prev) => prev.filter((t) => t.id !== deletingTour.id));
        setDeletingTour(null);
        showToast("تم حذف الجولة التفتيشية بنجاح.");
      }
    } catch {
      showToast("حدث خطأ أثناء الاتصال بالخادم.", "error");
    }
  };

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setTourForm((prev) => ({
            ...prev,
            photos: [...prev.photos, reader.result as string],
            status: prev.status === "مكتملة بنجاح" ? "رُصدت ملاحظات" : prev.status,
          }));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  // Filtered Schedules
  const filteredSchedules = schedules.filter((s) => {
    const matchesSearch =
      s.userName.toLowerCase().includes(scheduleSearch.toLowerCase()) ||
      s.employeeId.toLowerCase().includes(scheduleSearch.toLowerCase()) ||
      (s.title && s.title.toLowerCase().includes(scheduleSearch.toLowerCase()));

    if (!matchesSearch) return false;

    if (selectedDayFilter !== "all") {
      const day = s.days.find((d) => d.dayIndex === selectedDayFilter);
      return day && day.isWorkDay;
    }
    return true;
  });

  // Filtered Inspections
  const filteredTours = inspections.filter((t) => {
    const matchesSearch =
      t.inspectorName.toLowerCase().includes(inspectionSearch.toLowerCase()) ||
      t.location.toLowerCase().includes(inspectionSearch.toLowerCase()) ||
      t.code.toLowerCase().includes(inspectionSearch.toLowerCase()) ||
      t.equipmentName?.toLowerCase().includes(inspectionSearch.toLowerCase()) ||
      t.equipmentNotes?.toLowerCase().includes(inspectionSearch.toLowerCase()) ||
      t.generalNotes?.toLowerCase().includes(inspectionSearch.toLowerCase());
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Current user's own schedule
  const mySchedule = schedules.find((s) => s.userId === user?.id);
  const currentDayIndex = weekInfo?.currentDayIndex ?? (new Date().getDay() + 1) % 7;
  const myTodayDay = mySchedule?.days.find((d) => d.dayIndex === currentDayIndex);

  // Helper to render shift badge
  const renderShiftBadge = (day: DaySchedule) => {
    if (!day.isWorkDay) {
      return (
        <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#143554] text-slate-500 dark:text-slate-400 text-center min-h-[48px]">
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Coffee className="w-3 h-3 text-slate-400" />
            <span>راحة</span>
          </span>
          <span className="text-[9px] text-slate-400 dark:text-slate-500">إجازة أسبوعية</span>
        </div>
      );
    }

    if (day.shiftType === "morning") {
      return (
        <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/35 text-[#0369a1] dark:text-cyan-200 text-center min-h-[48px]">
          <span className="text-[10px] font-bold flex items-center gap-1">
            <Sun className="w-3 h-3 text-[#0891b2] dark:text-cyan-300" />
            <span>صباحية (أ)</span>
          </span>
          <span className="font-mono tabular-nums text-[9px] text-[#0891b2] dark:text-cyan-300 font-semibold" dir="ltr">
            {day.startTime} - {day.endTime}
          </span>
        </div>
      );
    }

    if (day.shiftType === "evening") {
      return (
        <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-center min-h-[48px]">
          <span className="text-[10px] font-bold flex items-center gap-1">
            <Sunset className="w-3 h-3 text-amber-600 dark:text-amber-300" />
            <span>مسائية (ب)</span>
          </span>
          <span className="font-mono tabular-nums text-[9px] text-amber-700 dark:text-amber-300 font-semibold" dir="ltr">
            {day.startTime} - {day.endTime}
          </span>
        </div>
      );
    }

    if (day.shiftType === "night") {
      return (
        <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-500/35 text-indigo-900 dark:text-indigo-200 text-center min-h-[48px]">
          <span className="text-[10px] font-bold flex items-center gap-1">
            <Moon className="w-3 h-3 text-indigo-600 dark:text-indigo-300" />
            <span>ليلية (ج)</span>
          </span>
          <span className="font-mono tabular-nums text-[9px] text-indigo-700 dark:text-indigo-300 font-semibold" dir="ltr">
            {day.startTime} - {day.endTime}
          </span>
        </div>
      );
    }

    // Custom
    return (
      <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-200 text-center min-h-[48px]">
        <span className="text-[10px] font-bold flex items-center gap-1">
          <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-300" />
          <span>{day.shiftName || "خاصة"}</span>
        </span>
        <span className="font-mono tabular-nums text-[9px] text-emerald-700 dark:text-emerald-300 font-semibold" dir="ltr">
          {day.startTime} - {day.endTime}
        </span>
      </div>
    );
  };

  return (
    <div className="bg-[#eef5fa] dark:bg-[#051424] min-h-full p-4 lg:p-6 space-y-5 max-w-7xl mx-auto w-full text-slate-900 dark:text-slate-100 transition-colors" dir="rtl">
      {/* Toast Alert */}
      {notification && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-sm font-bold border transition-all ${
            notification.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400/60"
              : "bg-rose-700 text-white border-rose-400"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-200" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Lightbox / View Photo Modal */}
      {viewingPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setViewingPhoto(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setViewingPhoto(null)}
              className="absolute -top-11 left-0 px-3 py-1.5 text-slate-800 dark:text-white hover:text-rose-600 font-bold flex items-center gap-1.5 text-xs bg-white dark:bg-[#081d33] rounded-xl shadow-md border border-slate-200 dark:border-cyan-500/30"
            >
              <X className="w-4 h-4" />
              <span>إغلاق الصورة</span>
            </button>
            <img
              src={viewingPhoto}
              alt="صورة الملاحظة الميدانية"
              className="max-h-[80vh] w-auto rounded-2xl shadow-2xl border-2 border-cyan-400/60 object-contain bg-white dark:bg-[#081d33]"
            />
          </div>
        </div>
      )}

      {/* Main Header Banner */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 p-4 lg:p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-cyan-500/15 border border-cyan-400/35 rounded-xl text-cyan-300">
              {mode === "tours_only" ? (
                <Camera className="w-6 h-6" />
              ) : (
                <Calendar className="w-6 h-6" />
              )}
            </div>
            <div>
              <h1 className="text-lg lg:text-xl font-black text-white flex flex-wrap items-center gap-2">
                <span>
                  {mode === "tours_only"
                    ? "الجولات المنجزة والتفتيش الميداني"
                    : "جدول الورديات والمناوبات الأسبوعية"}
                </span>
                <span className="text-[11px] font-bold bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 px-2.5 py-0.5 rounded-lg">
                  {branding.organizationName}
                </span>
              </h1>
              <p className="text-xs text-cyan-200/90 mt-1">
                {mode === "tours_only"
                  ? "توثيق ومتابعة الجولات التفتيشية المنجزة وملاحظات المرافق والتصوير الفوري"
                  : "جدول الورديات الأسبوعي وإدارة أوقات العمل والراحة تحت صلاحية المدير الحصرية"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
          {isManager && mode === "shifts_only" && activeTab === "schedules" && (
            <>
              <button
                onClick={handleOpenAddSchedule}
                className="bg-[#0891b2] hover:bg-[#0284c7] text-white font-black text-xs py-2 px-3.5 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة موظف للجدول</span>
              </button>

              <button
                onClick={() => {
                  setSelectedBatchUsers([]);
                  setIsBatchPresetModalOpen(true);
                }}
                className="bg-white/10 hover:bg-white/20 text-white font-bold text-xs py-2 px-3.5 rounded-xl border border-white/15 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-cyan-300" />
                <span>تطبيق نموذج سريع</span>
              </button>

              <button
                onClick={handleConfirmWeeklyRenewal}
                className="bg-white/10 hover:bg-white/20 text-cyan-100 font-bold text-xs py-2 px-3.5 rounded-xl border border-white/15 flex items-center gap-1.5 transition-all cursor-pointer"
                title="تأكيد دورة التجديد الأسبوعي الآلي"
              >
                <RotateCw className="w-4 h-4 text-cyan-300" />
                <span>تأكيد تجديد الأسبوع</span>
              </button>
            </>
          )}

          {mode === "tours_only" && (
            <button
              onClick={handleOpenAddTour}
              className="bg-[#0891b2] hover:bg-[#0284c7] text-white font-black text-xs py-2 px-4 rounded-xl shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>+ تسجيل جولة تفتيشية وتصوير</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Tab Navigation Buttons */}
      {mode === "shifts_only" && (
        <div className="flex items-center gap-2 border-b border-[#cadce9] dark:border-[#143554] pb-2.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab("schedules")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 border cursor-pointer ${
              activeTab === "schedules"
                ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-600 dark:text-slate-300 hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] hover:text-[#0891b2] dark:hover:text-cyan-300 border-[#cadce9] dark:border-cyan-500/25"
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>جدول الورديات الأسبوعي ({schedules.length} موظف)</span>
          </button>

          <button
            onClick={() => setActiveTab("templates")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 border cursor-pointer ${
              activeTab === "templates"
                ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                : "bg-white dark:bg-[#081d33] text-slate-600 dark:text-slate-300 hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] hover:text-[#0891b2] dark:hover:text-cyan-300 border-[#cadce9] dark:border-cyan-500/25"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>تعريفات الورديات العامة ({shifts.length})</span>
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: INDEPENDENT WEEKLY SCHEDULES */}
      {/* ======================================================== */}
      {activeTab === "schedules" && (
        <div className="space-y-4">
          {/* 1. WEEKLY AUTO-RENEWAL EXPLANATION & STATUS BANNER */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 lg:p-5 rounded-2xl shadow-xs space-y-3.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#143554] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 rounded-xl border border-cyan-300/60 dark:border-cyan-500/35">
                  <RotateCw className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>نظام التجديد الأسبوعي الآلي: نشط ومفعّل</span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      (يتجدد تلقائياً كل أسبوع ويطبّق على الحضور والانصراف)
                    </span>
                  </div>
                  <h2 className="text-sm lg:text-base font-black text-[#0a2540] dark:text-white mt-1">
                    كيف يتجدد جدول الورديات تلقائياً؟
                  </h2>
                </div>
              </div>

              {/* Week switcher & Date span */}
              <div className="flex items-center gap-2 self-start md:self-auto bg-[#f7fbfe] dark:bg-[#06182c] p-1.5 rounded-xl border border-slate-200 dark:border-[#163d61] text-xs">
                <button
                  onClick={() => setWeekOffset((prev) => prev - 1)}
                  className="p-1 hover:bg-white dark:hover:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:text-[#0891b2] rounded-lg transition-colors cursor-pointer"
                  title="الأسبوع السابق"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="font-bold text-slate-800 dark:text-slate-100 px-2 tabular-nums">
                  {weekOffset === 0
                    ? `الأسبوع الحالي (${weekInfo?.weekStartDate || "السبت"} إلى ${weekInfo?.weekEndDate || "الجمعة"})`
                    : weekOffset > 0
                    ? `الأسبوع القادم (+${weekOffset})`
                    : `الأسبوع السابق (${weekOffset})`}
                </span>
                <button
                  onClick={() => setWeekOffset((prev) => prev + 1)}
                  className="p-1 hover:bg-white dark:hover:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:text-[#0891b2] rounded-lg transition-colors cursor-pointer"
                  title="الأسبوع القادم"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {weekOffset !== 0 && (
                  <button
                    onClick={() => setWeekOffset(0)}
                    className="text-[10px] bg-[#0891b2] px-2.5 py-1 rounded-lg text-white font-bold mr-1 cursor-pointer"
                  >
                    العودة للحالي
                  </button>
                )}
              </div>
            </div>

            {/* Explanation text */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-slate-200 dark:border-[#163d61] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#0a2540] dark:text-white block mb-0.5">1. دورة أسبوعية مستمرة</span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    يتجدد الجدول تلقائياً مع بداية كل أسبوع جديد (يوم السبت الساعة 00:00). الورديات وأيام العمل والراحة المحددة لكل موظف تستمر أسبوعاً بعد أسبوع دون حاجة لإعادة إدخالها.
                  </p>
                </div>
              </div>

              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-slate-200 dark:border-[#163d61] flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#0a2540] dark:text-white block mb-0.5">2. ربط فوري بسجل الحضور والورديات</span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    كل موظف يُحتسب حضوره وتأخيره وغيابه لحظياً بناءً على مواعيد اليوم المحدد في جدوله الأسبوعي الخاص به، مع مراعاة أيام راحته.
                  </p>
                </div>
              </div>

              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-slate-200 dark:border-[#163d61] flex items-start gap-2.5">
                <Pencil className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#0a2540] dark:text-white block mb-0.5">3. تعديل مرن في أي وقت للمدير</span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    يستطيع المدير تعديل ساعات أي يوم أو تحويله إلى راحة أو عمل، وتنعكس التعديلات والتقارير فوراً على جميع الشاشات.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. EMPLOYEE PERSONAL SCHEDULE CARD */}
          {!isManager && mySchedule && (
            <div className="bg-white dark:bg-[#081d33] border-2 border-[#0891b2]/40 p-4 rounded-2xl shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#143554] pb-2.5">
                <div>
                  <span className="text-[10px] font-bold text-[#0369a1] dark:text-cyan-200 bg-cyan-50 dark:bg-cyan-950/60 px-2.5 py-0.5 rounded-lg border border-cyan-200 dark:border-cyan-500/35">
                    جدولك الأسبوعي الخاص المكلف به
                  </span>
                  <h3 className="text-base font-black text-[#0a2540] dark:text-white mt-1">
                    {user?.name} · الرقم الوظيفي: <span className="font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">{user?.employeeId}</span>
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    إجمالي ساعات العمل المجدولة لك هذا الأسبوع: <strong className="text-slate-800 dark:text-white tabular-nums">{mySchedule.totalWeeklyHours} ساعة</strong>
                  </span>
                </div>

                {myTodayDay && (
                  <div className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-cyan-200 dark:border-cyan-500/30 text-right shrink-0">
                    <span className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-bold block">ورديتك المقررة اليوم ({myTodayDay.dayName}):</span>
                    {myTodayDay.isWorkDay ? (
                      <div>
                        <p className="font-black text-[#0a2540] dark:text-white text-sm">{myTodayDay.shiftName}</p>
                        <span className="text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-bold text-xs block" dir="ltr">
                          {myTodayDay.startTime} - {myTodayDay.endTime}
                        </span>
                      </div>
                    ) : (
                      <p className="font-bold text-slate-500 dark:text-slate-400 text-xs">اليوم يوم راحة أسبوعية لك</p>
                    )}
                  </div>
                )}
              </div>

              {/* 7-Day Mini Cards for the Employee */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
                {mySchedule.days.map((day) => {
                  const isToday = day.dayIndex === currentDayIndex;
                  return (
                    <div
                      key={day.dayIndex}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        isToday
                          ? "bg-cyan-50/70 dark:bg-cyan-950/35 border-[#0891b2] dark:border-cyan-400 ring-2 ring-cyan-500/20"
                          : "bg-white dark:bg-[#06182c] border-slate-200 dark:border-[#143554]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1 border-b border-slate-100 dark:border-[#143554] pb-1">
                        <span className="text-slate-800 dark:text-slate-100">{day.dayName}</span>
                        {isToday && (
                          <span className="text-[9px] bg-[#0891b2] text-white px-1.5 py-0.5 rounded font-bold">
                            اليوم
                          </span>
                        )}
                      </div>
                      {renderShiftBadge(day)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. SCHEDULE STATS ROW */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">إجمالي الموظفين المجدولين</span>
                <p className="text-2xl font-black text-[#0a2540] dark:text-white mt-1 tabular-nums">{schedules.length}</p>
              </div>
              <div className="p-2.5 bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/30 rounded-xl text-[#0891b2] dark:text-cyan-300">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">عاملين اليوم ({weekInfo?.currentDayName || "السبت"})</span>
                <p className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 mt-1 tabular-nums">
                  {scheduleStats?.totalScheduledToday ?? 0}
                </p>
              </div>
              <div className="p-2.5 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 rounded-xl text-sky-600 dark:text-sky-300">
                <Sun className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">في فترة راحة اليوم</span>
                <p className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                  {scheduleStats?.totalOffToday ?? 0}
                </p>
              </div>
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 rounded-xl text-amber-600 dark:text-amber-300">
                <Coffee className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">إجمالي الساعات الأسبوعية</span>
                <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                  {scheduleStats?.totalWeeklyHoursSum ?? 0} س
                </p>
              </div>
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-emerald-600 dark:text-emerald-300">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* 4. SEARCH & DAY FILTER & VIEW TOGGLE BAR */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3.5 rounded-2xl shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              {/* Search */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث باسم الموظف أو الرقم الوظيفي..."
                  value={scheduleSearch}
                  onChange={(e) => setScheduleSearch(e.target.value)}
                  className="w-full pr-9 pl-8 py-2 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 transition-all"
                />
                {scheduleSearch && (
                  <button
                    onClick={() => setScheduleSearch("")}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* View Mode Toggle (Matrix vs Cards) */}
              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  onClick={() => setViewMode("matrix")}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                    viewMode === "matrix"
                      ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960] border-slate-200 dark:border-[#163d61]"
                  }`}
                  title="عرض مصفوفة الجدول الأسبوعي"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>المصفوفة الأسبوعية</span>
                </button>

                <button
                  onClick={() => setViewMode("cards")}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                    viewMode === "cards"
                      ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960] border-slate-200 dark:border-[#163d61]"
                  }`}
                  title="عرض بطاقات الموظفين"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>بطاقات الموظفين</span>
                </button>
              </div>
            </div>

            {/* Day selector */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 dark:border-[#143554]">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold ml-1 shrink-0">فلترة حسب اليوم:</span>
              <button
                onClick={() => setSelectedDayFilter("all")}
                className={`text-xs px-3 py-1 rounded-xl font-bold shrink-0 transition-all border cursor-pointer ${
                  selectedDayFilter === "all"
                    ? "bg-[#0a2540] dark:bg-cyan-500 text-white dark:text-slate-950 border-[#0a2540] dark:border-cyan-500"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960] border-slate-200 dark:border-[#163d61]"
                }`}
              >
                كافة أيام الأسبوع
              </button>

              {DAYS_NAMES.map((d) => (
                <button
                  key={d.index}
                  onClick={() => setSelectedDayFilter(d.index)}
                  className={`text-xs px-3 py-1 rounded-xl font-bold shrink-0 transition-all flex items-center gap-1.5 border cursor-pointer ${
                    selectedDayFilter === d.index
                      ? "bg-[#0a2540] dark:bg-cyan-500 text-white dark:text-slate-950 border-[#0a2540] dark:border-cyan-500 shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960] border-slate-200 dark:border-[#163d61]"
                  }`}
                >
                  <span>{d.name}</span>
                  {d.index === currentDayIndex && (
                    <span className="text-[9px] font-black text-[#0891b2] dark:text-cyan-300">(اليوم)</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* 5. MATRIX TABLE VIEW */}
          {viewMode === "matrix" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white text-[11px] border-b border-cyan-500/30">
                    <tr>
                      <th className="py-3 px-3.5 font-bold min-w-[180px] sticky right-0 bg-[#0a2540] dark:bg-[#06182c] z-10 border-l border-cyan-500/20">
                        الموظف
                      </th>
                      {DAYS_NAMES.map((d) => {
                        const isCurrentDay = d.index === currentDayIndex;
                        const isFiltered = selectedDayFilter === d.index;
                        return (
                          <th
                            key={d.index}
                            className={`py-3 px-2 text-center min-w-[110px] font-bold ${
                              isFiltered
                                ? "bg-[#0891b2] text-white border-x border-cyan-300/50"
                                : isCurrentDay
                                ? "bg-[#0e355c] text-cyan-200"
                                : ""
                            }`}
                          >
                            <div className="flex flex-col items-center gap-0.5">
                              <span>{d.name}</span>
                              {isCurrentDay && (
                                <span className="text-[9px] bg-cyan-400 text-[#061a30] px-1.5 py-0.5 rounded font-bold">
                                  اليوم
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                      <th className="py-3 px-3 text-center min-w-[90px] font-bold">
                        إجمالي الساعات
                      </th>
                      <th className="py-3 px-3 text-center min-w-[100px] font-bold">
                        الإجراء
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                    {filteredSchedules.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-slate-500 dark:text-slate-400 space-y-3">
                          <div className="font-bold text-[#0a2540] dark:text-slate-200 text-xs">
                            {schedules.length === 0
                              ? "جدول الورديات فارغ حالياً — لا توجد أسماء مضافة مسبقاً."
                              : "لا يوجد موظفون يطابقون معايير البحث والفلترة."}
                          </div>
                          {isManager && schedules.length === 0 && (
                            <div>
                              <button
                                onClick={handleOpenAddSchedule}
                                className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                                <span>إضافة موظف لجدول الورديات</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredSchedules.map((sched) => (
                        <tr key={sched.userId} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] transition-colors">
                          {/* Employee Name & Info */}
                          <td className="py-3 px-3.5 font-bold text-slate-900 dark:text-slate-100 sticky right-0 bg-white dark:bg-[#081d33] z-10 border-l border-slate-100 dark:border-[#143554]">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-cyan-50 dark:bg-[#0d2c4b] text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/35 flex items-center justify-center font-bold text-xs shrink-0">
                                {sched.userName.slice(0, 1)}
                              </div>
                              <div className="truncate">
                                <span className="block text-[#0a2540] dark:text-white font-bold text-xs truncate">
                                  {sched.userName}
                                </span>
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                  {sched.employeeId} · {sched.title || "فرد أمن"}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* 7 Days of the Week */}
                          {DAYS_NAMES.map((d) => {
                            const daySchedule = sched.days.find((day) => day.dayIndex === d.index) || {
                              dayIndex: d.index,
                              dayName: d.name,
                              isWorkDay: false,
                              shiftType: "off" as ShiftType,
                              shiftName: "راحة أسبوعية",
                              startTime: "",
                              endTime: "",
                            };
                            const isCurrentDay = d.index === currentDayIndex;

                            return (
                              <td
                                key={d.index}
                                className={`py-2 px-1 text-center ${
                                  isCurrentDay ? "bg-cyan-50/40 dark:bg-cyan-950/20" : ""
                                }`}
                              >
                                {renderShiftBadge(daySchedule)}
                              </td>
                            );
                          })}

                          {/* Total Weekly Hours */}
                          <td className="py-2 px-3 text-center">
                            <span className="font-mono tabular-nums text-xs font-black text-[#0891b2] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2 py-1 rounded-lg border border-cyan-200 dark:border-cyan-500/30">
                              {sched.totalWeeklyHours || calculateTotalHours(sched.days)} س
                            </span>
                          </td>

                          {/* Action Buttons */}
                          <td className="py-2 px-3 text-center">
                            {isManager ? (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => handleOpenEditSchedule(sched)}
                                  className="px-2.5 py-1.5 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#0891b2] text-[#0891b2] dark:text-cyan-300 hover:text-white rounded-xl border border-cyan-200 dark:border-cyan-500/30 hover:border-[#0891b2] text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                  title="تعديل ورديات الموظف"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>تعديل</span>
                                </button>
                                <button
                                  onClick={() => setDeletingSchedule(sched)}
                                  className="p-1.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-xl border border-rose-200 dark:border-rose-500/35 text-[11px] font-bold transition-all active:scale-95 cursor-pointer"
                                  title="حذف الموظف من جدول الورديات"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#0b2540] px-2 py-0.5 rounded-lg border border-slate-200 dark:border-[#163d61]">
                                للاطلاع فقط
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. CARDS VIEW (Responsive & Mobile-First) */}
          {viewMode === "cards" && (
            filteredSchedules.length === 0 ? (
              <div className="bg-white dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-cyan-500/30 rounded-2xl p-10 text-center space-y-3">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {schedules.length === 0
                    ? "جدول الورديات فارغ حالياً — يمكنك إضافة الموظفين وتحديد وردياتهم بنفسك."
                    : "لا يوجد موظفون يطابقون معايير البحث."}
                </p>
                {isManager && schedules.length === 0 && (
                  <button
                    onClick={handleOpenAddSchedule}
                    className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة موظف لجدول الورديات</span>
                  </button>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredSchedules.map((sched) => (
                <div
                  key={sched.userId}
                  className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between border-b border-slate-100 dark:border-[#143554] pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-[#0a2540] text-cyan-300 border border-cyan-400/40 flex items-center justify-center font-bold text-sm">
                        {sched.userName.slice(0, 1)}
                      </div>
                      <div>
                        <h3 className="font-black text-sm text-[#0a2540] dark:text-white">{sched.userName}</h3>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {sched.employeeId} · {sched.title || "فرد أمن"}
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2 py-1 rounded-lg border border-cyan-200 dark:border-cyan-500/30">
                      {sched.totalWeeklyHours} س/أسبوع
                    </span>
                  </div>

                  {/* 7 Day Cards in Card */}
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {DAYS_NAMES.map((d) => {
                      const daySchedule = sched.days.find((day) => day.dayIndex === d.index);
                      const isToday = d.index === currentDayIndex;
                      return (
                        <div key={d.index} className="space-y-1">
                          <span
                            className={`text-[9px] block font-bold ${
                              isToday ? "text-[#0891b2] dark:text-cyan-300" : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {d.short}
                          </span>
                          <div
                            className={`p-1 rounded-lg border text-[9px] font-bold text-center ${
                              !daySchedule || !daySchedule.isWorkDay
                                ? "bg-slate-50 dark:bg-[#06182c] border-slate-200 dark:border-[#143554] text-slate-400"
                                : daySchedule.shiftType === "morning"
                                ? "bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200 dark:border-cyan-500/35 text-[#0369a1] dark:text-cyan-200"
                                : daySchedule.shiftType === "evening"
                                ? "bg-amber-50 dark:bg-amber-950/45 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-200"
                                : daySchedule.shiftType === "night"
                                ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-500/35 text-indigo-800 dark:text-indigo-200"
                                : "bg-emerald-50 dark:bg-emerald-950/45 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200"
                            }`}
                            title={
                              daySchedule?.isWorkDay
                                ? `${daySchedule.shiftName} (${daySchedule.startTime} - ${daySchedule.endTime})`
                                : "راحة أسبوعية"
                            }
                          >
                            {daySchedule?.isWorkDay
                              ? daySchedule.shiftType === "morning"
                                ? "صباح"
                                : daySchedule.shiftType === "evening"
                                ? "مساء"
                                : daySchedule.shiftType === "night"
                                ? "ليل"
                                : "خاص"
                              : "راحة"}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Action */}
                  <div className="pt-2 border-t border-slate-100 dark:border-[#143554] flex items-center justify-between text-xs">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>حالة التجديد: يتجدد تلقائياً</span>
                    </span>
                    {isManager && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditSchedule(sched)}
                          className="px-2.5 py-1 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#0891b2] text-[#0891b2] dark:text-cyan-300 hover:text-white rounded-lg border border-cyan-200 dark:border-cyan-500/30 hover:border-[#0891b2] text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          onClick={() => setDeletingSchedule(sched)}
                          className="p-1.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg border border-rose-200 dark:border-rose-500/35 text-xs font-bold transition-all cursor-pointer"
                          title="حذف من جدول الورديات"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: INSPECTION TOURS & OBSERVATIONS */}
      {/* ======================================================== */}
      {activeTab === "inspections" && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3.5 rounded-2xl shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث باسم المفتش، الدور، المعدة، أو الملاحظة..."
                  value={inspectionSearch}
                  onChange={(e) => setInspectionSearch(e.target.value)}
                  className="w-full pr-9 pl-3 py-2 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                <button
                  onClick={() => setStatusFilter("all")}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all border cursor-pointer ${
                    statusFilter === "all"
                      ? "bg-[#0891b2] text-white border-[#0891b2] shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960] border-slate-200 dark:border-[#163d61]"
                  }`}
                >
                  الكل ({inspections.length})
                </button>
                <button
                  onClick={() => setStatusFilter("مكتملة بنجاح")}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all border cursor-pointer ${
                    statusFilter === "مكتملة بنجاح"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-slate-200 dark:border-[#163d61]"
                  }`}
                >
                  مكتملة بنجاح
                </button>
                <button
                  onClick={() => setStatusFilter("رُصدت ملاحظات")}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all border cursor-pointer ${
                    statusFilter === "رُصدت ملاحظات"
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 border-slate-200 dark:border-[#163d61]"
                  }`}
                >
                  رُصدت ملاحظات
                </button>
              </div>
            </div>
          </div>

          {/* Inspection Cards */}
          <div className="space-y-3.5">
            {filteredTours.length === 0 ? (
              <div className="bg-white dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-cyan-500/30 p-10 rounded-2xl text-center space-y-3 shadow-xs">
                <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-[#0a2540] dark:text-white">
                  لا توجد جولات تفتيشية تطابق معايير البحث
                </p>
                <button
                  onClick={handleOpenAddTour}
                  className="text-xs bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold py-2 px-4 rounded-xl transition-all cursor-pointer"
                >
                  + تسجيل جولة تفتيشية وتصوير
                </button>
              </div>
            ) : (
              filteredTours.map((tour) => {
                const hasEquipmentNote = Boolean(tour.equipmentNotes && tour.equipmentNotes.trim().length > 0);
                const hasPhotos = Boolean(tour.photos && tour.photos.length > 0);

                return (
                  <div
                    key={tour.id}
                    className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2]/60 rounded-2xl p-4 lg:p-5 shadow-xs space-y-3.5 transition-all"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#143554] pb-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-xl bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-300/60 dark:border-cyan-500/35 mt-0.5">
                          <UserCheck className="w-5 h-5" />
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums bg-[#f7fbfe] dark:bg-[#0b2540] border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 font-bold">
                              {tour.code}
                            </span>
                            <h3 className="text-sm lg:text-base font-black text-[#0a2540] dark:text-white">
                              القائم بالجولة: {tour.inspectorName}
                            </h3>
                            {tour.inspectorRole && (
                              <span className="text-[10px] bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md border border-slate-200 dark:border-[#163d61] font-medium">
                                {tour.inspectorRole}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                              <span>{tour.location}</span>
                            </span>
                            <span className="flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              <span dir="ltr">{tour.time}</span>
                            </span>
                            <span className="flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>{tour.date}</span>
                            </span>
                            {tour.shiftName && (
                              <span className="text-slate-700 dark:text-slate-300 font-semibold">الوردية: {tour.shiftName}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-xl border ${
                            tour.status === "مكتملة بنجاح"
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35"
                              : "bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/35"
                          }`}
                        >
                          {tour.status}
                        </span>

                        {isManager && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleOpenEditTour(tour)}
                              className="p-1.5 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-[#0891b2] text-slate-600 dark:text-slate-300 hover:text-white rounded-lg border border-slate-200 dark:border-[#163d61] text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingTour(tour)}
                              className="p-1.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg border border-rose-200 dark:border-rose-500/35 text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {tour.generalNotes && (
                      <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] text-xs text-slate-700 dark:text-slate-200">
                        <span className="font-bold text-slate-500 dark:text-cyan-300 block mb-1">
                          ملاحظات الجولة التفتيشية الميدانية:
                        </span>
                        <p className="leading-relaxed">{tour.generalNotes}</p>
                      </div>
                    )}

                    {hasEquipmentNote && (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 text-xs space-y-1.5">
                        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                          <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>
                            ملاحظة مرصودة على المعدات أو مرافق المبنى:
                            {tour.equipmentName ? ` (${tour.equipmentName})` : ""}
                          </span>
                        </div>
                        <p className="text-amber-900 dark:text-amber-200 leading-relaxed pr-6 font-medium">
                          {tour.equipmentNotes}
                        </p>
                      </div>
                    )}

                    {hasPhotos && (
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#143554]">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5">
                            <Camera className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                            <span>صور التوثيق الميداني المرفقة ({tour.photos.length} صورة):</span>
                          </span>
                          <span className="text-[10px] text-slate-400">انقر على أي صورة لتكبيرها</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {tour.photos.map((photo, pIdx) => (
                            <div
                              key={pIdx}
                              onClick={() => setViewingPhoto(photo)}
                              className="group relative cursor-pointer overflow-hidden rounded-xl border border-[#cadce9] dark:border-cyan-500/30 hover:border-[#0891b2] transition-all shadow-xs w-24 h-20 bg-slate-100 dark:bg-[#06182c]"
                            >
                              <img
                                src={photo}
                                alt={`توثيق ${pIdx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Maximize2 className="w-4 h-4 text-white" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: GENERAL SHIFT TEMPLATES */}
      {/* ======================================================== */}
      {activeTab === "templates" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-4 rounded-2xl shadow-xs">
            <div>
              <h2 className="text-sm font-bold text-[#0a2540] dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>النماذج والتعريفات العامة للورديات</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                فترات العمل والمناوبة الرسمية المعتمدة في {branding.organizationName}
              </p>
            </div>

            {isManager && (
              <button
                onClick={handleOpenCreateShift}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة وردية عمل</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {shifts.map((shift) => (
              <div
                key={shift.id}
                className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <h3 className="font-bold text-sm text-[#0a2540] dark:text-white">{shift.name}</h3>
                    {isManager && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditShift(shift)}
                          className="p-1.5 text-slate-400 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingShiftTemplate(shift)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                          title="حذف الوردية"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{shift.startTime} - {shift.endTime}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                    <span>{shift.locationName}</span>
                  </div>

                  {shift.notes && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-100 dark:border-[#163d61] p-2.5 rounded-xl">
                      {shift.notes}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDIT EMPLOYEE WEEKLY SCHEDULE (MANAGER ONLY) */}
      {/* ======================================================== */}
      {isEditModalOpen && editingSchedule && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 lg:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-4xl w-full p-4 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div>
                <span className="text-[10px] font-bold text-[#0369a1] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2.5 py-0.5 rounded-lg border border-cyan-200 dark:border-cyan-500/35">
                  تعديل الجدول الأسبوعي المستقل
                </span>
                <h3 className="text-base font-black text-[#0a2540] dark:text-white mt-1">
                  الموظف: {editingSchedule.userName} (<span className="font-mono tabular-nums">{editingSchedule.employeeId}</span>)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  حدد وقت الحضور والانصراف لكل يوم على حدة، وحدد أيام العمل وأيام الراحة بحرية تامة
                </p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Presets Bar */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>تعبئة سريعة للأسبوع:</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApplyPresetToEditForm("morning")}
                  className="px-2.5 py-1 bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 text-[#0369a1] dark:text-cyan-200 rounded-lg border border-cyan-200 dark:border-cyan-500/35 text-[11px] font-bold transition-colors"
                >
                  صباحي معتاد (07:00-15:00)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPresetToEditForm("evening")}
                  className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded-lg border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold transition-colors"
                >
                  مسائي (15:00-23:00)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPresetToEditForm("night")}
                  className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-800 dark:text-indigo-300 rounded-lg border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-bold transition-colors"
                >
                  ليلي (23:00-07:00)
                </button>
                <button
                  type="button"
                  onClick={handleCopyFirstDayToAll}
                  className="px-2.5 py-1 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-300 rounded-lg border border-teal-200 dark:border-teal-500/30 text-[11px] font-bold transition-colors"
                >
                  نسخ وقت السبت للجميع
                </button>
              </div>
            </div>

            {/* Form for 7 Days */}
            <form onSubmit={handleSaveSchedule} className="space-y-3">
              <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pl-1">
                {editDaysForm.map((day, idx) => (
                  <div
                    key={day.dayIndex}
                    className={`p-3 rounded-xl border transition-all ${
                      day.isWorkDay
                        ? "bg-white dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468]"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540]/70 border-slate-200/80 dark:border-[#163d61] opacity-90"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Day Name & Work/Rest Toggle */}
                      <div className="flex items-center gap-3">
                        <span className="font-black text-sm text-[#0a2540] dark:text-white w-16">{day.dayName}</span>
                        <div className="flex items-center bg-slate-100 dark:bg-[#0b2540] p-1 rounded-xl border border-slate-200 dark:border-[#163d61]">
                          <button
                            type="button"
                            onClick={() => handleUpdateDay(idx, { isWorkDay: true })}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                              day.isWorkDay
                                ? "bg-[#0891b2] text-white shadow-xs"
                                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            يوم عمل
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateDay(idx, { isWorkDay: false })}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                              !day.isWorkDay
                                ? "bg-white dark:bg-[#06182c] text-slate-800 dark:text-cyan-200 shadow-xs border border-slate-200 dark:border-cyan-500/30"
                                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            راحة أسبوعية
                          </button>
                        </div>
                      </div>

                      {/* Shift Type and Timings (if work day) */}
                      {day.isWorkDay ? (
                        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end text-xs">
                          {/* Shift Type Selector */}
                          <select
                            value={day.shiftType}
                            onChange={(e) =>
                              handleUpdateDay(idx, { shiftType: e.target.value as ShiftType })
                            }
                            className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                          >
                            <option value="morning">وردية صباحية (07:00 - 15:00)</option>
                            <option value="evening">وردية مسائية (15:00 - 23:00)</option>
                            <option value="night">وردية ليلية (23:00 - 07:00)</option>
                            <option value="custom">وردية خاصة / مرنة</option>
                          </select>

                          {/* Start Time */}
                          <div className="flex items-center gap-1 bg-[#f7fbfe] dark:bg-[#0b2540] px-2.5 py-1 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">حضور:</span>
                            <input
                              type="time"
                              required={day.isWorkDay}
                              value={day.startTime}
                              onChange={(e) => handleUpdateDay(idx, { startTime: e.target.value })}
                              className="bg-transparent text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums focus:outline-none"
                            />
                          </div>

                          {/* End Time */}
                          <div className="flex items-center gap-1 bg-[#f7fbfe] dark:bg-[#0b2540] px-2.5 py-1 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">انصراف:</span>
                            <input
                              type="time"
                              required={day.isWorkDay}
                              value={day.endTime}
                              onChange={(e) => handleUpdateDay(idx, { endTime: e.target.value })}
                              className="bg-transparent text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-bold self-end sm:self-center">
                          إجازة أسبوعية غير محتسبة في ساعات العمل
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Summary & Actions */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-[#163d61] text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-300">إجمالي ساعات العمل الأسبوعية المحتسبة:</span>
                  <strong className="text-sm font-mono tabular-nums text-[#0369a1] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2.5 py-0.5 rounded-lg border border-cyan-200 dark:border-cyan-500/35">
                    {calculateTotalHours(editDaysForm)} ساعة
                  </strong>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl transition-colors"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-xs transition-colors"
                  >
                    حفظ وتطبيق الجدول
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: BATCH PRESET TO EMPLOYEES (MANAGER ONLY) */}
      {/* ======================================================== */}
      {isBatchPresetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-slate-800 dark:text-slate-100 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div>
                <h3 className="font-black text-base text-[#0a2540] dark:text-white">
                  تطبيق نموذج وردية سريع على الموظفين
                </h3>
                <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                  تخصيص وردية واحدة وتطبيقها فوراً على جميع أو موظفين محددين
                </p>
              </div>
              <button
                onClick={() => setIsBatchPresetModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1.5">نوع الوردية المراد تطبيقها:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchPresetType("morning")}
                    className={`p-2.5 rounded-xl border text-right font-bold transition-all ${
                      batchPresetType === "morning"
                        ? "bg-cyan-50 dark:bg-cyan-950/50 border-[#0891b2] dark:border-cyan-400 text-[#0369a1] dark:text-cyan-200 ring-1 ring-[#0891b2]/25"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <span>وردية الصباح (أ)</span>
                    <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
                      07:00 - 15:00
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBatchPresetType("evening")}
                    className={`p-2.5 rounded-xl border text-right font-bold transition-all ${
                      batchPresetType === "evening"
                        ? "bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-300 ring-1 ring-amber-500/20"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <span>وردية المساء (ب)</span>
                    <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
                      15:00 - 23:00
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBatchPresetType("night")}
                    className={`p-2.5 rounded-xl border text-right font-bold transition-all ${
                      batchPresetType === "night"
                        ? "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-indigo-900 dark:text-indigo-300 ring-1 ring-indigo-500/20"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <span>وردية الليل (ج)</span>
                    <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
                      23:00 - 07:00
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBatchPresetType("custom")}
                    className={`p-2.5 rounded-xl border text-right font-bold transition-all ${
                      batchPresetType === "custom"
                        ? "bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-900 dark:text-teal-300 ring-1 ring-teal-500/20"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#123960]"
                    }`}
                  >
                    <span>وردية خاصة مرنة</span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      تحديد ساعات مخصصة
                    </span>
                  </button>
                </div>
              </div>

              {batchPresetType === "custom" && (
                <div className="grid grid-cols-2 gap-2 bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 font-bold text-[10px] mb-1">وقت الحضور</label>
                    <input
                      type="time"
                      value={batchCustomStart}
                      onChange={(e) => setBatchCustomStart(e.target.value)}
                      className="w-full bg-white dark:bg-[#06182c] p-2 rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 font-bold text-[10px] mb-1">وقت الانصراف</label>
                    <input
                      type="time"
                      value={batchCustomEnd}
                      onChange={(e) => setBatchCustomEnd(e.target.value)}
                      className="w-full bg-white dark:bg-[#06182c] p-2 rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1.5">
                  الموظفون المستهدفون ({selectedBatchUsers.length === 0 ? "جميع الموظفين" : `${selectedBatchUsers.length} محدد`}):
                </label>
                <div className="max-h-36 overflow-y-auto space-y-1 bg-[#f7fbfe] dark:bg-[#0b2540] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  <div className="flex items-center justify-between pb-1.5 mb-1 border-b border-slate-200 dark:border-[#163d61]">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">تحديد الكل أو موظفين معينين:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBatchUsers(
                          selectedBatchUsers.length === schedules.length
                            ? []
                            : schedules.map((s) => s.userId)
                        )
                      }
                      className="text-[10px] text-[#0891b2] dark:text-cyan-300 font-bold hover:underline"
                    >
                      {selectedBatchUsers.length === schedules.length ? "إلغاء التحديد" : "تحديد الكل"}
                    </button>
                  </div>
                  {schedules.map((s) => (
                    <label
                      key={s.userId}
                      className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#06182c] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={
                          selectedBatchUsers.length === 0 || selectedBatchUsers.includes(s.userId)
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedBatchUsers((prev) => [...prev, s.userId]);
                          } else {
                            setSelectedBatchUsers((prev) => prev.filter((id) => id !== s.userId));
                          }
                        }}
                        className="rounded accent-[#0891b2]"
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{s.userName}</span>
                      <span className="text-slate-400 font-mono tabular-nums text-[10px]">({s.employeeId})</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
              <button
                type="button"
                onClick={() => setIsBatchPresetModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleApplyBatchPreset}
                className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-xs"
              >
                تطبيق الوردية الآن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD INSPECTION TOUR (PRESERVED) */}
      {/* ======================================================== */}
      {showAddTourModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-2xl w-full p-5 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 rounded-xl border border-cyan-200 dark:border-cyan-500/35">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#0a2540] dark:text-white">
                    تسجيل جولة تفتيشية وتوثيق الملاحظات والتصوير
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    تسجيل اسم المفتش، الدور والمسار، وملاحظات المعدات مع إمكانية التقاط صور مباشرة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddTourModal(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddTourSubmit} className="space-y-4 text-xs">
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-3">
                <h4 className="font-bold text-[#0891b2] dark:text-cyan-300 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4" />
                  <span>بيانات الشخص القائم بالجولة التفتيشية</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                      اسم المفتش / القائم بالجولة *
                    </label>
                    <input
                      type="text"
                      required
                      value={tourForm.inspectorName}
                      onChange={(e) => setTourForm({ ...tourForm, inspectorName: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">المسمى الوظيفي</label>
                    <input
                      type="text"
                      value={tourForm.inspectorRole}
                      onChange={(e) => setTourForm({ ...tourForm, inspectorRole: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع أو المسار</label>
                    <input
                      type="text"
                      value={tourForm.location}
                      onChange={(e) => setTourForm({ ...tourForm, location: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">التاريخ</label>
                    <input
                      type="date"
                      value={tourForm.date}
                      onChange={(e) => setTourForm({ ...tourForm, date: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الوقت</label>
                    <input
                      type="text"
                      value={tourForm.time}
                      onChange={(e) => setTourForm({ ...tourForm, time: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">
                    الملاحظات العامة على الجولة التفتيشية
                  </label>
                  <textarea
                    rows={2}
                    value={tourForm.generalNotes}
                    onChange={(e) => setTourForm({ ...tourForm, generalNotes: e.target.value })}
                    placeholder="اكتب ملاحظاتك على مسارات الإخلاء والإنارة وأبواب الطوارئ..."
                    className="w-full p-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Photo Attachment Section */}
              <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] space-y-2">
                <label className="block text-slate-700 dark:text-slate-200 font-bold">
                  توثيق الملاحظات بالتصوير الفوتوغرافي المباشر:
                </label>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer px-3.5 py-2 bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 text-[#0369a1] dark:text-cyan-200 rounded-xl border border-cyan-200 dark:border-cyan-500/35 flex items-center gap-2 font-bold transition-colors">
                    <Camera className="w-4 h-4" />
                    <span>التقاط صورة بكاميرا الجوال / رفع ملف</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      capture="environment"
                      onChange={handlePhotoCapture}
                      className="hidden"
                    />
                  </label>
                </div>

                {tourForm.photos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {tourForm.photos.map((p, idx) => (
                      <div key={idx} className="relative w-20 h-16 rounded-lg overflow-hidden border border-cyan-400/50 bg-white dark:bg-[#06182c]">
                        <img src={p} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setTourForm((prev) => ({
                              ...prev,
                              photos: prev.photos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-0 right-0 bg-red-600 text-white p-0.5 rounded-bl"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setShowAddTourModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-xs"
                >
                  حفظ الجولة والملاحظات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal for Tour */}
      {deletingTour && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-sm w-full p-5 space-y-3 text-slate-800 dark:text-slate-100 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-black text-base text-[#0a2540] dark:text-white">تأكيد حذف الجولة التفتيشية</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من حذف الجولة (<span className="font-mono font-bold">{deletingTour.code}</span>) وملاحظاتها؟
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingTour(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs"
              >
                إلغاء
              </button>
              <button
                onClick={handleDeleteTourConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs"
              >
                نعم، حذف الجولة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Shift Create/Edit Modal (Preserved) */}
      {isShiftModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <h3 className="font-black text-base text-[#0a2540] dark:text-white">
                {editingShift ? "تعديل الوردية" : "إضافة وردية جديدة"}
              </h3>
              <button
                onClick={() => setIsShiftModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveShift} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">اسم الوردية</label>
                <input
                  type="text"
                  required
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  placeholder="مثال: وردية الصباح (أ)"
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#06182c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">وقت البدء</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#06182c]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">وقت الانتهاء</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#06182c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الموقع / نطاق العمل</label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#06182c]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 focus:bg-white dark:focus:bg-[#06182c]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  حفظ الوردية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD EMPLOYEE TO WEEKLY SCHEDULE (MANAGER ONLY) */}
      {isAddScheduleModalOpen && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 lg:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-4xl w-full p-4 lg:p-6 shadow-2xl space-y-4 my-8 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div>
                <span className="text-[10px] font-bold text-[#0369a1] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2.5 py-0.5 rounded-lg border border-cyan-200 dark:border-cyan-500/35">
                  إضافة وتخصيص جدول الورديات (المدير فقط)
                </span>
                <h3 className="text-base font-black text-[#0a2540] dark:text-white mt-1">
                  إضافة موظف إلى جدول الورديات الأسبوعي
                </h3>
              </div>
              <button
                onClick={() => setIsAddScheduleModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeNonManagerEmployees.length === 0 ? (
              <div className="p-6 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded-2xl text-center space-y-2 text-xs">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  لا يوجد موظفون مضافون حالياً في قائمة الموظفين.
                </p>
                <p className="text-amber-800 dark:text-amber-300">
                  يرجى إضافة أسماء الموظفين أولاً من قائمة (إدارة الموظفين)، ثم العودة هنا لإضافتهم وتحديد وردياتهم.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddScheduleModalOpen(false)}
                  className="mt-2 px-4 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl font-bold cursor-pointer"
                >
                  حسناً
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveAddSchedule} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">اختر الموظف:</label>
                  <select
                    required
                    value={addScheduleUserId}
                    onChange={(e) => setAddScheduleUserId(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    {activeNonManagerEmployees.map((emp) => {
                      const alreadyIn = schedules.some((s) => s.userId === emp.id);
                      return (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.employeeId}) {alreadyIn ? "— موجود في الجدول (سيتم تحديثه)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200">تعبئة سريعة:</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddScheduleDays(createDefaultDays("morning"))}
                      className="px-2.5 py-1 bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 text-[#0369a1] dark:text-cyan-200 rounded-lg border border-cyan-200 dark:border-cyan-500/35 font-bold cursor-pointer"
                    >
                      صباحي (07:00-15:00)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddScheduleDays(createDefaultDays("evening"))}
                      className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded-lg border border-amber-200 dark:border-amber-500/30 font-bold cursor-pointer"
                    >
                      مسائي (15:00-23:00)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddScheduleDays(createDefaultDays("night"))}
                      className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-800 dark:text-indigo-300 rounded-lg border border-indigo-200 dark:border-indigo-500/30 font-bold cursor-pointer"
                    >
                      ليلي (23:00-07:00)
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-[45vh] overflow-y-auto pl-1">
                  {addScheduleDays.map((day, idx) => (
                    <div
                      key={day.dayIndex}
                      className={`p-3 rounded-xl border ${
                        day.isWorkDay
                          ? "bg-white dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468]"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540]/70 border-slate-200/80 dark:border-[#163d61]"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3">
                          <span className="font-black text-sm text-[#0a2540] dark:text-white w-16">{day.dayName}</span>
                          <div className="flex items-center bg-slate-100 dark:bg-[#0b2540] p-1 rounded-xl border border-slate-200 dark:border-[#163d61]">
                            <button
                              type="button"
                              onClick={() => handleUpdateAddDay(idx, { isWorkDay: true })}
                              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                                day.isWorkDay ? "bg-[#0891b2] text-white" : "text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              يوم عمل
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateAddDay(idx, { isWorkDay: false })}
                              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                                !day.isWorkDay
                                  ? "bg-white dark:bg-[#06182c] text-slate-800 dark:text-cyan-200 border border-slate-200 dark:border-cyan-500/30"
                                  : "text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              راحة
                            </button>
                          </div>
                        </div>

                        {day.isWorkDay && (
                          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                            <select
                              value={day.shiftType}
                              onChange={(e) =>
                                handleUpdateAddDay(idx, { shiftType: e.target.value as ShiftType })
                              }
                              className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                            >
                              <option value="morning">وردية صباحية (07:00 - 15:00)</option>
                              <option value="evening">وردية مسائية (15:00 - 23:00)</option>
                              <option value="night">وردية ليلية (23:00 - 07:00)</option>
                              <option value="custom">وردية خاصة</option>
                            </select>
                            <input
                              type="time"
                              value={day.startTime}
                              onChange={(e) => handleUpdateAddDay(idx, { startTime: e.target.value })}
                              className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                            />
                            <input
                              type="time"
                              value={day.endTime}
                              onChange={(e) => handleUpdateAddDay(idx, { endTime: e.target.value })}
                              className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#163d61]">
                  <button
                    type="button"
                    onClick={() => setIsAddScheduleModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-xs cursor-pointer"
                  >
                    حفظ وإضافة للجدول
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: DELETE SCHEDULE CONFIRMATION (MANAGER ONLY) */}
      {deletingSchedule && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-sm w-full p-5 space-y-3 text-slate-800 dark:text-slate-100 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-black text-base text-[#0a2540] dark:text-white">حذف من جدول الورديات</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من حذف جدول الموظف (<strong>{deletingSchedule.userName}</strong>) من قائمة الورديات؟
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingSchedule(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmDeleteSchedule}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                نعم، حذف من الجدول
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE SHIFT TEMPLATE CONFIRMATION (MANAGER ONLY) */}
      {deletingShiftTemplate && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-sm w-full p-5 space-y-3 text-slate-800 dark:text-slate-100 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-black text-base text-[#0a2540] dark:text-white">تأكيد حذف الوردية</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من حذف <strong>{deletingShiftTemplate.name}</strong> نهائياً؟
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingShiftTemplate(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0b2540] dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmDeleteShift}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                نعم، حذف الوردية
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
