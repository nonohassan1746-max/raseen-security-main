import React, { useState } from "react";
import { Headphones, Phone, Mail, HelpCircle, ChevronLeft, PhoneCall, ShieldCheck, X } from "lucide-react";
import { useSettings } from "../context/SettingsContext";

interface SupportViewProps {
  onBack?: () => void;
}

export const SupportView: React.FC<SupportViewProps> = ({ onBack }) => {
  const { branding, sharedSettings } = useSettings();
  const orgName = sharedSettings?.organizationName || branding.organizationName || "منظومة رَصِين";
  const supportTitle = sharedSettings?.supportTitle || "مركز الدعم والتشغيل الموحد";
  const supportPhone = sharedSettings?.supportPhone || "";
  const supportEmail = sharedSettings?.supportEmail || "";
  const [activeModal, setActiveModal] = useState<"call" | "message" | "faq" | null>(null);
  const [msgSent, setMsgSent] = useState(false);
  const [msgText, setMsgText] = useState("");

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors">
      {/* 1. TOP APP BAR */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <button
          onClick={onBack}
          className="p-1 text-white hover:text-cyan-300 transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
          الدعم والمساعدة
        </h2>
        <div className="w-6" />
      </div>

      {/* 2. CENTER CONTENT */}
      <div className="p-4 sm:p-6 max-w-md mx-auto w-full flex flex-col items-center text-center space-y-4 my-auto">
        {/* Big Headphones Icon in dark circle */}
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#0a2540] to-[#083358] text-white flex items-center justify-center shadow-lg border-2 border-cyan-400/40 mb-1">
          <Headphones className="w-10 h-10 text-cyan-300" />
        </div>

        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
            {supportTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            يمكنك التواصل مع فريق {orgName} لأي استفسار أو مشكلة
          </p>
          {(supportPhone || supportEmail) && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums" dir="ltr">
              {supportPhone && <span>{supportPhone}</span>}
              {supportPhone && supportEmail && <span aria-hidden="true">·</span>}
              {supportEmail && <span>{supportEmail}</span>}
            </div>
          )}
        </div>

        {/* Action Buttons List */}
        <div className="w-full space-y-2.5 pt-2">
          {/* Button 1: إتصل بنا */}
          <button
            onClick={() => setActiveModal("call")}
            className="w-full h-12 bg-white dark:bg-[#081d33] hover:bg-cyan-50/50 dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl px-4 flex items-center justify-between text-slate-800 dark:text-slate-100 font-bold text-xs shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Phone className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
            <span className="flex-1 text-center font-bold">إتصل بنا</span>
            <div className="w-4" />
          </button>

          {/* Button 2: إرسال رسالة */}
          <button
            onClick={() => setActiveModal("message")}
            className="w-full h-12 bg-white dark:bg-[#081d33] hover:bg-cyan-50/50 dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl px-4 flex items-center justify-between text-slate-800 dark:text-slate-100 font-bold text-xs shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Mail className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
            <span className="flex-1 text-center font-bold">إرسال رسالة</span>
            <div className="w-4" />
          </button>

          {/* Button 3: الأسئلة الشائعة */}
          <button
            onClick={() => setActiveModal("faq")}
            className="w-full h-12 bg-white dark:bg-[#081d33] hover:bg-cyan-50/50 dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl px-4 flex items-center justify-between text-slate-800 dark:text-slate-100 font-bold text-xs shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
            <span className="flex-1 text-center font-bold">الأسئلة الشائعة</span>
            <div className="w-4" />
          </button>
        </div>
      </div>

      {/* 3. BOTTOM BUILDING GRAPHIC */}
      <div className="relative w-full h-24 sm:h-28 overflow-hidden pointer-events-none mt-auto">
        <img
          src="/assets/building_banner_pure.png"
          alt=""
          className="w-full h-full object-cover object-top opacity-25 dark:opacity-15 filter blur-[0.5px]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#eef5fa] via-[#eef5fa]/60 dark:from-[#051424] dark:via-[#051424]/70 to-transparent" />
      </div>

      {/* MODAL 1: CALL HOTLINES */}
      {activeModal === "call" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">أرقام التواصل المعتمدة</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="space-y-2 text-xs">
                <div className="p-3 bg-cyan-50 dark:bg-cyan-500/15 rounded-xl border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#0a2540] dark:text-white">
                      {supportTitle} — {orgName}
                    </div>
                    <div className="text-[11px] brand-accent-text">
                      {supportEmail || sharedSettings?.departmentName || branding.departmentName || "إدارة الأمن والسلامة"}
                    </div>
                  </div>
                  <span className="px-3 py-1 brand-primary-btn rounded-lg text-xs font-bold font-mono tabular-nums" dir="ltr">
                    {supportPhone || "بلاغ داخلي فوري"}
                  </span>
                </div>
                <div className="p-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61] flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800 dark:text-white">الدفاع المدني</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">حالات الطوارئ والسلامة</div>
                  </div>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-sm">998</span>
                </div>
                <div className="p-2.5 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61] flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800 dark:text-white">المركز الوطني للعمليات الأمنية</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">الطوارئ الموحدة</div>
                  </div>
                  <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300 text-sm">911</span>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="w-full py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND MESSAGE */}
      {activeModal === "message" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">إرسال رسالة إلى إدارة المنظومة</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              {msgSent ? (
                <div className="py-6 text-center text-emerald-700 dark:text-emerald-300 space-y-1">
                  <ShieldCheck className="w-10 h-10 text-emerald-600 dark:text-emerald-300 mx-auto" />
                  <div className="font-bold text-sm">تم إرسال رسالتك بنجاح!</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">سيقوم فريق المتابعة والدعم بالرد عليك في أسرع وقت.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <textarea
                    rows={4}
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="اكتب استفسارك أو البلاغ أو الملاحظة هنا..."
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                  <button
                    onClick={() => {
                      if (msgText.trim()) {
                        setMsgSent(true);
                        setTimeout(() => {
                          setActiveModal(null);
                          setMsgSent(false);
                          setMsgText("");
                        }, 2000);
                      }
                    }}
                    className="w-full py-2.5 brand-primary-btn rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    إرسال الرسالة الآن
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: FAQ */}
      {activeModal === "faq" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right max-h-[80vh] overflow-hidden flex flex-col">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <h4 className="font-bold text-sm text-white">الأسئلة الشائعة</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <div className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  <div className="font-bold text-slate-900 dark:text-white mb-1">كيف يعمل نظام استلام وتسليم المواقع بالتصوير المباشر؟</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                    عند استلام أو تسليم الموقع في {branding.organizationName}، تُفتح كاميرا الجوال مباشرة لالتقاط صورة فورية موثّقة تلقائياً باسم الموظف والتاريخ والوقت، وتُرسل للمدير فوراً دون الحاجة لتحديد الموقع الجغرافي.
                  </p>
                </div>
                <div className="p-3 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                  <div className="font-bold text-slate-900 dark:text-white mb-1">كيف يُحسب التقييم الشهري (من 100%)؟</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                    يبدأ التقييم من 100 درجة: 30 للحضور، 30 للانضباط الميداني والسلامة، 30 لتنفيذ الجولات والورديات، و10 درجات إضافية للأعمال المتميزة والمكافآت، مع خصم النقاط آلياً عند تسجيل المخالفات.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="w-full py-2 bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
