import React, { useState } from "react";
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
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";

interface EquipmentViewProps {
  onBack?: () => void;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const [selectedGear, setSelectedGear] = useState<string | null>(null);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderItem, setOrderItem] = useState("خوذات السلامة");
  const [quantity, setQuantity] = useState("1");
  const [orderSuccess, setOrderSuccess] = useState(false);

  const gearItems = [
    {
      id: "helmets",
      title: "خوذات السلامة",
      icon: HardHat,
      count: 24,
      status: "متوفر ومطابق",
      desc: "خوذات حماية للرأس مطابقة للمواصفات السعودية SASO",
    },
    {
      id: "vests",
      title: "سترات السلامة",
      icon: Shield,
      count: 36,
      status: "متوفر ومطابق",
      desc: "سترات فسفورية عالية الوضوح مع عواكس ليلية معتمدة",
    },
    {
      id: "gloves",
      title: "قفازات السلامة",
      icon: Hand,
      count: 50,
      status: "متوفر ومطابق",
      desc: "قفازات واقية عازلة للحرارة والمواد الكيميائية",
    },
    {
      id: "boots",
      title: "أحذية السلامة",
      icon: Footprints,
      count: 18,
      status: "متوفر ومطابق",
      desc: "أحذية أمان صناعية ضد الانزلاق والصدمات",
    },
  ];

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOrderSuccess(true);
    setTimeout(() => {
      setOrderSuccess(false);
      setIsOrderModalOpen(false);
    }, 1800);
  };

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors">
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
        <div className="w-6" />
      </div>

      {/* 2. CENTER 2x2 GRID */}
      <div className="p-4 sm:p-6 max-w-md mx-auto w-full my-auto space-y-4">
        <div className="grid grid-cols-2 gap-3.5">
          {gearItems.map((gear) => {
            const Icon = gear.icon;
            return (
              <div
                key={gear.id}
                onClick={() => setSelectedGear(gear.title)}
                className="cursor-pointer bg-white dark:bg-[#081d33] hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs transition-all hover:scale-[1.02] aspect-square"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-400/35 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mb-2.5">
                  <Icon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  {gear.title}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-cyan-200/80 font-mono mt-0.5">
                  {gear.count} قطعة متاحة
                </span>
              </div>
            );
          })}
        </div>

        {/* 3. BOTTOM BUTTON: + طلب معدات جديدة */}
        <button
          onClick={() => {
            setOrderItem("خوذات السلامة");
            setIsOrderModalOpen(true);
          }}
          className="w-full h-12 brand-primary-btn active:scale-[0.99] rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer mt-4"
        >
          <Plus className="w-4 h-4" />
          <span>طلب معدات جديدة</span>
        </button>
      </div>

      {/* 4. BOTTOM WAVE MOTIF */}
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
              <h4 className="font-black text-sm text-[#0891b2] dark:text-cyan-300">{selectedGear}</h4>
              <button onClick={() => setSelectedGear(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              المعدات معتمدة ومطابقة لكود البناء السعودي ومتطلبات السلامة والصحة المهنية في {branding.organizationName}.
            </p>
            <div className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl text-xs space-y-1 text-slate-800 dark:text-slate-200 font-medium">
              <div>حالة الفحص الدوري: <span className="font-bold text-emerald-700 dark:text-emerald-300">ساري ومطابق</span></div>
              <div>تاريخ آخر تفقد: <span className="font-mono text-[#0891b2] dark:text-cyan-300">2026/05/10</span></div>
            </div>
            <button
              onClick={() => setSelectedGear(null)}
              className="w-full py-2.5 bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* ORDER NEW EQUIPMENT MODAL */}
      {isOrderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-[#cadce9] dark:border-cyan-500/25 text-right space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#163d61]">
              <h4 className="font-black text-sm text-[#0891b2] dark:text-cyan-300">طلب معدات سلامة جديدة</h4>
              <button onClick={() => setIsOrderModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {orderSuccess ? (
              <div className="py-6 text-center text-emerald-700 dark:text-emerald-300 space-y-1">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <div className="font-bold text-sm">تم إرسال طلب الصرف بنجاح!</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">سيتم تجهيز المعدات في مستودع السلامة بالفرع.</p>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-700 dark:text-slate-200 font-bold mb-1">نوع المعدة المطلوبة</label>
                  <select
                    value={orderItem}
                    onChange={(e) => setOrderItem(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  >
                    <option value="خوذات السلامة">خوذات السلامة</option>
                    <option value="سترات السلامة">سترات السلامة</option>
                    <option value="قفازات السلامة">قفازات السلامة</option>
                    <option value="أحذية السلامة">أحذية السلامة</option>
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
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl font-black shadow-xs cursor-pointer mt-2 transition-colors"
                >
                  تأكيد إرسال الطلب
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
