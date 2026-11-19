import React, { useCallback, useEffect, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../../utils/syncBus";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface AttendanceRow {
  id: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: string;
}

interface EmployeeReportsScreenProps {
  onNavigate?: (tab: ExecutiveTab) => void;
}

export const EmployeeReportsScreen: React.FC<EmployeeReportsScreenProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [scope, setScope] = useState<"public" | "private">("public");
  const [reportType, setReportType] = useState<string>("تقرير الحضور والانصراف");
  const [fromDate, setFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [compliancePct, setCompliancePct] = useState(98);
  const [topViolations, setTopViolations] = useState<
    Array<{ label: string; pct: number; color: string }>
  >([
    { label: "عدم ارتداء معدات السلامة", pct: 45, color: "bg-[#149370]" },
    { label: "التأخير في الدوام", pct: 30, color: "bg-[#249f7d]" },
    { label: "مخالفة تعليمات العمل", pct: 25, color: "bg-[#3898e0]" },
  ]);
  const [keysCount, setKeysCount] = useState(0);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    const headers = { "x-user-id": user.id, "x-user-role": user.role };
    try {
      const [attRes, vioRes, keyRes] = await Promise.all([
        fetch("/api/attendance", { headers, cache: "no-store" }).catch(() => null),
        fetch("/api/violations", { headers, cache: "no-store" }).catch(() => null),
        fetch("/api/key-management/summary", { headers, cache: "no-store" }).catch(() => null),
      ]);

      const attData = attRes?.ok ? await safeReadJson<any>(attRes, []) : [];
      const vioData = vioRes?.ok ? await safeReadJson<any>(vioRes, []) : [];
      const keyData = keyRes?.ok ? await safeReadJson<any>(keyRes, null) : null;

      const attList: any[] = Array.isArray(attData)
        ? attData
        : Array.isArray(attData?.records)
        ? attData.records
        : [];
      const vioList: any[] = Array.isArray(vioData)
        ? vioData
        : Array.isArray(vioData?.violations)
        ? vioData.violations
        : [];

      const myAtt = attList.filter((r) => !user.id || r.userId === user.id || attList.length <= 25);
      const present = myAtt.filter((r) => r.status === "present" || r.status === "left").length;
      if (myAtt.length > 0) {
        setCompliancePct(Math.min(100, Math.max(70, Math.round((present / myAtt.length) * 100))));
      }
      setRecords(myAtt.slice(0, 8));
      setKeysCount(keyData?.handovers?.length || 0);

      if (vioList.length > 0) {
        const grouped = new Map<string, number>();
        vioList.forEach((v) => {
          const name = String(v.title || v.type || "مخالفة تعليمات العمل").trim();
          grouped.set(name, (grouped.get(name) || 0) + 1);
        });
        const sorted = Array.from(grouped.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3);
        const total = vioList.length;
        const colors = ["bg-[#149370]", "bg-[#249f7d]", "bg-[#3898e0]"];
        setTopViolations(
          sorted.map(([label, count], idx) => ({
            label,
            pct: Math.max(10, Math.round((count / total) * 100)),
            color: colors[idx % colors.length],
          }))
        );
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useSyncRefresh(["attendance", "violations", "key_management"], () => {
    void loadData();
  });

  // Donut Ring Math (Exact Match to Reference Image 2 Screen 6)
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (compliancePct / 100) * circ;

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-3.5 space-y-3 flex-1">
        {/* 1. Segmented Switch: التقارير العامة | التقارير الخاصة */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-white border border-[#dceae6] shadow-xs">
          <button
            type="button"
            onClick={() => setScope("public")}
            className={`h-9 rounded-xl text-xs font-black transition-all cursor-pointer ${
              scope === "public" ? "bg-[#0b5345] text-white shadow-xs" : "text-[#0a3c32]"
            }`}
          >
            التقارير العامة
          </button>
          <button
            type="button"
            onClick={() => setScope("private")}
            className={`h-9 rounded-xl text-xs font-black transition-all cursor-pointer ${
              scope === "private" ? "bg-[#0b5345] text-white shadow-xs" : "text-[#0a3c32]"
            }`}
          >
            التقارير الخاصة
          </button>
        </div>

        {/* 2. Report Type Dropdown Selector */}
        <div className="relative">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full h-10 rounded-xl bg-white border border-[#dceae6] px-3.5 pl-9 text-xs font-black text-[#0a3c32] appearance-none focus:outline-none focus:border-[#0b5345] cursor-pointer"
          >
            <option value="تقرير الحضور والانصراف">تقرير الحضور والانصراف</option>
            <option value="تقرير المخالفات والالتزام">تقرير المخالفات والالتزام</option>
            <option value="تقرير تسليم المفاتيح">تقرير تسليم المفاتيح</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[#0b5345] absolute left-3 top-3 pointer-events-none" />
        </div>

        {/* 3. Date Range Bar (YYYY/MM/DD إلى YYYY/MM/DD) */}
        <div className="rounded-xl bg-white border border-[#dceae6] px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <label className="flex items-center gap-1.5 flex-1 cursor-pointer">
            <Calendar className="w-3.5 h-3.5 text-[#0b5345] shrink-0" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full bg-transparent font-mono font-bold text-[#0a3c32] focus:outline-none text-[11px]"
            />
          </label>
          <span className="font-black text-slate-400">إلى</span>
          <label className="flex items-center gap-1.5 flex-1 cursor-pointer">
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full bg-transparent font-mono font-bold text-[#0a3c32] focus:outline-none text-[11px]"
            />
            <Calendar className="w-3.5 h-3.5 text-[#0b5345] shrink-0" />
          </label>
        </div>

        {/* 4. Compliance Donut Card (Exact Match to Reference Image 2 Screen 6) */}
        <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_12px_rgba(11,83,69,0.06)] p-4">
          <div className="text-xs font-black text-[#0a3c32] text-center mb-3">
            نسبة الالتزام
          </div>

          <div className="flex items-center justify-center gap-5">
            <div className="space-y-2 text-xs font-bold text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#129370]" />
                <span>ملتزم</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3898e0]" />
                <span>غير ملتزم</span>
              </div>
            </div>

            <div className="relative w-28 h-28 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 104 104">
                <circle
                  cx="52"
                  cy="52"
                  r={r}
                  fill="none"
                  stroke="#dbece8"
                  strokeWidth="12"
                />
                <circle
                  cx="52"
                  cy="52"
                  r={r}
                  fill="none"
                  stroke="#129370"
                  strokeWidth="12"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-black font-mono tabular-nums text-[#0b5345]">
                  {compliancePct}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Most Frequent Violations Bars Card (Exact Match to Reference Image 2 Screen 6) */}
        <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_12px_rgba(11,83,69,0.06)] p-4 space-y-3">
          <div className="text-xs font-black text-[#0a3c32] text-center">
            أكثر المخالفات تكراراً
          </div>

          <div className="space-y-2.5">
            {topViolations.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-700 truncate pl-2">{item.label}</span>
                  <span className="font-mono font-black text-[#0b5345] shrink-0">
                    {item.pct}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#e6f1ee] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.color} transition-all`}
                    style={{ width: `${Math.min(100, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 6. Private Scope Extra Cards / Daily Records */}
        {scope === "private" && (
          <div className="rounded-2xl bg-white border border-[#dceae6] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#0b5345]">ملخص سجلاتي الشخصية</span>
              <span className="text-[10.5px] font-mono font-bold text-[#127962]">
                تسليمات المفاتيح: {keysCount}
              </span>
            </div>
            {records.length === 0 ? (
              <div className="text-[11px] text-slate-500 text-center py-3">
                لا توجد سجلات حضور خلال الفترة المحددة.
              </div>
            ) : (
              <div className="divide-y divide-[#eef5f3] text-[11px]">
                {records.slice(0, 5).map((rec) => (
                  <div key={rec.id} className="py-2 flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-700">{rec.date}</span>
                    <span className="font-mono text-slate-500">
                      {rec.checkInTime || "--:--"} → {rec.checkOutTime || "--:--"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0b5345] font-black text-[10px]">
                      {rec.status === "absent" ? "غائب" : "حاضر"}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("key_management")}
                className="w-full h-9 rounded-xl bg-[#edf4f3] hover:bg-[#dfece9] text-[#0b5345] text-[11px] font-black cursor-pointer"
              >
                عرض سجل استلام المفاتيح الـ 24
              </button>
            )}
          </div>
        )}
      </div>

      <EmployeeBottomWave />
    </div>
  );
};
