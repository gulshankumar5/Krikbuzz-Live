import React from 'react';

export function BrandLogo({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id="kb-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f2d25" />
          <stop offset="100%" stopColor="#07131f" />
        </linearGradient>
        <linearGradient id="kb-ball" x1="26" y1="22" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fb3b5c" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id="kb-stump" x1="16" y1="14" x2="16" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#kb-bg)" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#10b981" strokeOpacity="0.55" strokeWidth="2.2" />
      <rect x="14" y="16" width="3.6" height="33" rx="1.8" fill="url(#kb-stump)" />
      <rect x="21.5" y="16" width="3.6" height="33" rx="1.8" fill="url(#kb-stump)" />
      <rect x="29" y="16" width="3.6" height="33" rx="1.8" fill="url(#kb-stump)" />
      <rect x="13" y="12.2" width="9.6" height="2.7" rx="1.35" fill="#fbbf24" />
      <rect x="24" y="12.2" width="9.6" height="2.7" rx="1.35" fill="#fbbf24" />
      <circle cx="40.5" cy="39.5" r="14.5" fill="url(#kb-ball)" stroke="#07131f" strokeWidth="2.6" />
      <path d="M31 30.5 C36.5 34.5 39.5 41.5 40 50.5" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeDasharray="2.4 2.8" />
      <path d="M34.5 28 C40 32 43 39 43.5 48" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2.2 3" />
    </svg>
  );
}
