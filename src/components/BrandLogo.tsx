import React from 'react';

export function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Outer Esports Shield */}
      <path
        d="M32 4L56 14V32C56 46.5 45.6 56.8 32 61C18.4 56.8 8 46.5 8 32V14L32 4Z"
        fill="#0A1024"
        stroke="#00E5FF"
        strokeWidth="2.5"
      />
      {/* Gold Crown Apex */}
      <path
        d="M20 17L26 11L32 15L38 11L44 17"
        stroke="#EAB308"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Geometric Football Core */}
      <circle
        cx="32"
        cy="34"
        r="12"
        fill="#0F1730"
        stroke="#1D6FFF"
        strokeWidth="2"
      />
      <polygon
        points="32,26 38.5,30.7 36,38.3 28,38.3 25.5,30.7"
        fill="#00E5FF"
        fillOpacity="0.22"
        stroke="#00E5FF"
        strokeWidth="1.6"
      />
      {/* Speed Vectors */}
      <path
        d="M14 34H20M44 34H50"
        stroke="#EAB308"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
