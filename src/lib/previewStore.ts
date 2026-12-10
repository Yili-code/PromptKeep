import type { Prompt } from '../types/prompt';

export type PreviewPrompt = Omit<Prompt, 'createdAt' | 'updatedAt' | 'lastUsedAt'> &
  Record<'createdAt' | 'updatedAt' | 'lastUsedAt', number | null>;

// Vite production builds remove the preview entry point.
export const localPreview = typeof window !== 'undefined' && import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get('preview') === '1';
const storageKey = (uid: string, name: string) => 'promptkeep-review:' + uid + ':' + name;
const eventName = 'promptkeep-review-write';

function read<T>(key: string): T[] {
  return JSON.parse(localStorage.getItem(key) ?? '[]') as T[];
}

export function watchPreview<T>(uid: string, name: string, next: (items: T[]) => void, error: (e: unknown) => void) {
  const key = storageKey(uid, name);
  const refresh = () => {
    try { next(read<T>(key)); } catch (failure) { error(failure); }
  };
  const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) refresh(); };
  const changed = (event: Event) => { if ((event as CustomEvent<string>).detail === key) refresh(); };
  refresh();
  window.addEventListener('storage', storage);
  window.addEventListener(eventName, changed);
  return () => {
    window.removeEventListener('storage', storage);
    window.removeEventListener(eventName, changed);
  };
}

export function updatePreview<T extends { id: string }>(uid: string, name: string, edit: (items: T[]) => T[]) {
  const key = storageKey(uid, name);
  localStorage.setItem(key, JSON.stringify(edit(read<T>(key))));
  window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
}

export function putPreview<T extends { id: string }>(uid: string, name: string, item: Partial<T> & { id: string }, create = false) {
  updatePreview<T>(uid, name, items => create ? [...items, item as T] :
    items.map(previous => previous.id === item.id ? { ...previous, ...item } : previous));
}

export function removePreview(uid: string, name: string, id: string) {
  updatePreview(uid, name, items => items.filter(item => item.id !== id));
}
