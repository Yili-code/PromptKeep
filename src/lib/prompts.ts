import { addDoc, collection, doc, updateDoc, deleteDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { localPreview, putPreview, removePreview, updatePreview, type PreviewPrompt } from './previewStore.ts';

const path = (uid: string) => collection(db!, 'users', uid, 'prompts');
const optionalCategory = (categoryId?: string | null) => categoryId === undefined ? {} : { categoryId };

export function createPrompt(uid: string, title: string, content: string, description = '', categoryId?: string | null) {
  const value = { title: title.trim(), description: description.trim(), content, ...optionalCategory(categoryId), useCount: 0, lastUsedAt: null };
  if (localPreview) {
    const now = Date.now();
    return Promise.resolve(putPreview<PreviewPrompt>(uid, 'prompts',
      { id: crypto.randomUUID(), ...value, createdAt: now, updatedAt: now }, true));
  }
  return addDoc(path(uid), { ...value, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export function editPrompt(uid: string, id: string, title: string, content: string, description?: string, categoryId?: string | null) {
  const value = { title: title.trim(), content, ...(description === undefined ? {} : { description: description.trim() }), ...optionalCategory(categoryId) };
  if (localPreview) return Promise.resolve(putPreview<PreviewPrompt>(uid, 'prompts', { id, ...value, updatedAt: Date.now() }));
  return updateDoc(doc(path(uid), id), { ...value, updatedAt: serverTimestamp() });
}

export function overwritePrompt(uid: string, id: string, content: string) {
  if (localPreview) return Promise.resolve(putPreview<PreviewPrompt>(uid, 'prompts', { id, content, updatedAt: Date.now() }));
  return updateDoc(doc(path(uid), id), { content, updatedAt: serverTimestamp() });
}

export function recordUse(uid: string, id: string) {
  if (localPreview) return Promise.resolve(updatePreview<PreviewPrompt>(uid, 'prompts', items => items.map(item =>
    item.id === id ? { ...item, useCount: item.useCount + 1, lastUsedAt: Date.now() } : item)));
  return updateDoc(doc(path(uid), id), { useCount: increment(1), lastUsedAt: serverTimestamp() });
}

export function removePrompt(uid: string, id: string) {
  if (localPreview) return Promise.resolve(removePreview(uid, 'prompts', id));
  return deleteDoc(doc(path(uid), id));
}
