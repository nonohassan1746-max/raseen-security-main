import React from "react";
import { CheckCircle2, Wifi } from "lucide-react";
import { useSettings } from "../context/SettingsContext";

export const ExecutiveFooter: React.FC = () => {
  const { branding, sharedSettings } = useSettings();
  const orgName = sharedSettings?.organizationName || branding.organizationName || "منظومة رَصِين";
  const slogan = sharedSettings?.slogan || branding.slogan || "معاً .. لبيئة عمل آمنة ومستدامة";
  const footerNote = sharedSettings?.footerText || "النظام يعمل بشكل طبيعي";

  return (
    <footer className="w-full brand-footer-bg border-t-2 border-cyan-400/50 px-4 lg:px-8 py-2 text-white text-[11px] flex flex-wrap items-center justify-between gap-2 shadow-inner">
      {/* Right side (RTL): Organization & System Status */}
      <div className="flex items-center gap-2 text-cyan-100">
        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300" />
        <span>
          {orgName} · {footerNote}
        </span>
      </div>

      {/* Center: Slogan */}
      <div className="flex items-center gap-2 text-center text-cyan-300 font-semibold tracking-wide mx-auto">
        <span className="w-8 h-[1px] bg-gradient-to-r from-transparent to-cyan-400/60 hidden sm:block" />
        <span>{slogan}</span>
        <span className="w-8 h-[1px] bg-gradient-to-l from-transparent to-cyan-400/60 hidden sm:block" />
      </div>

      {/* Left side: Version and Online Status */}
      <div className="flex items-center gap-3 text-cyan-100">
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <span className="text-cyan-200/75">الإصدار</span>
          <span className="text-white font-bold">1.0.0</span>
        </div>
        <span className="text-white/30">·</span>
        <div className="flex items-center gap-1.5 text-cyan-100">
          <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" />
          <span className="font-semibold">متصل</span>
          <Wifi className="w-3.5 h-3.5 text-cyan-300" />
        </div>
      </div>
    </footer>
  );
};
