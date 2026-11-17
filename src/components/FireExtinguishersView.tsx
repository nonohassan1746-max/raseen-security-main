import React, { useState, useEffect, useRef } from "react";
import {
  Flame,
  Camera,
  Plus,
  Search,
  Trash2,
  Pencil,
  ChevronLeft,
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Clock,
  UserCheck,
  MapPin,
  Hash,
  Eye,
  RefreshCw,
  Check,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { FireExtinguisherRecord } from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface FireExtinguishersViewProps {
  onBack?: () => void;
}

export const FireExtinguishersView: React.FC<FireExtinguishersViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [extinguishers, setExtinguishers] = useState<FireExtinguisherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Form states for adding a new extinguisher
  const [showAddForm, setShowAddForm] = useState(false);
  const [serialNumber, setSerialNumber] = useState("");
  const [extType, setExtType] = useState("طفاية بودرة جافة (ABC)");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState<FireExtinguisherRecord["status"]>("صالح");
  const [notes, setNotes] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Manager edit/delete & details preview modals
  const [viewingItem, setViewingItem] = useState<FireExtinguisherRecord | null>(null);
  const [editingItem, setEditingItem] = useState<FireExtinguisherRecord | null>(null);
  const [deletingItem, setDeletingItem] = useState<FireExtinguisherRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchExtinguishers = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/fire-extinguishers", { cache: "no-store" });
      const data = await res.json();
      if (Array.isArray(data.extinguishers)) {
        const list: FireExtinguisherRecord[] = data.extinguishers;
        setExtinguishers(list);
        setViewingItem((prev) => (prev ? list.find((i) => i.id === prev.id) || null : null));
        setDeletingItem((prev) => (prev ? list.find((i) => i.id === prev.id) || null : null));
      }
    } catch {
      if (!silent) {
        showToast("error", "تعذر جلب سجلات معدات إطفاء الحريق.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchExtinguishers(false);
  }, []);

  useSyncRefresh(["fire_extinguishers"], () => {
    void fetchExtinguishers(true);
  });

  // Resize & compress captured photo cleanly on iPhone Safari & Android
  const compressImageToJpeg = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذر قراءة الصورة."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("صيغة الصورة غير صالحة."));
        img.onload = () => {
          const maxDim = 900;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.74));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCompressingPhoto(true);
      const compressed = await compressImageToJpeg(file);
      if (isEdit && editingItem) {
        setEditingItem({ ...editingItem, photo: compressed });
      } else {
        setPhotoDataUrl(compressed);
      }
    } catch (err: any) {
      showToast("error", err?.message || "فشل معالجة الصورة الملتقطة.");
    } finally {
      setCompressingPhoto(false);
      e.target.value = "";
    }
  };

  const resetAddForm = () => {
    setSerialNumber("");
    setExtType("طفاية بودرة جافة (ABC)");
    setLocation("");
    setStatus("صالح");
    setNotes("");
    setPhotoDataUrl("");
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialNumber.trim()) {
      showToast("error", "يرجى إدخال رقم الطفاية أو الرقم التسلسلي.");
      return;
    }
    if (!photoDataUrl) {
      showToast("error", "يرجى تصوير الطفاية بالكاميرا قبل الحفظ.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/fire-extinguishers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serialNumber: serialNumber.trim(),
          type: extType,
          location: location.trim() || "مبنى الفرع",
          photo: photoDataUrl,
          status,
          notes: notes.trim(),
          recordedByUserId: user?.id,
          recordedByName: user?.name,
          recordedByEmployeeId: user?.employeeId,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setExtinguishers((prev) => [data.extinguisher, ...prev]);
      resetAddForm();
      setShowAddForm(false);
      showToast("success", data.message);
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ طفاية الحريق.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !isManager) return;

    try {
      setSubmitting(true);
      const res = await fetch(`/api/fire-extinguishers/${editingItem.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
        body: JSON.stringify({
          serialNumber: editingItem.serialNumber,
          type: editingItem.type,
          location: editingItem.location,
          status: editingItem.status,
          notes: editingItem.notes,
          photo: editingItem.photo,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setExtinguishers((prev) =>
        prev.map((item) => (item.id === editingItem.id ? data.extinguisher : item))
      );
      setEditingItem(null);
      showToast("success", "تم تحديث بيانات طفاية الحريق بنجاح.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل تعديل بيانات الطفاية.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !isManager) return;
    try {
      const res = await fetch(`/api/fire-extinguishers/${deletingItem.id}`, {
        method: "DELETE",
        headers: {
          "x-user-role": user?.role || "",
          "x-user-id": user?.id || "",
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setExtinguishers((prev) => prev.filter((item) => item.id !== deletingItem.id));
      setDeletingItem(null);
      showToast("success", "تم حذف المعدة من السجل نهائياً.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل حذف الطفاية.");
    }
  };

  const filteredList = extinguishers.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      item.serialNumber.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      item.recordedByName.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 font-sans overflow-y-auto pb-24 transition-colors" dir="rtl">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs sm:text-sm font-bold border max-w-md w-[92%] ${
            toast.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400"
              : "bg-red-700 text-white border-red-400"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-200 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Navy Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30 border-b-2 border-cyan-400/50">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-white hover:text-cyan-300 hover:bg-white/10 transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-cyan-300" />
          <h1 className="text-sm sm:text-base font-black tracking-tight">معدات إطفاء الحريق</h1>
        </div>

        <button
          onClick={() => fetchExtinguishers(false)}
          className="p-1.5 rounded-lg text-cyan-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="تحديث السجل"
        >
          <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin text-cyan-300" : ""}`} />
        </button>
      </div>

      <div className="p-3.5 sm:p-6 max-w-6xl mx-auto space-y-4">
        {/* Intro Action Banner */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 flex items-center justify-center text-[#0891b2] dark:text-cyan-300 shrink-0">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                توثيق وفحص طفايات ومعدات إطفاء الحريق
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                تصوير مباشر من كاميرا الجوال، إدخال الرقم التسلسلي، وحفظ دائم للصورة والبيانات باسم الموظف والوقت
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              resetAddForm();
              setShowAddForm(!showAddForm);
            }}
            className="h-11 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0 transition-colors"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddForm ? "إغلاق النموذج" : "تصوير وإضافة طفاية جديدة"}</span>
          </button>
        </div>

        {/* Add New Fire Extinguisher Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="bg-white dark:bg-[#081d33] rounded-2xl border-2 border-[#0891b2]/40 dark:border-cyan-400/40 shadow-md p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-2.5">
              <h3 className="text-sm font-black text-[#0891b2] dark:text-cyan-300 flex items-center gap-2">
                <Camera className="w-4 h-4" />
                <span>تسجيل طفاية حريق جديدة بالكاميرا</span>
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                المسجّل: <strong className="text-slate-900 dark:text-white">{user?.name}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Camera Capture Area */}
              <div className="md:col-span-5 flex flex-col items-center justify-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handlePhotoCapture(e, false)}
                  className="hidden"
                />

                {photoDataUrl ? (
                  <div className="relative w-full h-56 rounded-2xl overflow-hidden border-2 border-[#0891b2] dark:border-cyan-400">
                    <img
                      src={photoDataUrl}
                      alt="معاينة طفاية الحريق"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#0a2540]/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-cyan-300" />
                        <span>إعادة التصوير</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl("")}
                        className="p-2 rounded-xl bg-red-600/90 text-white cursor-pointer"
                        title="إزالة الصورة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-52 rounded-2xl border-2 border-dashed border-[#0891b2]/45 dark:border-cyan-400/40 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50/70 dark:hover:bg-[#123960] transition-colors flex flex-col items-center justify-center gap-2.5 p-4 text-center cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#0a2540] text-cyan-300 border border-cyan-400/35 flex items-center justify-center shadow-sm">
                      <Camera className="w-7 h-7" />
                    </div>
                    <div>
                      <span className="text-sm font-black text-slate-900 dark:text-white block">
                        {compressingPhoto ? "جارٍ معالجة الصورة..." : "اضغط لفتح الكاميرا وتصوير الطفاية"}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                        التقاط مباشر من كاميرا الجوال وحفظها في السجل
                      </span>
                    </div>
                  </button>
                )}
              </div>

              {/* Fields Area */}
              <div className="md:col-span-7 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      رقم الطفاية / الرقم التسلسلي <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      placeholder="مثال: EXT-001 أو 10452"
                      className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-mono font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">نوع معدة الإطفاء</label>
                    <select
                      value={extType}
                      onChange={(e) => setExtType(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    >
                      <option value="طفاية بودرة جافة (ABC)">طفاية بودرة جافة (ABC)</option>
                      <option value="طفاية ثاني أكسيد الكربون (CO2)">طفاية ثاني أكسيد الكربون (CO2)</option>
                      <option value="طفاية رغوة (Foam)">طفاية رغوة (Foam)</option>
                      <option value="طفاية ماء مضغوط">طفاية ماء مضغوط</option>
                      <option value="بطانية حريق / صندوق خرطوم">بطانية حريق / صندوق خرطوم</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">موقع الطفاية بالمبنى</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="مثال: الممر الشرقي - الدور الأرضي"
                      className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">حالة الطفاية</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as FireExtinguisherRecord["status"])}
                      className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    >
                      <option value="صالح">صالح (المؤشر أخضر)</option>
                      <option value="يحتاج فحص">يحتاج فحص</option>
                      <option value="يحتاج تعبئة">يحتاج تعبئة</option>
                      <option value="تالف">تالف / استبدال</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">ملاحظات إضافية (اختياري)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="أي ملاحظات على الضغط، الخرطوم، أو التثبيت الجداري..."
                    className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || compressingPhoto}
                    className="h-11 px-6 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>{submitting ? "جارٍ الحفظ..." : "حفظ الطفاية والصورة"}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Search & Count Bar */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
            <Flame className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
            <span>سجل الطفايات المحفوظة ({extinguishers.length})</span>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث برقم الطفاية، الموقع، أو اسم الموظف..."
              className="w-full h-11 pr-9 pl-8 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Grid of Fire Extinguisher Cards */}
        {loading ? (
          <div className="bg-white dark:bg-[#081d33] rounded-2xl p-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-[#cadce9] dark:border-cyan-500/25">
            جارٍ تحميل سجل معدات إطفاء الحريق...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="bg-white dark:bg-[#081d33] rounded-2xl p-10 text-center border border-dashed border-[#cadce9] dark:border-cyan-500/30 space-y-3">
            <Flame className="w-11 h-11 text-[#0891b2] dark:text-cyan-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {searchTerm
                ? "لا توجد طفاية تطابق رقم أو كلمة البحث"
                : "لا توجد طفايات حريق مسجلة بعد"}
            </p>
            <button
              onClick={() => {
                resetAddForm();
                setShowAddForm(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>تصوير وإضافة أول طفاية</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredList.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs overflow-hidden flex flex-col justify-between hover:border-[#0891b2]/60 transition-all"
              >
                <div>
                  {/* Photo Thumbnail */}
                  <div
                    onClick={() => setViewingItem(item)}
                    className="relative h-48 bg-slate-100 dark:bg-[#06182c] cursor-pointer group overflow-hidden"
                  >
                    <img
                      src={item.photo}
                      alt={`طفاية ${item.serialNumber}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#0a2540]/95 border border-cyan-400/40 text-white text-xs font-mono font-bold flex items-center gap-1 shadow-sm">
                      <Hash className="w-3.5 h-3.5 text-cyan-300" />
                      <span>{item.serialNumber}</span>
                    </div>
                    <span
                      className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[10px] font-bold shadow-sm ${
                        item.status === "صالح"
                          ? "bg-emerald-600 text-white"
                          : item.status === "تالف"
                          ? "bg-red-600 text-white"
                          : "bg-amber-500 text-slate-950"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  {/* Card Metadata */}
                  <div className="p-3.5 space-y-2 text-xs">
                    <div className="font-black text-slate-900 dark:text-white text-sm">{item.type}</div>

                    <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                        <span className="truncate">{item.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
                        <span>
                          المسجّل: <strong className="text-slate-900 dark:text-white">{item.recordedByName}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{item.date}</span>
                        </span>
                        <span className="flex items-center gap-1 font-mono" dir="ltr">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{item.time}</span>
                        </span>
                      </div>
                    </div>

                    {item.notes && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#0b2540] p-2 rounded-lg border border-[#cadce9] dark:border-[#163d61] line-clamp-2">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-3.5 py-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] border-t border-slate-100 dark:border-[#163d61] flex items-center justify-between gap-2">
                  <button
                    onClick={() => setViewingItem(item)}
                    className="flex-1 h-9 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] text-[#0891b2] dark:text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>عرض الصورة والبيانات</span>
                  </button>

                  {isManager && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setEditingItem({ ...item })}
                        className="h-9 w-9 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] hover:border-amber-500 text-amber-700 dark:text-amber-300 flex items-center justify-center cursor-pointer"
                        title="تعديل"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeletingItem(item)}
                        className="h-9 w-9 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] hover:border-red-500 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: View Photo & Full Details */}
      {viewingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-slate-800 dark:text-slate-100">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-black flex items-center gap-2">
                <Hash className="w-4 h-4 text-cyan-300" />
                <span>طفاية رقم: {viewingItem.serialNumber}</span>
              </h3>
              <button
                onClick={() => setViewingItem(null)}
                className="p-1 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
              <img
                src={viewingItem.photo}
                alt={`طفاية ${viewingItem.serialNumber}`}
                className="w-full max-h-80 object-contain rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61]"
              />

              <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الرقم التسلسلي</span>
                  <strong className="font-mono text-[#0891b2] dark:text-cyan-300">{viewingItem.serialNumber}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الحالة</span>
                  <strong className="text-slate-900 dark:text-white">{viewingItem.status}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">النوع</span>
                  <strong className="text-slate-900 dark:text-white">{viewingItem.type}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الموقع</span>
                  <strong className="text-slate-900 dark:text-white">{viewingItem.location}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">تم التسجيل بواسطة</span>
                  <strong className="text-slate-900 dark:text-white">{viewingItem.recordedByName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">التاريخ والوقت</span>
                  <strong className="font-mono text-slate-900 dark:text-white" dir="ltr">
                    {viewingItem.date} {viewingItem.time}
                  </strong>
                </div>
              </div>

              {viewingItem.notes && (
                <div className="text-xs bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200">
                  <strong className="block text-slate-900 dark:text-white mb-0.5">الملاحظات:</strong>
                  {viewingItem.notes}
                </div>
              )}

              <button
                onClick={() => setViewingItem(null)}
                className="w-full h-11 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manager Edit Extinguisher */}
      {editingItem && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-slate-800 dark:text-slate-100">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-black">تعديل بيانات الطفاية ({editingItem.serialNumber})</h3>
              <button onClick={() => setEditingItem(null)} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSave} className="p-4 space-y-3 text-xs max-h-[82vh] overflow-y-auto">
              <input
                ref={editFileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handlePhotoCapture(e, true)}
                className="hidden"
              />
              <div className="flex items-center gap-3">
                <img
                  src={editingItem.photo}
                  alt="صورة الطفاية"
                  className="w-20 h-20 rounded-xl object-cover border border-[#cadce9] dark:border-[#184468] shrink-0"
                />
                <button
                  type="button"
                  onClick={() => editFileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 hover:border-[#0891b2] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>تحديث الصورة</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">رقم الطفاية / التسلسلي</label>
                  <input
                    type="text"
                    required
                    value={editingItem.serialNumber}
                    onChange={(e) => setEditingItem({ ...editingItem, serialNumber: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-mono font-bold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">الحالة</label>
                  <select
                    value={editingItem.status}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        status: e.target.value as FireExtinguisherRecord["status"],
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="صالح">صالح</option>
                    <option value="يحتاج فحص">يحتاج فحص</option>
                    <option value="يحتاج تعبئة">يحتاج تعبئة</option>
                    <option value="تالف">تالف</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">النوع</label>
                  <input
                    type="text"
                    value={editingItem.type}
                    onChange={(e) => setEditingItem({ ...editingItem, type: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">الموقع</label>
                  <input
                    type="text"
                    value={editingItem.location}
                    onChange={(e) => setEditingItem({ ...editingItem, location: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={editingItem.notes || ""}
                  onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#163d61]">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "جارٍ الحفظ..." : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manager Delete Confirmation */}
      {deletingItem && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-red-200 dark:border-red-500/35 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              حذف طفاية الحريق ({deletingItem.serialNumber})؟
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              سيتم حذف الصورة وجميع بيانات هذه المعدة نهائياً من قاعدة البيانات.
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
