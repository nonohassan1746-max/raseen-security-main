import React from "react";
import { Car, CircleParking } from "lucide-react";

interface ParkingViolationIconProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export const ParkingViolationIcon: React.FC<ParkingViolationIconProps> = ({
  size = "md",
  className = "",
}) => {
  const containerSize =
    size === "sm"
      ? "h-7 px-2 gap-1 rounded-lg"
      : size === "lg"
      ? "h-11 px-3 gap-2 rounded-2xl"
      : "h-9 px-2.5 gap-1.5 rounded-xl";

  const iconSize = size === "sm" ? "w-3.5 h-3.5" : size === "lg" ? "w-5 h-5" : "w-4 h-4";

  return (
    <span
      className={`inline-flex items-center justify-center bg-gradient-to-l from-[#0a2540] to-[#0891b2] dark:from-[#06182c] dark:to-[#0891b2]/80 text-white border border-cyan-300/60 dark:border-cyan-400/40 shadow-xs shrink-0 ${containerSize} ${className}`}
      title="مخالفة الوقوف الخاطئ (سيارة وموقف)"
    >
      <CircleParking className={`${iconSize} text-cyan-200`} />
      <Car className={`${iconSize} text-white`} />
    </span>
  );
};

interface VehiclePlateBadgeProps {
  letters?: string;
  numbers?: string;
  compact?: boolean;
}

export const VehiclePlateBadge: React.FC<VehiclePlateBadgeProps> = ({
  letters,
  numbers,
  compact = false,
}) => {
  const cleanLetters = (letters || "").trim();
  const cleanNumbers = (numbers || "").trim();
  if (!cleanLetters && !cleanNumbers) return null;

  return (
    <div
      className={`inline-flex items-stretch rounded-xl overflow-hidden border border-[#0a2540]/30 dark:border-cyan-400/40 bg-white dark:bg-[#06182c] shadow-xs ${
        compact ? "text-[10px]" : "text-xs"
      }`}
      dir="ltr"
    >
      <span className="bg-[#0a2540] dark:bg-[#0891b2]/30 text-cyan-200 px-1.5 flex items-center justify-center font-black tracking-wider border-r border-cyan-400/30">
        <Car className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      </span>
      <div className={`flex items-center divide-x divide-slate-200 dark:divide-[#184468] font-mono font-black ${compact ? "px-1.5 py-0.5 gap-1.5" : "px-2.5 py-1 gap-2"}`}>
        <span className="text-[#0a2540] dark:text-cyan-200 tracking-widest">
          {cleanNumbers || "---"}
        </span>
        <span className="pl-2 text-[#0891b2] dark:text-white tracking-widest font-sans">
          {cleanLetters || "---"}
        </span>
      </div>
    </div>
  );
};

export function compressViolationPhoto(
  file: File,
  maxDim = 900,
  quality = 0.74
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not supported"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("تعذر تحميل الملف"));
    reader.readAsDataURL(file);
  });
}
