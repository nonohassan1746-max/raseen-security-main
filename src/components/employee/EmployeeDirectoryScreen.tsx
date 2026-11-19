import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, MessageSquare, Plus, Search, User, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useEmployeeChat } from "../../context/EmployeeChatContext";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../../utils/syncBus";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface DirectoryEmployee {
  id: string;
  name: string;
  employeeId?: string;
  title?: string;
  department?: string;
  phone?: string;
}

interface EmployeeDirectoryScreenProps {
  onNavigate: (tab: ExecutiveTab) => void;
}

export const EmployeeDirectoryScreen: React.FC<EmployeeDirectoryScreenProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { chatEnabled } = useEmployeeChat();
  const [employees, setEmployees] = useState<DirectoryEmployee[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedEmp, setSelectedEmp] = useState<DirectoryEmployee | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await fetch("/api/key-management/summary", {
        headers: { "x-user-id": user.id, "x-user-role": user.role },
        cache: "no-store",
      });
      if (res.ok) {
        const d = await safeReadJson<any>(res, null);
        if (Array.isArray(d?.employees)) {
          setEmployees(d.employees);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useSyncRefresh(["employees", "key_management"], () => {
    void loadDirectory();
  });

  const filtered = employees.filter((emp) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (emp.name || "").toLowerCase().includes(q) ||
      (emp.title || "").toLowerCase().includes(q) ||
      (emp.employeeId || "").toLowerCase().includes(q)
    );
  });

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-3.5 space-y-3 flex-1">
        {/* Search Input (Exact Match to Reference Image 2 Screen 4) */}
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث عن موظف..."
            className="w-full h-11 rounded-2xl bg-white border border-[#dceae6] shadow-xs pr-10 pl-4 text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0b5345]"
          />
          <Search className="w-4 h-4 text-[#0b5345] absolute right-3.5 top-3.5" />
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-[#0b5345] flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Employees List Card */}
        <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_12px_rgba(11,83,69,0.06)] divide-y divide-[#eef5f3] overflow-hidden">
          {loading ? (
            <div className="py-10 text-center text-xs font-bold text-slate-400">
              جارٍ تحميل قائمة الموظفين...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-xs font-bold text-slate-400">
              لا توجد نتائج مطابقة للبحث.
            </div>
          ) : (
            filtered.map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => setSelectedEmp(emp)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#f5faf8] transition-colors cursor-pointer text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[#e5f2ef] text-[#0b5345] border border-[#cde3de] flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[#0a3c32] truncate">{emp.name}</div>
                    <div className="text-[10.5px] font-semibold text-slate-500 truncate mt-0.5">
                      {emp.title || emp.department || "إدارة الأمن والسلامة"}
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))
          )}
        </div>

        {/* Bottom Primary CTA Button ("+ إضافة موظف" matching Reference Image 2 Screen 4) */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() =>
              setNotice("إضافة الموظفين الجدد تتم عبر اعتماد مدير المنظومة — يمكنك إرسال طلب من قسم الدعم.")
            }
            className="w-full h-11 rounded-2xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة موظف</span>
          </button>
        </div>
      </div>

      {/* Employee Quick Details Sheet */}
      {selectedEmp && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setSelectedEmp(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-[#dceae6] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-[#e5f2ef] text-[#0b5345] flex items-center justify-center">
                  <User className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-black text-[#0a3c32]">{selectedEmp.name}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {selectedEmp.title || "إدارة الأمن والسلامة"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmp(null)}
                className="w-8 h-8 rounded-full bg-[#edf4f3] text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedEmp.employeeId && (
              <div className="rounded-xl bg-[#f4f8f7] px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-semibold">الرقم الوظيفي</span>
                <span className="font-mono font-black text-[#0b5345]">{selectedEmp.employeeId}</span>
              </div>
            )}

            <div className="flex gap-2">
              {chatEnabled && selectedEmp.id !== user?.id && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEmp(null);
                    onNavigate("employee_chat");
                  }}
                  className="flex-1 h-10 rounded-xl bg-[#0b5345] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>مراسلة فورية</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEmp(null)}
                className="flex-1 h-10 rounded-xl bg-[#edf4f3] text-[#0b5345] text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <EmployeeBottomWave />
    </div>
  );
};
