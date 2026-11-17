import React, { useCallback, useEffect, useState } from "react";
import {
  HardHat,
  Shield,
  Hand,
  Footprints,
  Plus,
  ChevronLeft,
  X,
  CheckCircle2,
  Clock,
  Layers,
  Pencil,
  Trash2,
  PackageCheck,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { EquipmentOrder, SafetyEquipment } from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface EquipmentViewProps {
  onBack?: () => void;
}

function getEquipmentIcon(name: string, type?: string) {
  const combined = `${name} ${type || ""}`;
  if (combined.includes("خوذ")) return HardHat;
  if (combined.includes("سترة") || combined.includes("سترات") || combined.includes("درع")) return Shield;
  if (combined.includes("قفاز")) return Hand;
  if (combined.includes("حذاء") || combined.includes("أحذية")) return Footprints;
  return Layers;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const [equipment, setEquipment] = useState<SafetyEquipment[]>([]);
  const [orders, setOrders] = useState<EquipmentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [selectedGear, setSelectedGear] = useState<SafetyEquipment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit Equipment Modal (Manager)
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState<SafetyEquipment | null>(null);
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState("معدات حماية شخصية");
  const [formLocation, setFormLocation] = useState("مستودع السلامة الرئيسي");
  const [formQuantity, setFormQuantity] = useState("20");
  const [formStatus, setFormStatus] = useState<"صالح" | "يحتاج صيانة" | "غير متوفر">("صالح");
  const [formDescription, setFormDescription] = useState("");
  const [savingEquipment, setSavingEquipment] = useState(false);

  // Order New Equipment Modal (Employee & Manager)
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderEquipmentId, setOrderEquipmentId] = useState("");
  const [orderItem, setOrderItem] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);

  const showToast = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3000);
  };

  const fetchEquipmentData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [eqRes, ordersRes] = await Promise.all([
        fetch("/api/equipment", { cache: "no-store" }),
        fetch("/api/equipment/orders", {
          cache: "no-store",
          headers: {
            "x-user-id": user?.id || "",
            "x-user-role": user?.role || "",
          },
        }),
      ]);
      if (eqRes.ok) {
        const eqData = await eqRes.json();
        const list = Array.isArray(eqData.equipment) ? (eqData.equipment as SafetyEquipment[]) : [];
        setEquipment(list);
        setSelectedGear((prev) => (prev ? list.find((i) => i.id === prev.id) || null : null));
      }
      if (ordersRes.ok) {
        const ordData = await ordersRes.json();
        setOrders(Array.isArray(ordData.orders) ? ordData.orders : []);
      }
    } catch {
      // ignore transient errors
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    fetchEquipmentData(false);
  }, [fetchEquipmentData]);

  useSyncRefresh(
    ["equipment"],
    () => {
      fetchEquipmentData(true);
    },
    true
  );

  const openAddEquipmentModal = () => {
    setEditingEquipment(null);
    setFormName("");
    setFormType("معدات حماية شخصية");
    setFormLocation("مستودع السلامة الرئيسي");
    setFormQuantity("20");
    setFormStatus("صالح");
    setFormDescription("");
    setIsManageModalOpen(true);
  };

  const openEditEquipmentModal = (item: SafetyEquipment) => {
    setEditingEquipment(item);
    setFormName(item.name);
    setFormType(item.type || "معدات حماية شخصية");
    setFormLocation(item.location || "مستودع السلامة الرئيسي");
    setFormQuantity(String(item.quantity ?? 0));
    setFormStatus((item.status as any) || "صالح");
    setFormDescription(item.description || item.notes || "");
    setSelectedGear(null);
    setIsManageModalOpen(true);
  };

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !formName.trim()) return;
    setSavingEquipment(true);
    try {
      const endpoint = editingEquipment
        ? `/api/equipment/${encodeURIComponent(editingEquipment.id)}`
        : "/api/equipment";
      const method = editingEquipment ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          name: formName.trim(),
          type: formType.trim(),
          location: formLocation.trim(),
          quantity: Number(formQuantity) || 0,
          status: formStatus,
          description: formDescription.trim(),
          notes: formDescription.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "تعذر حفظ بيانات المعدة.");
        return;
      }
      setIsManageModalOpen(false);
      await fetchEquipmentData(true);
      showToast(
        "ok",
        editingEquipment
          ? "تم تعديل بيانات المعدة ومزامنتها لجميع الموظفين!"
          : "تمت إضافة المعدة الجديدة ومزامنتها لجميع الموظفين!"
      );
    } catch {
      showToast("err", "خطأ في الاتصال بالخادم.");
    } finally {
      setSavingEquipment(false);
    }
  };

  const handleDeleteEquipment = async (id: string) => {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/equipment/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "تعذر حذف المعدة.");
        return;
      }
      setConfirmDeleteId(null);
      setSelectedGear(null);
      await fetchEquipmentData(true);
      showToast("ok", "تم حذف المعدة ومزامنة الحذف لدى جميع الموظفين.");
    } catch {
      showToast("err", "تعذر الاتصال بالخادم.");
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = orderItem.trim() || equipment[0]?.name || "معدات سلامة";
    setOrderSubmitting(true);
    try {
      const matched = equipment.find((eq) => eq.id === orderEquipmentId || eq.name === targetName);
      const res = await fetch("/api/equipment/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          equipmentId: matched?.id || null,
          itemName: targetName,
          quantity: Number(quantity) || 1,
          notes: orderNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "تعذر إرسال طلب المعدات.");
        return;
      }
      setOrderSuccess(true);
      await fetchEquipmentData(true);
      setTimeout(() => {
        setOrderSuccess(false);
        setIsOrderModalOpen(false);
        setOrderNotes("");
        setQuantity("1");
      }, 1400);
    } catch {
      showToast("err", "تعذر الاتصال بالخادم.");
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleOrderDecision = async (orderId: string, status: "approved" | "rejected") => {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/equipment/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("err", data.error || "تعذر تحديث حالة الطلب.");
        return;
      }
      await fetchEquipmentData(true);
      showToast("ok", data.message || "تم تحديث حالة الطلب.");
    } catch {
      showToast("err", "تعذر الاتصال بالخادم.");
    }
  };

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors" dir="rtl">
      {/* 1. TOP APP BAR */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-white hover:text-cyan-300 hover:bg-white/10 transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
          معدات السلامة
        </h2>
        {isManager ? (
          <button
            onClick={openAddEquipmentModal}
            className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/40 text-cyan-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة</span>
          </button>
        ) : (
          <div className="w-6" />
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mx-4 mt-3 p-3 rounded-xl border text-xs font-bold text-center flex items-center justify-center gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-200"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 2. CENTER EQUIPMENT GRID */}
      <div className="p-4 sm:p-6 max-w-2xl mx-auto w-full my-auto space-y-5">
        {loading ? (
          <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400 font-bold">
            جاري تحميل معدات السلامة من القاعدة المركزية...
          </div>
        ) : equipment.length === 0 ? (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-6 text-center space-y-2">
            <Layers className="w-10 h-10 text-[#0891b2] mx-auto opacity-75" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              لا توجد معدات مسجلة حالياً في المستودع.
            </p>
            {isManager && (
              <button
                onClick={openAddEquipmentModal}
                className="px-4 py-2 brand-primary-btn rounded-xl text-xs font-bold cursor-pointer"
              >
                + إضافة أول معدة سلامة
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {equipment.map((gear) => {
              const Icon = getEquipmentIcon(gear.name, gear.type);
              const qty = gear.quantity ?? 0;
              return (
                <div
                  key={gear.id}
                  onClick={() => {
                    setConfirmDeleteId(null);
                    setSelectedGear(gear);
                  }}
                  className="cursor-pointer bg-white dark:bg-[#081d33] hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-xs transition-all hover:scale-[1.02] min-h-[155px]"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mb-2.5">
                    <Icon className="w-7 h-7" />
                  </div>
                  <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white line-clamp-2">
                    {gear.name}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-cyan-200/80 font-mono mt-1">
                    {qty} قطعة متاحة
                  </span>
                  <span
                    className={`mt-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                      gear.status === "صالح"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : gear.status === "يحتاج صيانة"
                        ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {gear.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. ACTION BUTTONS */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={() => {
              const first = equipment[0];
              setOrderEquipmentId(first?.id || "");
              setOrderItem(first?.name || "خوذات السلامة");
              setIsOrderModalOpen(true);
            }}
            className="flex-1 h-12 brand-primary-btn active:scale-[0.99] rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>طلب معدات جديدة</span>
          </button>
          {isManager && (
            <button
              onClick={openAddEquipmentModal}
              className="sm:w-48 h-12 bg-white dark:bg-[#081d33] hover:bg-cyan-50 dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              <span>إضافة لصنف المستودع</span>
            </button>
          )}
        </div>

        {/* 4. RECENT EQUIPMENT SUPPLY ORDERS */}
        {orders.length > 0 && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-2">
              <h3 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0891b2]" />
                <span>{isManager ? "طلبات صرف المعدات الواردة" : "طلباتي لصرف المعدات"}</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {orders.length} طلب
              </span>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <span>{ord.itemName}</span>
                      <span className="font-mono text-[#0891b2] dark:text-cyan-300">×{ord.quantity}</span>
                      <span className="text-[10px] text-slate-400 font-mono">({ord.code})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      مقدم الطلب: {ord.requestedByName} • {new Date(ord.createdAt).toLocaleDateString("ar-SA")}
                      {ord.notes ? ` — ${ord.notes}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {ord.status === "pending" && isManager ? (
                      <>
                        <button
                          onClick={() => handleOrderDecision(ord.id, "approved")}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          اعتماد وصرف
                        </button>
                        <button
                          onClick={() => handleOrderDecision(ord.id, "rejected")}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          رفض
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                          ord.status === "approved"
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : ord.status === "rejected"
                            ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {ord.status === "approved"
                          ? "تم الاعتماد والصرف"
                          : ord.status === "rejected"
                          ? "مرفوض"
                          : "قيد المراجعة"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. BOTTOM WAVE MOTIF */}
      <div className="relative w-full h-16 overflow-hidden pointer-events-none mt-auto">
        <svg
          className="absolute bottom-0 w-full h-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill="#0891b2"
            fillOpacity="0.18"
            d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
          />
        </svg>
      </div>

      {/* DETAILS MODAL */}
      {selectedGear && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-[#cadce9] dark:border-cyan-500/25 text-right space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#163d61]">
              <div>
                <h4 className="font-black text-sm text-[#0891b2] dark:text-cyan-300">{selectedGear.name}</h4>
                <span className="text-[10px] font-mono text-slate-400">{selectedGear.code}</span>
              </div>
              <button onClick={() => setSelectedGear(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedGear.description ||
                selectedGear.notes ||
                `المعدات معتمدة ومطابقة لكود البناء السعودي ومتطلبات السلامة والصحة المهنية في ${branding.organizationName}.`}
            </p>
            <div className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl text-xs space-y-1.5 text-slate-800 dark:text-slate-200 font-medium">
              <div>الكمية المتاحة: <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">{selectedGear.quantity ?? 0}</span></div>
              <div>حالة المعدة: <span className="font-bold text-emerald-700 dark:text-emerald-300">{selectedGear.status}</span></div>
              <div>الموقع: <span>{selectedGear.location}</span></div>
              <div>آخر فحص: <span className="font-mono text-[#0891b2] dark:text-cyan-300">{selectedGear.lastInspection}</span></div>
            </div>

            {isManager && (
              <div className="space-y-2 pt-1">
                {confirmDeleteId === selectedGear.id ? (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/35 space-y-2">
                    <div className="text-[11px] font-bold text-rose-700 dark:text-rose-200 text-center">
                      هل تؤكد حذف «{selectedGear.name}» من قاعدة البيانات للجميع؟
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeleteEquipment(selectedGear.id)}
                        className="flex-1 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        تأكيد الحذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="flex-1 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEditEquipmentModal(selectedGear)}
                      className="flex-1 py-2 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedGear.id)}
                      className="flex-1 py-2 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={() => setSelectedGear(null)}
              className="w-full py-2.5 bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0b2540] dark:hover:bg-[#103256] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* ADD / EDIT EQUIPMENT MODAL (MANAGER) */}
      {isManager && isManageModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md p-5 shadow-2xl border border-[#cadce9] dark:border-cyan-500/25 text-right space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#163d61]">
              <h4 className="font-black text-sm text-[#0891b2] dark:text-cyan-300">
                {editingEquipment ? "تعديل معدة السلامة" : "إضافة معدة سلامة جديدة"}
              </h4>
              <button onClick={() => setIsManageModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEquipment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">اسم المعدة</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: خوذات السلامة الميدانية"
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الكمية المتاحة</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formQuantity}
                    onChange={(e) => setFormQuantity(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الحالة</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  >
                    <option value="صالح">صالح</option>
                    <option value="يحتاج صيانة">يحتاج صيانة</option>
                    <option value="غير متوفر">غير متوفر</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">التصنيف</label>
                  <input
                    type="text"
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">موقع التخزين</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">المواصفات والملاحظات</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <button
                type="submit"
                disabled={savingEquipment}
                className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-60 text-white rounded-xl font-black cursor-pointer"
              >
                {savingEquipment
                  ? "جاري الحفظ والمزامنة..."
                  : editingEquipment
                  ? "حفظ التعديلات ومزامنتها"
                  : "إضافة المعدة ومزامنتها"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ORDER NEW EQUIPMENT MODAL */}
      {isOrderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-[#cadce9] dark:border-cyan-500/25 text-right space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#163d61]">
              <h4 className="font-black text-sm text-[#0891b2] dark:text-cyan-300">طلب معدات سلامة جديدة</h4>
              <button onClick={() => setIsOrderModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {orderSuccess ? (
              <div className="py-6 text-center text-emerald-700 dark:text-emerald-300 space-y-1">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <div className="font-bold text-sm">تم حفظ وإرسال طلب الصرف بنجاح!</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">ظهر الطلب الآن في لوحة المدير وسيتم إشعارك عند الاعتماد.</p>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">نوع المعدة المطلوبة</label>
                  <select
                    value={orderItem}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOrderItem(val);
                      const found = equipment.find((eq) => eq.name === val);
                      setOrderEquipmentId(found?.id || "");
                    }}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    {equipment.length > 0 ? (
                      equipment.map((eq) => (
                        <option key={eq.id} value={eq.name}>
                          {eq.name} ({eq.quantity ?? 0} متاح)
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="خوذات السلامة">خوذات السلامة</option>
                        <option value="سترات السلامة">سترات السلامة</option>
                        <option value="قفازات السلامة">قفازات السلامة</option>
                        <option value="أحذية السلامة">أحذية السلامة</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">الكمية المطلوبة</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">ملاحظات (اختياري)</label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="مثال: للموقع الشمالي / استبدال تالف"
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-60 text-white rounded-xl font-black shadow-xs cursor-pointer mt-2 transition-colors"
                >
                  {orderSubmitting ? "جاري الإرسال..." : "تأكيد إرسال الطلب"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
