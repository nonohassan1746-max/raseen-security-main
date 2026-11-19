import React from "react";

export const EmployeeBottomWave: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div className={`mt-auto pt-3 pointer-events-none select-none shrink-0 ${className}`} aria-hidden="true">
    <svg
      viewBox="0 0 390 48"
      preserveAspectRatio="none"
      className="w-full h-11 block"
    >
      <path
        d="M0,26 C95,2 205,46 310,20 C345,11 372,14 390,20 L390,48 L0,48 Z"
        fill="#167967"
        fillOpacity="0.42"
      />
      <path
        d="M0,33 C112,8 228,48 338,23 C364,17 380,19 390,23 L390,48 L0,48 Z"
        fill="#0b5345"
      />
    </svg>
  </div>
);
