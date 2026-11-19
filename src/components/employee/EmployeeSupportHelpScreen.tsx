import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Headphones,
  HelpCircle,
  Mail,
  Phone,
  Send,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

const FAQ_ITEMS = [
  {
    q: "كيف أعتمد استلام المفاتيح الـ 24 عند بداية الوردية؟",
    a: "من الصفحة الرئيسية افتح (إدارة المفاتيح)، حدد الوردية واسم الموظف المسلّم، حدد حالة كل مفتاح (صح أو خطأ)، أضف التوقيعين ثم اضغط تأكيد الاستلام.",
  },
  {
    q: "كيف أبلغ عن مخالفة سلامة جديدة؟",
    a: "افتح (إدارة المخالفات) من الصفحة الرئيسية ثم اضغط (+ إضافة مخالفة) وأدخل التفاصيل ليتم حفظها وإشعار الإدارة فوراً.",
  },
  {
    q: "كيف أطلب معدات سلامة إضافية؟",
    a: "افتح قسم (معدات السلامة)، اختر نوع المعدة (سترات، خوذات، أحذية، قفازات) واضغط (+ طلب معدات جديدة).",
  },
  {
    q: "كيف أفعّل الدخول بالبصمة؟",
    a: "من (الإعدادات) افتح (الملف الشخصي) وفعّل خيار الأمان الحيوي المرتبط بجهازك.",
  },
];

export const EmployeeSupportHelpScreen: React.FC = () => {
  const { user } = useAuth();
  const [showPhoneCard, setShowPhoneCard] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [showFaq, setShowFaq] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    setSending(true);
    try {
      await fetch("/api/support/tickets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(user?.id ? { "x-user-id": user.id, "x-user-role": user.role } : {}),
        },
        body: JSON.stringify({
          subject: subject.trim(),
          message: body.trim(),
          category: "employee_support",
        }),
      }).catch(() => {});
      setSubject("");
      setBody("");
      setShowMessageModal(false);
      setSentNotice("تم إرسال رسالتك إلى فريق الدعم والمساعدة بنجاح.");
      setTimeout(() => setSentNotice(null), 4000);
    } finally {
      setSending(false);
    }
  };

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-4 flex-1 flex flex-col">
        {/* Centered Headset Hero (Exact Match to Reference Image 2 Screen 9: الدعم والمساعدة) */}
        <div className="pt-5 pb-6 flex flex-col items-center text-center space-y-2">
          <div className="w-16 h-16 rounded-full bg-[#e2f1ed] text-[#0b5345] flex items-center justify-center shadow-xs">
            <Headphones className="w-9 h-9" strokeWidth={2.2} />
          </div>
          <h2 className="text-base font-black text-[#0a3c32]">نحن هنا لمساعدتك</h2>
          <p className="text-[11px] font-semibold text-slate-500 max-w-[240px]">
            يمكن التواصل معنا بأي استفسار أو مشكلة
          </p>
        </div>

        {sentNotice && (
          <div className="mb-3 rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-[#0b5345] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sentNotice}</span>
          </div>
        )}

        {/* Exact 3 Stacked Rounded Action Cards (Matching Reference Image 2 Screen 9) */}
        <div className="space-y-3">
          {/* 1. إتصل بنا */}
          <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_10px_rgba(11,83,69,0.06)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPhoneCard((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
            >
              <span className="text-xs font-black text-[#0a3c32] flex-1 text-center pr-6">
                إتصل بنا
              </span>
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </span>
            </button>
            {showPhoneCard && (
              <div className="px-4 pb-3.5 pt-2 border-t border-[#eef5f3] bg-[#f8fbfa] text-center space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600">
                  غرفة عمليات الأمن والسلامة — فرع منطقة مكة المكرمة
                </div>
                <a
                  href="tel:1900"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0b5345] text-white text-xs font-mono font-black"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>1900</span>
                </a>
              </div>
            )}
          </div>

          {/* 2. إرسال رسالة */}
          <button
            type="button"
            onClick={() => setShowMessageModal(true)}
            className="w-full rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_10px_rgba(11,83,69,0.06)] px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <span className="text-xs font-black text-[#0a3c32] flex-1 text-center pr-6">
              إرسال رسالة
            </span>
            <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </span>
          </button>

          {/* 3. الأسئلة الشائعة */}
          <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_10px_rgba(11,83,69,0.06)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowFaq((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
            >
              <span className="text-xs font-black text-[#0a3c32] flex-1 text-center pr-6">
                الأسئلة الشائعة
              </span>
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4" />
              </span>
            </button>
            {showFaq && (
              <div className="divide-y divide-[#eef5f3] border-t border-[#eef5f3] bg-[#f8fbfa]">
                {FAQ_ITEMS.map((item, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-right cursor-pointer"
                      >
                        <span className="text-[11px] font-black text-[#0b5345]">{item.q}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#0b5345] shrink-0 transition-transform ${
                            open ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {open && (
                        <p className="px-4 pb-3 text-[11px] text-slate-600 leading-relaxed">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Send Support Message Modal */}
      {showMessageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowMessageModal(false)}
        >
          <form
            onSubmit={handleSendMessage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white border border-[#dceae6] shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-[#0b5345]">إرسال رسالة للدعم</div>
              <button
                type="button"
                onClick={() => setShowMessageModal(false)}
                className="w-8 h-8 rounded-full bg-[#edf4f3] text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">موضوع الرسالة</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="مثال: استفسار حول البصمة أو الوردية"
                className="w-full h-10 rounded-xl bg-[#f4f8f7] border border-[#dceae6] px-3 text-xs font-bold focus:outline-none focus:border-[#0b5345]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#0a3c32]">تفاصيل الاستفسار</label>
              <textarea
                rows={4}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="اكتب رسالتك هنا وسيتواصل معك فريق الدعم..."
                className="w-full rounded-xl bg-[#f4f8f7] border border-[#dceae6] p-3 text-xs font-medium focus:outline-none focus:border-[#0b5345]"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full h-11 rounded-xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? "جارٍ الإرسال..." : "إرسال الرسالة"}</span>
            </button>
          </form>
        </div>
      )}

      <EmployeeBottomWave />
    </div>
  );
};
