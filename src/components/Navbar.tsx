import React from "react";
import {
  ShieldCheck,
  Calendar,
  Users,
  MapPin,
  Sparkles,
  Sliders,
  LogOut,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";

export type NavTab = "shifts" | "employees" | "attendance" | "ai_assistant" | "settings";

interface NavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onTabChange }) => {
  const { user, logout } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-5 lg:px-8 py-3.5 brand-header-bg border-b-2 border-cyan-400/50 text-white transition-colors">
      {/* Zone 1: Brand Wordmark */}
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <BrandEmblem className="h-8" sizeClass="w-8 h-8" />
        <span className="text-base sm:text-lg font-bold tracking-tight text-white">
          {branding.systemName || "منظومة رَصِين للأمن والسلامة"}
        </span>
      </div>

      {/* Zone 2: Navigation Links (Single-line, unboxed clean text) */}
      <nav className="hidden lg:flex items-center gap-6 text-xs sm:text-sm font-semibold text-cyan-100/80">
        <button
          onClick={() => onTabChange("shifts")}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
            activeTab === "shifts"
              ? "text-cyan-300 border-b-2 border-cyan-400 font-bold"
              : "hover:text-white"
          }`}
        >
          إدارة الورديات
        </button>

        {isManager && (
          <button
            onClick={() => onTabChange("employees")}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              activeTab === "employees"
                ? "text-cyan-300 border-b-2 border-cyan-400 font-bold"
                : "hover:text-white"
            }`}
          >
            الموظفين والتفعيل
          </button>
        )}

        <button
          onClick={() => onTabChange("attendance")}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
            activeTab === "attendance"
              ? "text-cyan-300 border-b-2 border-cyan-400 font-bold"
              : "hover:text-white"
          }`}
        >
          الحضور والانصراف
        </button>

        <button
          onClick={() => onTabChange("ai_assistant")}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors flex items-center gap-1.5 ${
            activeTab === "ai_assistant"
              ? "text-cyan-300 border-b-2 border-cyan-400 font-bold"
              : "hover:text-white"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          <span>المساعد الذكي (AI)</span>
        </button>

        <button
          onClick={() => onTabChange("settings")}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
            activeTab === "settings"
              ? "text-cyan-300 border-b-2 border-cyan-400 font-bold"
              : "hover:text-white"
          }`}
        >
          خانة الإعدادات
        </button>
      </nav>

      {/* Zone 3: 1 Primary Action (User profile & Logout) */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden sm:flex flex-col text-left text-xs">
          <span className="font-bold text-white truncate max-w-[140px]">
            {user?.name}
          </span>
          <span className="text-[10px] text-cyan-200/75">
            {user?.title || (isManager ? "المدير العام" : user?.employeeId)}
          </span>
        </div>

        <button
          onClick={logout}
          title="تسجيل الخروج"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/10 border border-white/15 hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>خروج</span>
        </button>
      </div>
    </header>
  );
};
