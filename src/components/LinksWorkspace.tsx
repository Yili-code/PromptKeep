import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Check, Clipboard, ExternalLink, GripVertical, LayoutGrid,
  Link2, List, LoaderCircle, Pencil, Pin, Plus, RotateCw, Search, Star, Trash2,
} from 'lucide-react';
import { CategorySelect, ResourceDialog, usePreference } from './ResourceNavigation';
import { categoryOf, healthLabel, matchesSearch, normalizeUrl, sortLinks, type Category, type Health, type Link, type LinkSort } from '../lib/library';
import { checkLink, getSiteInfo } from '../lib/siteInfo';
import { recordOpen, removeLink, reorderLinks, saveHealth, saveLink, setLinkFlag, watchLinks } from '../lib/resourceStore';

const sorts: Record<LinkSort, string> = {
  newest: '最新新增', oldest: '最早新增', recent: '最近開啟', frequent: '最常開啟', manual: '手動排序', name: '名稱',
};
const failureText = '操作失敗，請確認連線後重試。';
const timeLabel = (time: number) => new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' }).format(time);

export function useLinks(uid: string) {
  const [state, setState] = useState<{ uid: string; items: Link[]; error: string }>();
  useEffect(() => {
    if (!uid) return;
    return watchLinks(uid, items => setState({ uid, items, error: '' }),
      () => setState(previous => ({ uid, items: previous?.uid === uid ? previous.items : [], error: '無法載入連結，請確認連線。' })));
  }, [uid]);
  return state?.uid === uid ? { ...state, loaded: true } : { items: [], error: '', loaded: false };
}

function LinkEditor({ item, items, categories, uid, close, saved, online, defaultCategory }: {
  item?: Link; items: Link[]; categories: Category[]; uid: string;
  close: () => void; saved: () => void; online: boolean; defaultCategory?: string;
}) {
  const [input, setInput] = useState(item?.url ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [category, setCategory] = useState(item ? categoryOf(item.categoryId, categories)?.id ?? '' : defaultCategory ?? '');
  const [info, setInfo] = useState<{ url: string; favicon: string; title: string }>();
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const touchedTitle = useRef(!!item);
  const lookup = useRef<{ url: string; promise: Promise<{ title: string; favicon: string } | undefined> }>(null);
  let url = '';
  try { url = normalizeUrl(input); } catch { /* Validate on submit. */ }
  const lookupUrl = url && item?.url !== url ? url : '';
  useEffect(() => {
    if (!lookupUrl || !online) return;
    const cancel = new AbortController();
    let timer = 0;
    const promise = new Promise<{ title: string; favicon: string } | undefined>(resolve => {
      cancel.signal.addEventListener('abort', () => resolve(undefined), { once: true });
      timer = window.setTimeout(() => {
        setLooking(true);
        void getSiteInfo(lookupUrl, AbortSignal.any([cancel.signal, AbortSignal.timeout(4500)]))
          .then(result => {
            if (!cancel.signal.aborted) setInfo({ url: lookupUrl, ...result });
            resolve(result);
          }, () => resolve(undefined))
          .finally(() => { if (!cancel.signal.aborted) setLooking(false); });
      }, 450);
    });
    lookup.current = { url: lookupUrl, promise };
    return () => {
      window.clearTimeout(timer);
      cancel.abort();
      lookup.current = null;
      setLooking(false);
    };
  }, [lookupUrl, online]);
  const metadataTitle = info?.url === url ? info.title : '';
  const resolvedTitle = touchedTitle.current ? title : metadataTitle;
  const duplicate = url && items.some(link => link.id !== item?.id && link.url === url);
  async function submit() {
    try {
      const normalized = normalizeUrl(input);
      setBusy(true);
      setError('');
      const metadata = info?.url === normalized ? info :
        lookup.current?.url === normalized ? await lookup.current.promise : undefined;
      const name = touchedTitle.current ? title : (metadata?.title ?? '');
      await saveLink(uid, {
        url: normalized, title: name.trim() || new URL(normalized).hostname, notes: notes.trim(),
        categoryId: categoryOf(category, categories)?.id ?? null,
        favicon: item?.url === normalized ? item.favicon : metadata?.favicon ?? '',
      }, item);
      saved();
    } catch (failure) {
      setError(failure instanceof Error && !('code' in failure) ? failure.message : failureText);
    } finally { setBusy(false); }
  }
  return <ResourceDialog title={item ? '編輯連結' : '新增連結'} busy={busy} close={close}>
    <form onSubmit={event => { event.preventDefault(); if (!busy && online) void submit(); }}>
      <div className="dialog-body">
        <label>網址<input autoFocus inputMode="url" autoComplete="off" spellCheck={false} required maxLength={4096}
          value={input} placeholder="例如 github.com" onChange={event => setInput(event.target.value)} disabled={busy}/></label>
        {duplicate && <p className="notice" role="status">這個網址已經存在，仍可另外儲存。</p>}
        <label>名稱<input value={resolvedTitle} placeholder={url ? new URL(url).hostname : '預設使用網域名稱'}
          onChange={event => { touchedTitle.current = true; setTitle(event.target.value); }} maxLength={160} disabled={busy}/></label>
        {looking && <p role="status" className="hint">正在讀取網站資訊，失敗時仍可儲存。</p>}
        <label>備註<textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={4000} rows={4} disabled={busy}/></label>
        <CategorySelect categories={categories} value={category} change={setCategory} disabled={busy}/>
        {error && <p role="alert" className="dialog-error">{error}</p>}
      </div>
      <footer className="dialog-actions"><button type="button" onClick={close} disabled={busy}>取消</button>
        <button className="primary" disabled={busy || !online} type="submit"><Check size={16}/>{busy ? '儲存中' : '儲存連結'}</button>
      </footer>
    </form>
  </ResourceDialog>;
}

function SiteIcon({ favicon }: { favicon: string }) {
  const [failed, setFailed] = useState(false);
  return <span className="link-site-icon">{favicon && !failed ?
    <img src={favicon} alt="" width={20} height={20} onError={() => setFailed(true)}/> : <Link2 size={19}/>}</span>;
}

export default function LinksWorkspace({ uid, items, loaded, loadError, filter, categories, categoriesReady, online }: {
  uid: string; items: Link[]; loaded: boolean; loadError: string; filter: string; categories: Category[]; categoriesReady: boolean; online: boolean;
}) {
  const [view, setView] = usePreference('promptkeep-link-view', 'cards', ['cards', 'list'] as const);
  const [sort, setSort] = usePreference<LinkSort>('promptkeep-link-sort', 'newest', Object.keys(sorts) as LinkSort[]);
  const [query, setQuery] = useState('');
  const [health, setHealth] = useState<Health | 'all'>('all');
  const [editor, setEditor] = useState<Link | 'new'>();
  const [deleting, setDeleting] = useState<Link>();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const drag = useRef<{ item: Link; x: number; y: number }>(null);
  const cancellation = useRef<AbortController>(null);
  useEffect(() => () => cancellation.current?.abort(), []);

  const matching = items.filter(item => {
    const category = categoryOf(item.categoryId, categories);
    const inFilter = filter === 'all' || filter === 'health' ||
      (filter === 'favorite' && item.favorite) || (filter === 'pinned' && item.pinned) ||
      (filter === 'uncategorized' && !category) || filter === category?.id;
    return inFilter && (filter !== 'health' || health === 'all' || health === item.health) &&
      (!query.trim() || matchesSearch(query, item.title, item.url, item.notes, category?.name));
  });
  const shown = sortLinks(matching, sort);
  const canReorder = sort === 'manual' && filter === 'all' && !query.trim() && online && !busy;
  const title = filter === 'health' ? '連結健康狀態' : filter === 'favorite' ? '收藏連結' :
    filter === 'pinned' ? '置頂連結' : filter === 'uncategorized' ? '未分類連結' :
      categoryOf(filter, categories)?.name ?? '我的連結';

  async function act(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try { await action(); if (success) setMessage(success); }
    catch (failure) { setError(failure instanceof Error && !('code' in failure) ? failure.message : failureText); }
    finally { setBusy(false); }
  }

  async function check(targets: Link[]) {
    if (cancellation.current || !targets.length) return;
    const controller = new AbortController();
    cancellation.current = controller;
    let next = 0;
    let done = 0;
    let failures = 0;
    setError('');
    setMessage('');
    setProgress({ done, total: targets.length });
    try {
      await Promise.all(Array.from({ length: Math.min(3, targets.length) }, async () => {
        while (!controller.signal.aborted && next < targets.length) {
          const item = targets[next++];
          const result = await checkLink(item.url, AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]));
          if (controller.signal.aborted) break;
          try { await saveHealth(uid, item, result); } catch { failures++; }
          setProgress({ done: ++done, total: targets.length });
        }
      }));
      if (failures) setError(`${failures} 筆檢查結果未能同步，請重新檢查。`);
      setMessage(controller.signal.aborted ? `已停止檢查（${done} / ${targets.length}）` : `已檢查 ${done} 筆連結`);
    } finally {
      cancellation.current = null;
      setProgress(undefined);
    }
  }

  function move(from: Link, to: Link) {
    if (!canReorder || from.pinned !== to.pinned) return;
    const group = shown.filter(item => item.pinned === from.pinned);
    const source = group.findIndex(item => item.id === from.id);
    const target = group.findIndex(item => item.id === to.id);
    if (source >= 0 && target >= 0 && source !== target) {
      void act(() => reorderLinks(uid, group, source, target), '排序已更新');
    }
  }

  function opened(link: Link) {
    if (online) void recordOpen(uid, link.id).catch(() => setError('已開啟連結，使用紀錄未能同步。'));
  }

  return <main className="workspace links-workspace">
    <div className="page-heading"><div><h1>{title} <span>{shown.length}</span></h1>
      <p className="subtitle">{filter === 'health' ? '檢查結果是上次驗證時的狀態。無法確認時，可直接開啟網站。' : '整理、搜尋並開啟常用的網路資源。'}</p>
    </div><button className="primary" disabled={!online || !loaded || !categoriesReady || !!loadError || busy} onClick={() => { setMessage(''); setEditor('new'); }}><Plus size={18}/>新增連結</button></div>
    <div className="resource-toolbar">
      <label className="resource-search"><Search size={17}/><input aria-label="搜尋連結" placeholder="搜尋名稱、網址、備註或分類"
        value={query} onChange={event => setQuery(event.target.value)}/></label>
      <select aria-label="連結排序" value={sort} onChange={event => setSort(event.target.value as LinkSort)}>
        {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <div className="link-view-switch" aria-label="連結顯示模式">
        <button className="icon" aria-label="卡片檢視" title="卡片檢視" aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={18}/></button>
        <button className="icon" aria-label="清單檢視" title="清單檢視" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={19}/></button>
      </div>
    </div>
    {filter === 'health' && <div className="health-toolbar">
      <select aria-label="健康狀態篩選" value={health} onChange={event => setHealth(event.target.value as typeof health)}>
        <option value="all">所有健康狀態</option>
        {Object.entries(healthLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <button disabled={!online || !!progress || !shown.length} onClick={() => void check(shown)}><RotateCw size={16}/>檢查目前清單</button>
      {progress && <button onClick={() => cancellation.current?.abort()}>停止檢查</button>}
    </div>}
    {sort === 'manual' && <p className="hint reorder-hint">{canReorder ? '拖曳把手或用箭頭調整順序。置頂與一般連結分開排序。' : '請清除搜尋並回到所有連結，再調整手動順序。'}</p>}
    {progress && <p role="status" className="notice">正在檢查 {progress.done} / {progress.total} 筆連結</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {(error || loadError) && <p className="dialog-error" role="alert">{error || loadError}</p>}
    {!loaded ? <div className="empty"><LoaderCircle className="spin"/><p>正在載入連結…</p></div> :
      !shown.length ? <div className="empty"><span className="empty-symbol"><Link2 size={28}/></span>
        <h2>{loadError ? '暫時無法載入連結' : query.trim() ? '找不到符合的連結' : items.length ? '這裡還沒有連結' : '儲存第一個連結'}</h2>
        {!items.length && !loadError && <p>貼上網址，即可儲存到你的連結庫。</p>}
      </div> : <ul className={'link-collection link-' + view}>{shown.map((item, index) => {
        const category = categoryOf(item.categoryId, categories);
        const previous = shown[index - 1];
        const next = shown[index + 1];
        return <li key={item.id} className="link-entry" data-link-id={item.id}>
          <a className="link-target" href={item.url} target="_blank" rel="noopener noreferrer" onClick={() => opened(item)}
            onAuxClick={event => { if (event.button === 1) opened(item); }}>
            <SiteIcon key={item.favicon} favicon={item.favicon}/><span className="link-text">
              <strong title={item.title}>{item.title}</strong><span title={[item.url, `透過 PromptKeep 開啟 ${item.openCount} 次`, item.lastOpenedAt ? timeLabel(item.lastOpenedAt) : ''].filter(Boolean).join('\n')}>{new URL(item.url).hostname}</span>
            </span><ExternalLink size={15}/>
          </a>
          {item.notes && <details className="link-notes"><summary title={item.notes}>{item.notes}</summary><p>{item.notes}</p></details>}
          <div className="link-metadata">
            <span className="ellipsis" title={category?.name ?? '未分類'}>{category?.name ?? '未分類'}</span>
            <span className={'link-health health-' + item.health} title={[item.healthReason || healthLabel[item.health], item.lastCheckedAt ? timeLabel(item.lastCheckedAt) : ''].filter(Boolean).join(' · ')}>{healthLabel[item.health]}</span>
          </div>
          {filter === 'health' && <p className="hint health-detail">{item.healthReason || '這筆連結尚未檢查。'}
            {item.lastCheckedAt && <> · <time dateTime={new Date(item.lastCheckedAt).toISOString()}>{timeLabel(item.lastCheckedAt)}</time></>}
          </p>}
          <div className="link-actions">
            <button className="icon" aria-label="收藏" aria-pressed={item.favorite} title={item.favorite ? '取消收藏' : '收藏'} disabled={!online || busy}
              onClick={() => void act(() => setLinkFlag(uid, item, 'favorite'))}><Star size={17} fill={item.favorite ? 'currentColor' : 'none'}/></button>
            <button className="icon" aria-label="置頂" aria-pressed={item.pinned} title={item.pinned ? '取消置頂' : '置頂'} disabled={!online || busy}
              onClick={() => void act(() => setLinkFlag(uid, item, 'pinned'))}><Pin size={17} fill={item.pinned ? 'currentColor' : 'none'}/></button>
            <button className="icon" aria-label="複製網址" title="複製網址" disabled={busy}
              onClick={() => void act(() => navigator.clipboard.writeText(item.url), '已複製網址')}><Clipboard size={17}/></button>
            <button className="icon" aria-label="編輯連結" title="編輯連結" disabled={!online || !categoriesReady || busy}
              onClick={() => setEditor(item)}><Pencil size={17}/></button>
            <button className="icon" aria-label="檢查連結" title="檢查連結" disabled={!online || !!progress}
              onClick={() => void check([item])}><RotateCw size={17}/></button>
            <button className="icon" aria-label="刪除連結" title="刪除連結" disabled={!online || busy}
              onClick={() => { setError(''); setDeleting(item); }}><Trash2 size={17}/></button>
            {canReorder && <div className="link-order">
              <span className="drag-handle" title="拖曳排序" onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                drag.current = { item, x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }} onPointerUp={event => {
                const start = drag.current;
                drag.current = null;
                if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
                const targetId = document.elementFromPoint(event.clientX, event.clientY)
                  ?.closest<HTMLElement>('[data-link-id]')?.dataset.linkId;
                const target = shown.find(link => link.id === targetId);
                if (target) move(start.item, target);
              }} onPointerCancel={() => { drag.current = null; }}><GripVertical size={17}/></span>
              <button className="icon" aria-label="上移" title="上移" disabled={!previous || previous.pinned !== item.pinned}
                onClick={() => move(item, previous)}><ArrowUp size={17}/></button>
              <button className="icon" aria-label="下移" title="下移" disabled={!next || next.pinned !== item.pinned}
                onClick={() => move(item, next)}><ArrowDown size={17}/></button>
            </div>}
          </div>
        </li>;
      })}</ul>}
    {editor && <LinkEditor item={editor === 'new' ? undefined : editor} items={items} uid={uid} categories={categories} online={online}
      defaultCategory={categoryOf(filter, categories)?.id} close={() => setEditor(undefined)}
      saved={() => { setEditor(undefined); setMessage('連結已儲存'); }}/>}
    {deleting && <ResourceDialog title="永久刪除連結？" close={() => setDeleting(undefined)} busy={busy}>
      <div className="dialog-body"><p>「{deleting.title}」及其使用紀錄將永久刪除。</p>
        {error && <p role="alert" className="dialog-error">{error}</p>}
      </div><footer className="dialog-actions"><button onClick={() => setDeleting(undefined)} disabled={busy}>取消</button>
        <button className="destructive" disabled={busy || !online} onClick={() => void act(async () => {
          await removeLink(uid, deleting.id); setDeleting(undefined);
        }, '連結已刪除')}>永久刪除</button></footer>
    </ResourceDialog>}
  </main>;
}
