import { useId } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../lib/brand';

/** The mark: a "Z" drawn as a cart, on a violet-to-magenta squircle. Same artwork as /favicon.svg. */
export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lg${id}`} x1="6" y1="4" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a78bfa" />
          <stop offset=".55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#db2777" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#lg${id})`} />
      <path d="M20 19h24L20 40h24" fill="none" stroke="#fff" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25.5" cy="49" r="3.6" fill="#fff" />
      <circle cx="38.5" cy="49" r="3.6" fill="#fff" />
    </svg>
  );
}

/** Mark + wordmark. `light` is for permanently dark backgrounds (admin sidebar, auth panel). */
export default function Logo({ light = false, link = true, subtitle, className = '' }: { light?: boolean; link?: boolean; subtitle?: string; className?: string }) {
  const inner = (
    <>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className={`font-display text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>{BRAND.name}</span>
        {subtitle && <span className="mt-1 text-[11px] font-medium text-ink-400">{subtitle}</span>}
      </span>
    </>
  );
  const cls = `inline-flex items-center gap-2.5 ${className}`;
  return link ? <Link to="/" className={cls} aria-label={`${BRAND.name} home`}>{inner}</Link> : <span className={cls}>{inner}</span>;
}
