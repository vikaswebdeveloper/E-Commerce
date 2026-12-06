import { useEffect, useRef, useState } from 'react';

const read = () => document.documentElement.classList.contains('dark');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Light / dark switch. Remembers the choice; until the user picks one it follows the system setting. */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [dark, setDark] = useState(read);
  const btn = useRef<HTMLButtonElement>(null);

  const commit = (next: boolean) => {
    document.documentElement.classList.toggle('dark', next);
    setDark(next);
  };

  const apply = (next: boolean) => {
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light');
    } catch {
      /* storage blocked: the choice just won't persist */
    }
    const start = (document as any).startViewTransition?.bind(document);
    if (!start || reduced()) return commit(next);
    // A circle of the new theme grows from the button across the whole page (View Transitions API).
    const r = btn.current?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth - 40;
    const y = r ? r.top + r.height / 2 : 40;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const t = start(() => commit(next));
    t.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 550, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => undefined);
  };

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      let chosen: string | null = null;
      try {
        chosen = localStorage.getItem('theme');
      } catch {
        /* ignore */
      }
      if (chosen) return; // an explicit choice always wins over the system setting
      commit(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <button
      ref={btn}
      type="button"
      onClick={() => apply(!dark)}
      className={`btn-ghost relative !px-2.5 ${className}`}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      <span className="relative block h-5 w-5">
        {/* Both icons stay mounted; the sun and moon rotate and fade past each other. */}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={`absolute inset-0 h-5 w-5 transition-all duration-500 ease-out ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`absolute inset-0 h-5 w-5 transition-all duration-500 ease-out ${dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} aria-hidden="true">
          <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
        </svg>
      </span>
    </button>
  );
}
