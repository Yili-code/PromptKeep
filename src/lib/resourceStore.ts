import {
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, increment,
  runTransaction, serverTimestamp, type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { localPreview, putPreview, removePreview, updatePreview, watchPreview } from './previewStore';
import { type Category, type Kind, type Link } from './library';

const path = (uid: string, name: string) => collection(db!, 'users', uid, name);
const categoryPath = (kind: Kind) => kind === 'prompts' ? 'promptCategories' : 'linkCategories';
type StoredLink = Omit<Link, 'createdAt' | 'updatedAt' | 'lastOpenedAt' | 'lastCheckedAt'> & {
  createdAt: Timestamp; updatedAt: Timestamp; lastOpenedAt: Timestamp | null; lastCheckedAt: Timestamp | null;
};
type StoredCategory = Category & { archived?: boolean };
type LinkDraft = Pick<Link, 'url' | 'title' | 'notes' | 'categoryId' | 'favicon'>;

export function watchCategories(uid: string, kind: Kind, next: (items: Category[]) => void, error: (e: unknown) => void) {
  const name = categoryPath(kind);
  const receive = (items: StoredCategory[]) => next(items.filter(item => !item.archived)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')));
  if (localPreview) return watchPreview<StoredCategory>(uid, name, receive, error);
  return onSnapshot(path(uid, name), snapshot => {
    receive(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as StoredCategory));
  }, error);
}

export async function saveCategory(uid: string, kind: Kind, name: string, category?: Category) {
  const id = category?.id ?? crypto.randomUUID();
  const collectionName = categoryPath(kind);
  if (localPreview) return putPreview<StoredCategory>(uid, collectionName, { id, name }, !category);
  const ref = doc(path(uid, collectionName), id);
  if (category) await updateDoc(ref, { name });
  else await setDoc(ref, { name, archived: false });
}

export async function archiveCategory(uid: string, kind: Kind, id: string) {
  const name = categoryPath(kind);
  // A single tombstone makes every reference uncategorized, including racing writes.
  if (localPreview) return putPreview<StoredCategory>(uid, name, { id, archived: true });
  await updateDoc(doc(path(uid, name), id), { archived: true });
}

export function watchLinks(uid: string, next: (items: Link[]) => void, error: (e: unknown) => void) {
  if (localPreview) return watchPreview(uid, 'links', next, error);
  return onSnapshot(path(uid, 'links'), snapshot => next(snapshot.docs.map(item => {
    const data = item.data({ serverTimestamps: 'estimate' }) as StoredLink;
    return {
      ...data, id: item.id, createdAt: data.createdAt?.toMillis() ?? 0, updatedAt: data.updatedAt?.toMillis() ?? 0,
      lastOpenedAt: data.lastOpenedAt?.toMillis() ?? null, lastCheckedAt: data.lastCheckedAt?.toMillis() ?? null,
    };
  })), error);
}

export async function saveLink(uid: string, draft: LinkDraft, previous?: Link) {
  const id = previous?.id ?? crypto.randomUUID();
  const now = Date.now();
  const changedUrl = !!previous && draft.url !== previous.url;
  const health = { health: 'unchecked' as const, healthReason: '', lastCheckedAt: null };
  if (localPreview) {
    const defaults = previous ? (changedUrl ? health : {}) : {
      ...health, createdAt: now, lastOpenedAt: null, openCount: 0, pinned: false, favorite: false, sortOrder: now,
    };
    return putPreview<Link>(uid, 'links', { id, ...draft, ...defaults, updatedAt: now }, !previous);
  }
  const ref = doc(path(uid, 'links'), id);
  const values = { ...draft, updatedAt: serverTimestamp() };
  if (previous) {
    await runTransaction(db!, async txn => {
      const snapshot = await txn.get(ref);
      if (!snapshot.exists()) throw new Error('連結已刪除。');
      const current = snapshot.data();
      if (current.url !== previous.url) throw new Error('網址已在其他裝置更新，請重新開啟編輯器。');
      txn.update(ref, { ...values, ...(changedUrl ? health : {}) });
    });
  } else {
    await setDoc(ref, {
      ...values, ...health, createdAt: serverTimestamp(), lastOpenedAt: null, openCount: 0,
      pinned: false, favorite: false, sortOrder: now,
    });
  }
}

export async function removeLink(uid: string, id: string) {
  if (localPreview) return removePreview(uid, 'links', id);
  await deleteDoc(doc(path(uid, 'links'), id));
}

export async function setLinkFlag(uid: string, link: Link, key: 'favorite' | 'pinned') {
  const value = { [key]: !link[key] };
  if (localPreview) return putPreview<Link>(uid, 'links', { id: link.id, ...value, updatedAt: Date.now() });
  await updateDoc(doc(path(uid, 'links'), link.id), { ...value, updatedAt: serverTimestamp() });
}

export async function recordOpen(uid: string, id: string) {
  if (localPreview) return updatePreview<Link>(uid, 'links', items => items.map(item =>
    item.id === id ? { ...item, openCount: item.openCount + 1, lastOpenedAt: Date.now() } : item));
  await updateDoc(doc(path(uid, 'links'), id), { openCount: increment(1), lastOpenedAt: serverTimestamp() });
}

export async function saveHealth(uid: string, link: Link, result: Pick<Link, 'health' | 'healthReason'>) {
  const checkedAt = Date.now();
  if (localPreview) return updatePreview<Link>(uid, 'links', items => items.map(item =>
    item.id === link.id && item.url === link.url ? { ...item, ...result, lastCheckedAt: checkedAt } : item));
  const ref = doc(path(uid, 'links'), link.id);
  await runTransaction(db!, async txn => {
    const current = await txn.get(ref);
    if (current.exists() && current.data().url === link.url) {
      txn.update(ref, { ...result, lastCheckedAt: serverTimestamp() });
    }
  });
}

export async function reorderLinks(uid: string, group: Link[], source: number, target: number) {
  if (source === target) return;
  const reordered = [...group];
  const [moved] = reordered.splice(source, 1);
  reordered.splice(target, 0, moved);
  const before = reordered[target - 1];
  const after = reordered[target + 1];
  const low = before?.sortOrder ?? (after?.sortOrder ?? Date.now()) - 1024;
  const high = after?.sortOrder ?? low + 1024;
  const rank = low + (high - low) / 2;
  const reindex = rank <= low || rank >= high;
  if (reindex && group.length > 450) throw new Error('此排序位置已用盡，請先將其中一個連結移到較遠的位置。');
  const affected = reindex ? group : [moved, before, after].filter(Boolean);
  const writes = reindex
    ? new Map(reordered.map((item, index) => [item.id, 1024 * (index + 1)]))
    : new Map([[moved.id, rank]]);
  if (localPreview) return updatePreview<Link>(uid, 'links', items => items.map(item =>
    writes.has(item.id) ? { ...item, sortOrder: writes.get(item.id)! } : item));
  await runTransaction(db!, async txn => {
    const snapshots = await Promise.all(affected.map(item => txn.get(doc(path(uid, 'links'), item.id))));
    for (const [index, snapshot] of snapshots.entries()) {
      const data = snapshot.data();
      if (!data || data.pinned !== affected[index].pinned || data.sortOrder !== affected[index].sortOrder) {
        throw new Error('排序已變更，請再試一次。');
      }
    }
    for (const [id, sortOrder] of writes) txn.update(doc(path(uid, 'links'), id), { sortOrder });
  });
}
