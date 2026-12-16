import { useId } from 'react';

interface LogoProps {
  className?: string;
}

/**
 * InstaOne mark: a rounded gradient tile with a bold "1" and a play-cut notch.
 * Rendered as inline SVG so it stays sharp at every size and on the splash.
 */
export function Logo({ className = 'w-8 h-8' }: LogoProps) {
  const gid = useId();
  return (
    <svg viewBox="0 0 48 48" role="img" aria-label="InstaOne logo" className={className}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#be185d" />
          <stop offset="0.52" stopColor="#e11d48" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${gid})`} />
      <rect x="2" y="2" width="44" height="44" rx="14" fill="none" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1.5" />
      <path
        d="M23.2 10.4 L33.6 15.6 V31.4 L26.6 35 V19.6 L20.4 22.6 V16.2 Z"
        fill="#ffffff"
      />
      <path d="M31.4 30.6 L39 35.2 L31.4 39.8 Z" fill="#ffffff" fillOpacity="0.92" />
    </svg>
  );
}
