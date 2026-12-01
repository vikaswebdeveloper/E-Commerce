import { useId } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../lib/brand';

/** The mark: a smiling shopping bag on an indigo squircle. Same artwork as /favicon.svg. */
export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lg${id}`} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818cf8" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#lg${id})`} />
      <path d="M19 26h26l-1.7 20.3a3.5 3.5 0 0 1-3.5 3.2H24.2a3.5 3.5 0 0 1-3.5-3.2z" fill="#fff" />
      <path d="M24 26.5c0-7.2 3.4-10.5 8-10.5s8 3.3 8 10.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="47.5" cy="16.5" r="4.2" fill="#fbbf24" />
      <path d="M27 36.5c1.6 3 8.4 3 10 0" fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinecap="round" />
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
