import React from "react";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";

interface PrintBrandHeaderProps {
  reportTitle: string;
  reportSubtitle?: string;
  alwaysVisible?: boolean;
  compact?: boolean;
}

export const PrintBrandHeader: React.FC<PrintBrandHeaderProps> = ({
  reportTitle,
  reportSubtitle,
  alwaysVisible = false,
  compact = false,
}) => {
  const { branding } = useSettings();
  const todayLabel = new Date().toLocaleDateString("ar-SA", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeLabel = new Date().toLocaleTimeString("ar-SA", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className={`${
        alwaysVisible ? "flex" : "hidden print:flex"
      } w-full flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border-2 bg-white text-slate-900 ${
        compact ? "p-3.5" : "p-5"
      } mb-4 shadow-sm`}
      style={{ borderColor: branding.primaryColor || "#0a2540" }}
    >
      <div className="flex items-center gap-3.5">
        <BrandEmblem className={compact ? "h-10" : "h-14"} sizeClass={compact ? "w-10 h-10" : "w-14 h-14"} />
        <div>
          <p
            className="text-xs font-black tracking-wide"
            style={{ color: branding.secondaryColor || "#0891b2" }}
          >
            {branding.organizationName}
            {branding.departmentName ? ` — ${branding.departmentName}` : ""}
          </p>
          <h2
            className={`${compact ? "text-base" : "text-lg"} font-black leading-snug`}
            style={{ color: branding.primaryColor || "#0a2540" }}
          >
            {reportTitle}
          </h2>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">
            {reportSubtitle || branding.systemName}
          </p>
        </div>
      </div>

      <div className="text-right sm:text-left text-xs text-slate-600 space-y-1 border-t sm:border-t-0 sm:border-r border-slate-200 pt-2 sm:pt-0 sm:pr-4">
        <p className="font-bold text-slate-800">{branding.systemName}</p>
        <p>تاريخ التقرير: {todayLabel}</p>
        <p>وقت الإصدار: {timeLabel}</p>
      </div>
    </div>
  );
};
