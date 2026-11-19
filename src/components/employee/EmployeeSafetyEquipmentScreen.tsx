import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Flame, HardHat, Plus, Shield, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../../utils/syncBus";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface SafetyItem {
  id: string;
  name?: string;
  category?: string;
  status?: string;
  location?: string;
  quantity?: number;
}

interface EmployeeSafetyEquipmentScreenProps {
  onNavigate: (tab: ExecutiveTab) => void;
}

// Custom crisp vector silhouettes matching Reference Image 2 Screen 7 (Safety Vest, Hard Hat, Safety Boot, Safety Gloves)
const SafetyVestIcon: React.FC<{ className?: string }> = ({ className = "w-11 h-11" }) => (
  <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden="true">
    <path d="M15 7L9 13v27a2 2 0 002 2h11V20l-7-13zm18 0l-7 13v22h11a2 2 0 002-2V13l-6-6zm-9 8l4-8h-8l4 8z" />
    <rect x="11" y="26" width="10" height="3" fill="#ffffff" fillOpacity="0.85" rx="1" />
    <rect x="27" y="26" width="10" height="3" fill="#ffffff" fillOpacity="0.85" rx="1" />
    <rect x="11" y="33" width="10" height="3" fill="#ffffff" fillOpacity="0.85" rx="1" />
    <rect x="27" y="33" width="10" height="3" fill="#ffffff" fillOpacity="0.85" rx="1" />
  </svg>
);

const SafetyBootIcon: React.FC<{ className?: string }> = ({ className = "w-11 h-11" }) => (
  <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13 8h13v18c0 1.5 1 2.6 2.5 3l8.5 2.2c2.4.6 4 2.8 4 5.3V39H11V10a2 2 0 012-2zm-2 33h30v3H11v-3z" />
  </svg>
);

const SafetyGlovesIcon: React.FC<{ className?: string }> = ({ className = "w-11 h-11" }) => (
  <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13 18a2 2 0 014 0v9h1V12a2 2 0 014 0v14h1V10a2 2 0 014 0v16h1V14a2 2 0 014 0v15l3.5-4.2a2.2 2.2 0 013.4 2.8L33 37.5A6 6 0 0128.2 40H18a6 6 0 01-6-6V20a2 2 0 011-2z" />
  </svg>
);

const CATEGORIES = [
  { id: "vests", label: "سترات السلامة", renderIcon: () => <SafetyVestIcon className="w-12 h-12 text-[#0b5345]" /> },
  { id: "helmets", label: "خوذات السلامة", renderIcon: () => <HardHat className="w-12 h-12 text-[#0b5345]" /> },
  { id: "boots", label: "أحذية السلامة", renderIcon: () => <SafetyBootIcon className="w-12 h-12 text-[#0b5345]" /> },
  { id: "gloves", label: "قفازات السلامة", renderIcon: () => <SafetyGlovesIcon className="w-12 h-12 text-[#0b5345]" /> },
] as const;

export const EmployeeSafetyEquipmentScreen: React.FC<EmployeeSafetyEquipmentScreenProps> = ({
  onNavigate,
}) => {
  const { user } = useAuth();
  const [items, setItems] = useState<SafetyItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [reqCategory, setReqCategory] = useState("سترات السلامة");
  const [reqQuantity, setReqQuantity] = useState("2");
  const [reqNotes, setReqNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadEquipment = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch("/api/safety-equipment", {
        headers: { "x-user-id": user.id, "x-user-role": user.role },
        cache: "no-store",
      });
      if (res.ok) {
        const d = await safeReadJson<any>(res, []);
        setItems(Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : []);
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void loadEquipment();
  }, [loadEquipment]);

  useSyncRefresh(["equipment"], () => {
    void loadEquipment();
  });

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/safety-equipment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          name: `طلب ${reqCategory} (عدد ${reqQuantity})`,
          category: reqCategory,
          quantity: Number(reqQuantity) || 1,
          status: "requested",
          location: user.name || "فرع وزارة التجارة",
          notes: reqNotes.trim(),
        }),
      });
      if (res.ok) {
        setRequestOpen(false);
        setReqNotes("");
        setSuccessMsg(`تم إرسال طلب (${reqCategory}) بنجاح وإشعار الإدارة.`);
        syncBus.emitLocalAll(["equipment"]);
        await loadEquipment();
      }
    } catch {
      // ignore
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategoryObj = CATEGORIES.find((c) => c.id === activeCategory);

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-4 space-y-4 flex-1">
        {successMsg && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-[#0b5345] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button type="button" onClick={() => setSuccessMsg(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Exact 2x2 Large White Square Category Cards (Matching Reference Image 2 Screen 7) */}
        <div className="grid grid-cols-2 gap-3.5 pt-2">
          {CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(isSelected ? null : cat.id)}
                className={`aspect-square rounded-[24px] bg-white border shadow-[0_4px_14px_rgba(11,83,69,0.08)] p-4 flex flex-col items-center justify-center gap-3 text-center transition-all active:scale-95 cursor-pointer ${
                  isSelected
                    ? "border-[#0b5345] ring-2 ring-[#0b5345]/20"
                    : "border-[#dceae6] hover:border-[#0b5345]/45"
                }`}
              >
                {cat.renderIcon()}
                <span className="text-xs font-black text-[#0a3c32]">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Category Details Preview when tapped */}
        {selectedCategoryObj && (
          <div className="rounded-2xl bg-white border border-[#dceae6] p-3.5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#0b5345]">{selectedCategoryObj.label}</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0b5345] text-[10px] font-black">
                متوفرة وجاهزة
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              تُفحص {selectedCategoryObj.label} دورياً قبل كل وردية ميدانية لضمان السلامة المهنية الكاملة.
            </p>
            <button
              type="button"
              onClick={() => {
                setReqCategory(selectedCategoryObj.label);
                setRequestOpen(true);
              }}
              className="text-[11px] font-black text-[#127962] hover:underline cursor-pointer"
            >
              طلب صرف {selectedCategoryObj.label} إضافية ←
            </button>
          </div>
        )}

        {/* Prominent Teal CTA Button: "+ طلب معدات جديدة" */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setRequestOpen(true)}
            className="w-full h-12 rounded-2xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>طلب معدات جديدة</span>
          </button>
        </div>

        {/* Direct Access to Fire Extinguishers & Safety Inventory */}
        <button
          type="button"
          onClick={() => onNavigate("fire_extinguishers")}
          className="w-full rounded-2xl bg-white border border-[#dceae6] px-4 py-3 flex items-center justify-between hover:border-[#0b5345]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </span>
            <div className="text-right">
              <div className="text-xs font-black text-[#0a3c32]">معدات وطفايات إطفاء الحريق</div>
              <div className="text-[10px] text-slate-500">فحص ومتابعة الطفايات المعتمدة بالمبنى</div>
            </div>
          </div>
          <Shield className="w-4 h-4 text-[#0b5345]" />
        </button>

        {items.length > 0 && (
          <div className="rounded-2xl bg-white border border-[#dceae6] p-3 space-y-1.5">
            <div className="text-[11px] font-black text-[#0b5345]">آخر الطلبات والسجلات ({items.length})</div>
            {items.slice(0, 3).map((it) => (
              <div key={it.id} className="flex items-center justify-between text-[11px] py-1 border-t border-[#eef5f3] first:border-0">
                <span className="font-bold text-slate-800 truncate">{it.name || it.category}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#e6f3ef] text-[#0b5345] font-black text-[10px]">
                  {it.status === "requested" ? "تم الطلب" : "جاهز"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Request New Equipment Modal */}
      {requestOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setRequestOpen(false)}
        >
          <form
            onSubmit={handleRequestSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white border border-[#dceae6] shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-[#0b5345]">طلب معدات سلامة جديدة</div>
              <button
                type="button"
                onClick={() => setRequestOpen(false)}
                className="w-8 h-8 rounded-full bg-[#edf4f3] text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">نوع المعدة</label>
              <select
                value={reqCategory}
                onChange={(e) => setReqCategory(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#f4f8f7] border border-[#dceae6] px-3 text-xs font-bold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">الكمية المطلوبة</label>
              <input
                type="number"
                min={1}
                max={100}
                value={reqQuantity}
                onChange={(e) => setReqQuantity(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#f4f8f7] border border-[#dceae6] px-3 text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">ملاحظات (المقاس / الموقع)</label>
              <textarea
                rows={2}
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder="مثال: مقاس L — بوابة الأمن الشمالية"
                className="w-full rounded-xl bg-[#f4f8f7] border border-[#dceae6] p-3 text-xs font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black cursor-pointer"
            >
              {submitting ? "جارٍ إرسال الطلب..." : "إرسال الطلب الآن"}
            </button>
          </form>
        </div>
      )}

      <EmployeeBottomWave />
    </div>
  );
};
