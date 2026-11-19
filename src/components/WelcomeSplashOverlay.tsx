import React, { useEffect, useState } from "react";
import { ShieldCheck, Sparkles, X } from "lucide-react";
import { UltimateWelcomeScreenConfig } from "../types";
import { BrandEmblem } from "./MinistryEmblem";

interface WelcomeSplashOverlayProps {
  config: UltimateWelcomeScreenConfig;
  userRole?: "owner" | "manager" | "employee" | null;
  userName?: string | null;
  onFinish: () => void;
  isPreview?: boolean;
}

export const WelcomeSplashOverlay: React.FC<WelcomeSplashOverlayProps> = ({
  config,
  userRole,
  userName,
  onFinish,
  isPreview = false,
}) => {
  const durationSec = Math.min(15, Math.max(1, Number(config.durationSeconds || 4)));
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const totalMs = durationSec * 1000;
    const interval = window.setInterval(() => {
      const next = Date.now() - start;
      setElapsedMs(Math.min(totalMs, next));
      if (next >= totalMs) {
        window.clearInterval(interval);
        onFinish();
      }
    }, 60);
    return () => window.clearInterval(interval);
  }, [durationSec, onFinish]);

  const progressPct = Math.min(100, (elapsedMs / (durationSec * 1000)) * 100);
  const roleGreeting =
    userRole === "manager"
      ? config.managerGreeting
      : userRole === "owner"
      ? config.ownerGreeting
      : config.employeeGreeting;

  const animationClass =
    config.animationPreset === "slide_up"
      ? "animate-[fadeInUp_0.65s_ease-out]"
      : config.animationPreset === "zoom_glow"
      ? "animate-[pulse_2.4s_ease-in-out_infinite]"
      : config.animationPreset === "pulse_shield"
      ? "animate-[bounce_2s_ease-in-out_1]"
      : "";

  const overlayAlpha = Math.min(0.92, Math.max(0.2, Number(config.overlayOpacity ?? 68) / 100));

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="شاشة الترحيب"
      className="fixed inset-0 z-[100] flex items-center justify-center p-5 overflow-hidden select-none"
      style={{
        background: `linear-gradient(155deg, ${config.primaryColor || "#0a2540"} 0%, #04101f 100%)`,
      }}
    >
      {config.backgroundImageUrl && (
        <>
          <img
            src={config.backgroundImageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(4,16,31,${overlayAlpha.toFixed(
                2
              )}), rgba(6,24,44,${Math.min(0.96, overlayAlpha + 0.14).toFixed(2)}))`,
            }}
          />
        </>
      )}

      {isPreview && (
        <div className="absolute top-4 right-4 z-20 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black shadow-lg">
          معاينة مباشرة لشاشة الترحيب ({durationSec} ثوانٍ)
        </div>
      )}

      {(config.showSkipButton !== false || isPreview) && (
        <button
          type="button"
          onClick={onFinish}
          className="absolute top-4 left-4 z-20 px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm cursor-pointer transition-colors"
        >
          <span>{isPreview ? "إغلاق المعاينة" : "تخطي"}</span>
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="relative z-10 w-full max-w-md text-center text-white space-y-5">
        {/* Emblem / Custom Logo */}
        <div className="flex justify-center">
          <div
            className={`w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md border-2 p-3 flex items-center justify-center shadow-2xl ${animationClass}`}
            style={{ borderColor: `${config.accentColor || "#22d3ee"}88` }}
          >
            {config.logoDataUrl ? (
              <img
                src={config.logoDataUrl}
                alt={config.title}
                className="w-full h-full object-contain rounded-2xl"
              />
            ) : (
              <BrandEmblem className="w-full h-full" sizeClass="w-16 h-16" />
            )}
          </div>
        </div>

        {/* Role Greeting Pill */}
        {roleGreeting && (
          <div
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black border backdrop-blur-sm"
            style={{
              backgroundColor: `${config.accentColor || "#22d3ee"}22`,
              borderColor: `${config.accentColor || "#22d3ee"}66`,
              color: "#ffffff",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: config.accentColor || "#22d3ee" }} />
            <span>
              {userName ? `${roleGreeting} — ${userName}` : roleGreeting}
            </span>
          </div>
        )}

        {/* Title & Subtitle */}
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow">
            {config.title || "مرحباً بك في منظومة رَصِين"}
          </h1>
          {config.subtitle && (
            <p
              className="text-xs sm:text-sm font-bold tracking-wide"
              style={{ color: config.accentColor || "#22d3ee" }}
            >
              {config.subtitle}
            </p>
          )}
        </div>

        {/* Personal Message */}
        {config.personalMessage && (
          <div className="p-4 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md text-xs sm:text-sm text-slate-100 leading-relaxed font-medium">
            {config.personalMessage}
          </div>
        )}

        {/* Progress Bar */}
        <div className="space-y-2 pt-2">
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-75"
              style={{
                width: `${progressPct}%`,
                backgroundColor: config.accentColor || "#22d3ee",
              }}
            />
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-300 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: config.accentColor || "#22d3ee" }} />
            <span>جارٍ تهيئة بيئة العمل الآمنة...</span>
          </div>
        </div>
      </div>
    </div>
  );
};
