import { useEffect, useState } from 'react';

/** Recently viewed products, kept only in this browser (localStorage). Every access is guarded: storage can be blocked. */
const KEY = 'recently-viewed';
const MAX = 12;

export type Recent = { id: string; slug: string; name: string; price: number; mrp: number; image: string | null; brand?: string | null };

export function readRecent(): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.slug === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(p: Recent) {
  try {
    const next = [p, ...readRecent().filter((x) => x.id !== p.id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function useRecent(excludeId?: string) {
  const [items, setItems] = useState<Recent[]>([]);
  useEffect(() => {
    setItems(readRecent().filter((x) => x.id !== excludeId));
  }, [excludeId]);
  return items;
}

/** Recent search terms (header search). */
const SKEY = 'recent-searches';
export function readSearches(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SKEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
export function pushSearch(term: string) {
  try {
    localStorage.setItem(SKEY, JSON.stringify([term, ...readSearches().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 6)));
  } catch {
    /* ignore */
  }
}
export function clearSearches() {
  try {
    localStorage.removeItem(SKEY);
  } catch {
    /* ignore */
  }
}
