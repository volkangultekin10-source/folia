import React from 'react';

const PETAL_PATH =
  'M 96 63 A 72 72 0 0 1 198 112 C 180 96, 152 102, 134 128 C 110 118, 92 92, 96 63 Z';

export function FoliaEmblem({ size = 24, variant = 'dark' }) {
  const isLight = variant === 'light';
  const c1 = isLight ? '#34D399' : '#A7F3D0';
  const c2 = isLight ? '#10B981' : '#34D399';
  const c3 = isLight ? '#082B1E' : '#10B981';
  const gap = isLight ? '#F8FAF9' : '#082B1E';

  return (
    <svg width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
      <g transform="rotate(-12 128 128)">
        <g transform="rotate(0 128 128)">
          <path d={PETAL_PATH} fill={c1} stroke={gap} strokeWidth="6" strokeLinejoin="round" />
        </g>
        <g transform="rotate(120 128 128)">
          <path d={PETAL_PATH} fill={c2} stroke={gap} strokeWidth="6" strokeLinejoin="round" />
        </g>
        <g transform="rotate(240 128 128)">
          <path d={PETAL_PATH} fill={c3} stroke={gap} strokeWidth="6" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
}

export function FoliaLogo({ size = 26, variant = 'dark' }) {
  return (
    <span className="brand-lockup">
      <FoliaEmblem size={size} variant={variant} />
      <span className="brand-wordmark">Folia</span>
    </span>
  );
}
