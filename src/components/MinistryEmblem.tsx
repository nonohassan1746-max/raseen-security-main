import React from "react";
import { useSettings } from "../context/SettingsContext";

interface RaseenLogoProps {
  className?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export const RaseenDefaultLogo: React.FC<RaseenLogoProps> = ({
  className = "w-10 h-10",
  primaryColor = "#0a2540",
  secondaryColor = "#0891b2",
}) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="شعار منظومة رَصِين"
    >
      <defs>
        <linearGradient id="raseenShieldGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
        <linearGradient id="raseenAccentGrad" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
      </defs>
      {/* Outer Protective Shield */}
      <path
        d="M32 4L10 12.5V29.5C10 44.2 19.4 55.6 32 60C44.6 55.6 54 44.2 54 29.5V12.5L32 4Z"
        fill="url(#raseenShieldGrad)"
        stroke="url(#raseenAccentGrad)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Inner Geometric Shield Ring */}
      <path
        d="M32 9.5L15 16.2V29.3C15 41.2 22.3 50.4 32 54.2C41.7 50.4 49 41.2 49 29.3V16.2L32 9.5Z"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      {/* Falcon / Vigilance Crest */}
      <path
        d="M32 17C26.5 17 22 21.2 21 26.8C23.5 25.1 26.4 24.4 29.2 24.8L25.5 34.5L31.2 31.8L29.5 44.5L38.8 31.2L33.5 29.6L42.5 23.8C40.1 19.7 36.4 17 32 17Z"
        fill="#FFFFFF"
      />
      {/* Horizon Check Dot */}
      <circle cx="32" cy="48.5" r="2.1" fill="#22d3ee" />
    </svg>
  );
};

interface BrandEmblemProps {
  className?: string;
  sizeClass?: string;
  overrideLogoUrl?: string | null;
  overridePrimary?: string;
  overrideSecondary?: string;
  alt?: string;
}

export const BrandEmblem: React.FC<BrandEmblemProps> = ({
  className = "h-11",
  sizeClass = "h-10 w-10 sm:h-11 sm:w-11",
  overrideLogoUrl,
  overridePrimary,
  overrideSecondary,
  alt,
}) => {
  const { branding } = useSettings();
  const logoUrl = overrideLogoUrl !== undefined ? overrideLogoUrl : branding.logoDataUrl;
  const primary = overridePrimary || branding.primaryColor || "#0a2540";
  const secondary = overrideSecondary || branding.secondaryColor || "#0891b2";
  const label = alt || branding.organizationName || "منظومة رَصِين";

  return (
    <div className={`flex items-center gap-2.5 shrink-0 ${className}`}>
      {logoUrl ? (
        <div className="p-1 rounded-xl bg-white/95 dark:bg-white/95 shadow-sm border border-white/30 flex items-center justify-center shrink-0">
          <img
            src={logoUrl}
            alt={label}
            className={`${sizeClass} object-contain rounded-lg`}
          />
        </div>
      ) : (
        <RaseenDefaultLogo
          className={`${sizeClass} drop-shadow-sm shrink-0`}
          primaryColor={primary}
          secondaryColor={secondary}
        />
      )}
    </div>
  );
};

// Backwards-compatible alias so all existing references inherit the active BrandEmblem cleanly
export const MinistryEmblem: React.FC<{ className?: string }> = ({ className = "h-11" }) => {
  return <BrandEmblem className={className} />;
};
