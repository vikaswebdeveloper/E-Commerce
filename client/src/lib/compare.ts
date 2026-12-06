import { useSyncExternalStore } from 'react';

/** Products picked for side-by-side comparison. Kept in this browser only (localStorage), at most MAX_COMPARE. */
export const MAX_COMPARE = 4;
const KEY = 'compare';

export type CompareItem = { id: string; name: string; image: string | null };

let cache: CompareItem[] | null = null;
const listeners = new Set<() => void>();

function read(): CompareItem[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    cache = Array.isArray(v)
      ? v.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string').slice(0, MAX_COMPARE).map((x) => ({ id: x.id, name: String(x.name).slice(0, 120), image: typeof x.image === 'string' ? x.image : null }))
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: CompareItem[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: still works for this tab */
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function useCompare() {
  const items = useSyncExternalStore(subscribe, read, read);
  return {
    items,
    has: (id: string) => items.some((x) => x.id === id),
    full: items.length >= MAX_COMPARE,
    /** Returns false when the list is full and the product could not be added. */
    toggle(item: CompareItem): boolean {
      if (items.some((x) => x.id === item.id)) {
        write(items.filter((x) => x.id !== item.id));
        return true;
      }
      if (items.length >= MAX_COMPARE) return false;
      write([...items, item]);
      return true;
    },
    remove: (id: string) => write(items.filter((x) => x.id !== id)),
    clear: () => write([]),
  };
}
