import React from 'react';
import { Globe } from 'lucide-react';
import { findCountryOption } from '../data/countries';

type StripeSpec =
  | { type: 'h3'; colors: [string, string, string]; emblem?: 'star' | 'crescent' | 'circle' | 'shield' | 'eagle' }
  | { type: 'v3'; colors: [string, string, string]; emblem?: 'star' | 'leaf' | 'shield' | 'eagle' }
  | { type: 'h2'; colors: [string, string]; emblem?: 'circle' | 'star' }
  | { type: 'v2'; colors: [string, string]; emblem?: 'shield' }
  | { type: 'ke' }
  | { type: 'za' }
  | { type: 'tz' }
  | { type: 'gb' }
  | { type: 'us' }
  | { type: 'br' }
  | { type: 'jp' }
  | { type: 'kr' }
  | { type: 'ch' }
  | { type: 'nordic'; bg: string; cross: string; inner?: string }
  | { type: 'tr' }
  | { type: 'ma' }
  | { type: 'sa' }
  | { type: 'ae' }
  | { type: 'qa' }
  | { type: 'au' }
  | { type: 'cl' }
  | { type: 'uy' }
  | { type: 'vn' }
  | { type: 'th' }
  | { type: 'my' };

const FLAG_SPECS: Record<string, StripeSpec> = {
  KE: { type: 'ke' },
  NG: { type: 'v3', colors: ['#008751', '#FFFFFF', '#008751'] },
  ZA: { type: 'za' },
  GH: { type: 'h3', colors: ['#CF0921', '#FCD20F', '#006B3D'], emblem: 'star' },
  EG: { type: 'h3', colors: ['#CE1126', '#FFFFFF', '#000000'], emblem: 'eagle' },
  MA: { type: 'ma' },
  TZ: { type: 'tz' },
  UG: { type: 'h3', colors: ['#000000', '#FCDC04', '#D90000'], emblem: 'circle' },
  RW: { type: 'h3', colors: ['#00A1DE', '#FAD201', '#20603D'] },
  ET: { type: 'h3', colors: ['#078930', '#FCDD09', '#DA121A'], emblem: 'circle' },
  CM: { type: 'v3', colors: ['#007A5E', '#CE1126', '#FCD116'], emblem: 'star' },
  SN: { type: 'v3', colors: ['#00853F', '#FDEF42', '#E31B23'], emblem: 'star' },
  CI: { type: 'v3', colors: ['#F77F00', '#FFFFFF', '#009E60'] },
  DZ: { type: 'v2', colors: ['#006233', '#FFFFFF'] },
  TN: { type: 'tr' },
  GB: { type: 'gb' },
  ES: { type: 'h3', colors: ['#AA151B', '#F1BF00', '#AA151B'], emblem: 'shield' },
  FR: { type: 'v3', colors: ['#0055A4', '#FFFFFF', '#EF4135'] },
  DE: { type: 'h3', colors: ['#000000', '#DD0000', '#FFCE00'] },
  IT: { type: 'v3', colors: ['#009246', '#FFFFFF', '#CE2B37'] },
  PT: { type: 'v2', colors: ['#006600', '#FF0000'], emblem: 'shield' },
  NL: { type: 'h3', colors: ['#AE1C28', '#FFFFFF', '#21468B'] },
  BE: { type: 'v3', colors: ['#000000', '#FAE042', '#ED2939'] },
  CH: { type: 'ch' },
  PL: { type: 'h2', colors: ['#FFFFFF', '#DC143C'] },
  SE: { type: 'nordic', bg: '#006AA7', cross: '#FECC00' },
  NO: { type: 'nordic', bg: '#BA0C2F', cross: '#FFFFFF', inner: '#00205B' },
  DK: { type: 'nordic', bg: '#C60C30', cross: '#FFFFFF' },
  TR: { type: 'tr' },
  HR: { type: 'h3', colors: ['#FF0000', '#FFFFFF', '#171796'], emblem: 'shield' },
  BR: { type: 'br' },
  AR: { type: 'h3', colors: ['#74ACDF', '#FFFFFF', '#74ACDF'], emblem: 'circle' },
  US: { type: 'us' },
  CA: { type: 'v3', colors: ['#FF0000', '#FFFFFF', '#FF0000'], emblem: 'leaf' },
  MX: { type: 'v3', colors: ['#006847', '#FFFFFF', '#CE1126'], emblem: 'eagle' },
  CO: { type: 'h3', colors: ['#FCD116', '#003893', '#CE1126'] },
  UY: { type: 'uy' },
  CL: { type: 'cl' },
  JP: { type: 'jp' },
  KR: { type: 'kr' },
  IN: { type: 'h3', colors: ['#FF9933', '#FFFFFF', '#138808'], emblem: 'circle' },
  ID: { type: 'h2', colors: ['#CE1126', '#FFFFFF'] },
  MY: { type: 'my' },
  TH: { type: 'th' },
  VN: { type: 'vn' },
  SA: { type: 'sa' },
  AE: { type: 'ae' },
  QA: { type: 'qa' },
  AU: { type: 'au' },
  NZ: { type: 'au' },
};

function renderFlagContent(spec: StripeSpec) {
  switch (spec.type) {
    case 'h3':
      return (
        <>
          <rect width="24" height="5.33" y="0" fill={spec.colors[0]} />
          <rect width="24" height="5.34" y="5.33" fill={spec.colors[1]} />
          <rect width="24" height="5.33" y="10.67" fill={spec.colors[2]} />
          {spec.emblem === 'star' && <circle cx="12" cy="8" r="1.7" fill="#111827" />}
          {spec.emblem === 'circle' && <circle cx="12" cy="8" r="1.9" fill="#003893" />}
          {spec.emblem === 'eagle' && <circle cx="12" cy="8" r="1.5" fill="#C09300" />}
          {spec.emblem === 'shield' && <rect x="10.5" y="6.3" width="3" height="3.4" rx="0.6" fill="#AA151B" />}
        </>
      );
    case 'v3':
      return (
        <>
          <rect width="8" height="16" x="0" fill={spec.colors[0]} />
          <rect width="8" height="16" x="8" fill={spec.colors[1]} />
          <rect width="8" height="16" x="16" fill={spec.colors[2]} />
          {spec.emblem === 'star' && <circle cx="12" cy="8" r="1.7" fill="#FCD116" />}
          {spec.emblem === 'leaf' && <rect x="10.4" y="6.2" width="3.2" height="3.6" rx="0.8" fill="#FF0000" />}
          {spec.emblem === 'eagle' && <circle cx="12" cy="8" r="1.7" fill="#78522E" />}
        </>
      );
    case 'h2':
      return (
        <>
          <rect width="24" height="8" y="0" fill={spec.colors[0]} />
          <rect width="24" height="8" y="8" fill={spec.colors[1]} />
        </>
      );
    case 'v2':
      return (
        <>
          <rect width="10" height="16" x="0" fill={spec.colors[0]} />
          <rect width="14" height="16" x="10" fill={spec.colors[1]} />
          {spec.emblem === 'shield' && <circle cx="10" cy="8" r="2.2" fill="#FFD100" />}
        </>
      );
    case 'ke':
      return (
        <>
          <rect width="24" height="4.2" y="0" fill="#000000" />
          <rect width="24" height="1.1" y="4.2" fill="#FFFFFF" />
          <rect width="24" height="5.4" y="5.3" fill="#BB0000" />
          <rect width="24" height="1.1" y="10.7" fill="#FFFFFF" />
          <rect width="24" height="4.2" y="11.8" fill="#006600" />
          <ellipse cx="12" cy="8" rx="2.1" ry="3.6" fill="#BB0000" stroke="#FFFFFF" strokeWidth="0.7" />
        </>
      );
    case 'za':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#E03C31" />
          <rect width="24" height="8" y="8" fill="#001489" />
          <path d="M0,0 L11,8 L0,16 Z" fill="#007749" />
          <rect width="14" height="3" x="10" y="6.5" fill="#007749" />
          <path d="M0,2.5 L7.5,8 L0,13.5 Z" fill="#000000" stroke="#FFB81C" strokeWidth="0.8" />
        </>
      );
    case 'tz':
      return (
        <>
          <rect width="24" height="16" fill="#1EB53A" />
          <polygon points="0,16 24,0 24,16" fill="#00A3DD" />
          <line x1="-2" y1="17" x2="26" y2="-1" stroke="#FCD116" strokeWidth="4.6" />
          <line x1="-2" y1="17" x2="26" y2="-1" stroke="#000000" strokeWidth="3" />
        </>
      );
    case 'gb':
      return (
        <>
          <rect width="24" height="16" fill="#012169" />
          <line x1="0" y1="0" x2="24" y2="16" stroke="#FFFFFF" strokeWidth="3" />
          <line x1="24" y1="0" x2="0" y2="16" stroke="#FFFFFF" strokeWidth="3" />
          <line x1="0" y1="0" x2="24" y2="16" stroke="#C8102E" strokeWidth="1.4" />
          <line x1="24" y1="0" x2="0" y2="16" stroke="#C8102E" strokeWidth="1.4" />
          <rect width="24" height="4.4" y="5.8" fill="#FFFFFF" />
          <rect width="4.4" height="16" x="9.8" fill="#FFFFFF" />
          <rect width="24" height="2.6" y="6.7" fill="#C8102E" />
          <rect width="2.6" height="16" x="10.7" fill="#C8102E" />
        </>
      );
    case 'us':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="24" height="2.3" y="0" fill="#B22234" />
          <rect width="24" height="2.3" y="4.6" fill="#B22234" />
          <rect width="24" height="2.3" y="9.2" fill="#B22234" />
          <rect width="24" height="2.3" y="13.7" fill="#B22234" />
          <rect width="11" height="8.8" fill="#3C3B6E" />
        </>
      );
    case 'br':
      return (
        <>
          <rect width="24" height="16" fill="#009C3B" />
          <polygon points="12,2 21,8 12,14 3,8" fill="#FFDF00" />
          <circle cx="12" cy="8" r="3" fill="#002776" />
        </>
      );
    case 'jp':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4" fill="#BC002D" />
        </>
      );
    case 'kr':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="3.6" fill="#CD2E3A" />
          <path d="M8.4,8 A3.6,3.6 0 0,0 15.6,8 Z" fill="#0047A0" />
        </>
      );
    case 'ch':
      return (
        <>
          <rect width="24" height="16" fill="#FF0000" />
          <rect x="10.3" y="3.5" width="3.4" height="9" fill="#FFFFFF" />
          <rect x="7.5" y="6.3" width="9" height="3.4" fill="#FFFFFF" />
        </>
      );
    case 'nordic':
      return (
        <>
          <rect width="24" height="16" fill={spec.bg} />
          <rect width="24" height="3.4" y="6.3" fill={spec.cross} />
          <rect width="3.4" height="16" x="7" fill={spec.cross} />
          {spec.inner && (
            <>
              <rect width="24" height="1.6" y="7.2" fill={spec.inner} />
              <rect width="1.6" height="16" x="7.9" fill={spec.inner} />
            </>
          )}
        </>
      );
    case 'tr':
      return (
        <>
          <rect width="24" height="16" fill="#E30A17" />
          <circle cx="10.2" cy="8" r="3.4" fill="#FFFFFF" />
          <circle cx="11.4" cy="8" r="2.7" fill="#E30A17" />
          <circle cx="14.5" cy="8" r="1.2" fill="#FFFFFF" />
        </>
      );
    case 'ma':
      return (
        <>
          <rect width="24" height="16" fill="#C1272D" />
          <polygon points="12,4.4 13.1,7.5 16.3,7.5 13.7,9.4 14.7,12.5 12,10.6 9.3,12.5 10.3,9.4 7.7,7.5 10.9,7.5" fill="none" stroke="#006233" strokeWidth="1.1" />
        </>
      );
    case 'sa':
      return (
        <>
          <rect width="24" height="16" fill="#006C35" />
          <rect x="5" y="6.5" width="14" height="1.5" rx="0.5" fill="#FFFFFF" />
          <rect x="6" y="10" width="12" height="1" rx="0.5" fill="#FFFFFF" />
        </>
      );
    case 'ae':
      return (
        <>
          <rect width="24" height="5.33" y="0" fill="#00732F" />
          <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
          <rect width="24" height="5.33" y="10.67" fill="#000000" />
          <rect width="6.5" height="16" x="0" fill="#FF0000" />
        </>
      );
    case 'qa':
      return (
        <>
          <rect width="24" height="16" fill="#8A1538" />
          <polygon points="0,0 8.5,0 7,2 8.5,4 7,6 8.5,8 7,10 8.5,12 7,14 8.5,16 0,16" fill="#FFFFFF" />
        </>
      );
    case 'au':
      return (
        <>
          <rect width="24" height="16" fill="#00008B" />
          <rect width="10" height="8" fill="#012169" />
          <rect width="10" height="2" y="3" fill="#FFFFFF" />
          <rect width="2" height="8" x="4" fill="#FFFFFF" />
          <rect width="10" height="1.1" y="3.45" fill="#C8102E" />
          <rect width="1.1" height="8" x="4.45" fill="#C8102E" />
          <circle cx="17.5" cy="5.5" r="1.2" fill="#FFFFFF" />
          <circle cx="19.5" cy="10.5" r="1.1" fill="#FFFFFF" />
          <circle cx="15" cy="11.5" r="1" fill="#FFFFFF" />
        </>
      );
    case 'cl':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#FFFFFF" />
          <rect width="24" height="8" y="8" fill="#D52B1E" />
          <rect width="8" height="8" fill="#0039A6" />
          <circle cx="4" cy="4" r="1.3" fill="#FFFFFF" />
        </>
      );
    case 'uy':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="24" height="2" y="2.2" fill="#0038A8" />
          <rect width="24" height="2" y="6.2" fill="#0038A8" />
          <rect width="24" height="2" y="10.2" fill="#0038A8" />
          <rect width="24" height="2" y="14" fill="#0038A8" />
          <rect width="8" height="8" fill="#FFFFFF" />
          <circle cx="4" cy="4" r="2" fill="#FCD116" />
        </>
      );
    case 'vn':
      return (
        <>
          <rect width="24" height="16" fill="#DA251D" />
          <polygon points="12,4.3 13,7.3 16,7.3 13.6,9 14.5,12 12,10.2 9.5,12 10.4,9 8,7.3 11,7.3" fill="#FFFF00" />
        </>
      );
    case 'th':
      return (
        <>
          <rect width="24" height="2.6" y="0" fill="#A51931" />
          <rect width="24" height="2.6" y="2.6" fill="#F4F5F8" />
          <rect width="24" height="5.6" y="5.2" fill="#2D2A4A" />
          <rect width="24" height="2.6" y="10.8" fill="#F4F5F8" />
          <rect width="24" height="2.6" y="13.4" fill="#A51931" />
        </>
      );
    case 'my':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="24" height="2.2" y="0" fill="#CC0001" />
          <rect width="24" height="2.2" y="4.5" fill="#CC0001" />
          <rect width="24" height="2.2" y="9" fill="#CC0001" />
          <rect width="24" height="2.2" y="13.5" fill="#CC0001" />
          <rect width="12" height="9" fill="#010066" />
          <circle cx="5.5" cy="4.5" r="2.2" fill="#FFCC00" />
          <circle cx="6.4" cy="4.5" r="1.8" fill="#010066" />
        </>
      );
  }
}

export function CountryFlag({
  country,
  className = 'w-5 h-3.5',
}: {
  country: string;
  className?: string;
}) {
  const opt = findCountryOption(country);
  const spec = opt ? FLAG_SPECS[opt.code] : undefined;

  if (!spec) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-[3px] bg-[#0F1730] border border-[#1E2D52] text-[#00E5FF] shrink-0 ${className}`}
        aria-hidden="true"
      >
        <Globe className="w-3 h-3" />
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 24 16"
      className={`rounded-[3px] border border-white/15 shadow-sm shrink-0 ${className}`}
      aria-hidden="true"
    >
      {renderFlagContent(spec)}
    </svg>
  );
}
