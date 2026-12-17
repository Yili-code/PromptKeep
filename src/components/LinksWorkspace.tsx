import { useEffect, useRef, useState } from 'react';
import {
  Check, Clipboard, ExternalLink, LayoutGrid,
  Link2, List, LoaderCircle, Pencil, Pin, Plus, RotateCw, Search, Star, Trash2,
} from 'lucide-react';
import { CategorySelect, ResourceDialog, usePreference } from './ResourceNavigation';
import { categoryOf, classifyHealth, healthLabel, matchesSearch, normalizeUrl, sortLinks, unverifiedLinkReason, type Category, type Health, type Link } from '../lib/library';
import { checkLink, getSiteInfo } from '../lib/siteInfo';
import { aiModel } from '../lib/firebase';
import { recordOpen, removeLink, saveHealth, saveLink, setLinkFlag, watchLinks } from '../lib/resourceStore';

const failureText = 'Check your connection and try again.';
const timeLabel = (time: number) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(time);
type LinkDetails = { title: string; notes: string; favicon: string };
const isSocialPost = (url: string) => /^https?:\/\/(?:www\.)?(?:threads\.(?:com|net)\/(?:@[^/]+\/post|share)|instagram\.com\/(?:p|reel|tv|share))\//i.test(url);

export function useLinks(uid: string) {
  const [state, setState] = useState<{ uid: string; items: Link[]; error: string }>();
  useEffect(() => {
    if (!uid) return;
    return watchLinks(uid, items => setState({ uid, items, error: '' }),
      () => setState(previous => ({ uid, items: previous?.uid === uid ? previous.items : [], error: 'Could not load links. Check your connection.' })));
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
  const [info, setInfo] = useState<{ url: string; details: LinkDetails }>();
  const [pastedInput, setPastedInput] = useState<string>();
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const touchedTitle = useRef(!!item);
  const touchedNotes = useRef(!!item);
  const lookup = useRef<{ url: string; promise: Promise<LinkDetails | undefined> }>(null);
  let url = '';
  try { url = normalizeUrl(input); } catch { /* Validate on submit. */ }
  const lookupUrl = url && item?.url !== url ? url : '';
  const social = isSocialPost(url);
  const useAI = (!!aiModel || social) && !item && input === pastedInput;
  useEffect(() => {
    if (!lookupUrl || !online) return;
    const cancel = new AbortController();
    let timer = 0;
    const promise = new Promise<LinkDetails | undefined>(resolve => {
      cancel.signal.addEventListener('abort', () => resolve(undefined), { once: true });
      timer = window.setTimeout(() => {
        setLooking(true);
        const metadata = social ? undefined : getSiteInfo(lookupUrl, AbortSignal.any([cancel.signal, AbortSignal.timeout(4500)]))
          .catch(() => undefined);
        const suggestion = useAI ? import('../lib/linkSuggestion').then(module => {
          if (!cancel.signal.aborted) return module.suggestLink(lookupUrl, social, cancel.signal);
        }).catch(() => undefined) : undefined;
        void Promise.all([metadata, suggestion])
          .then(([site, generated]) => {
            const result = { title: generated?.title ?? site?.title ?? '', notes: generated?.notes ?? '', favicon: site?.favicon ?? '' };
            if (!cancel.signal.aborted) setInfo({ url: lookupUrl, details: result });
            resolve(result);
          })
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
  }, [lookupUrl, online, useAI, social]);
  const details = info?.url === url ? info.details : undefined;
  const resolvedTitle = touchedTitle.current ? title : details?.title ?? '';
  const resolvedNotes = touchedNotes.current ? notes : details?.notes ?? '';
  const duplicate = url && items.some(link => link.id !== item?.id && link.url === url);
  async function submit() {
    try {
      const normalized = normalizeUrl(input);
      setBusy(true);
      setError('');
      const metadata = lookup.current?.url === normalized ? await lookup.current.promise : details;
      const name = touchedTitle.current ? title : (metadata?.title ?? '');
      await saveLink(uid, {
        url: normalized, title: name.trim() || (social ? '' : new URL(normalized).hostname),
        notes: (touchedNotes.current ? notes : metadata?.notes ?? '').trim(),
        categoryId: categoryOf(category, categories)?.id ?? null,
        favicon: item?.url === normalized ? item.favicon : metadata?.favicon ?? '',
      }, item);
      saved();
    } catch (failure) {
      setError(failure instanceof Error && !('code' in failure) ? failure.message : failureText);
    } finally { setBusy(false); }
  }
  return <ResourceDialog title={item ? 'Edit link' : 'New link'} busy={busy} close={close}>
    <form onSubmit={event => { event.preventDefault(); if (!busy && online) void submit(); }}>
      <div className="dialog-body">
        <label>URL<input autoFocus inputMode="url" autoComplete="off" spellCheck={false} required maxLength={4096}
          value={input} placeholder="e.g. github.com" onChange={event => {
            setPastedInput(undefined);
            setInput(event.target.value);
          }}
          onPaste={event => {
            if (item) return;
            const { value, selectionStart, selectionEnd } = event.currentTarget;
            const pasted = event.clipboardData.getData('text').trim();
            if (!pasted) return;
            const next = value.slice(0, selectionStart ?? 0) + pasted + value.slice(selectionEnd ?? value.length);
            if (next.length > 4096) return;
            try { normalizeUrl(next); } catch { return; }
            event.preventDefault();
            setPastedInput(next);
            setInput(next);
          }} disabled={busy}/></label>
        {aiModel && !item && <p className="hint">Pasted public URLs are sent to Gemini to draft a name and notes.</p>}
        {duplicate && <p className="notice" role="status">This URL is already saved. You can still add it again.</p>}
        <label>Name<input value={resolvedTitle} placeholder={social ? 'Optional' : url ? new URL(url).hostname : 'Defaults to the domain name'}
          onChange={event => { touchedTitle.current = true; setTitle(event.target.value); }} maxLength={160} disabled={busy}/></label>
        {looking && <p role="status" className="hint">{useAI ? 'Reading the page and drafting link details…' : 'Fetching site details…'}</p>}
        {useAI && details && !details.notes && !looking && <p role="status" className="hint">AI suggestions are unavailable for this link. You can fill in the fields manually.</p>}
        <label>Notes<textarea value={resolvedNotes} onChange={event => { touchedNotes.current = true; setNotes(event.target.value); }}
          maxLength={4000} rows={4} disabled={busy}/></label>
        <CategorySelect categories={categories} value={category} change={setCategory} disabled={busy}/>
        {error && <p role="alert" className="dialog-error">{error}</p>}
      </div>
      <footer className="dialog-actions"><button type="button" onClick={close} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy || !online} type="submit"><Check size={16}/>{busy ? 'Saving…' : 'Save link'}</button>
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
  const [query, setQuery] = useState('');
  const [health, setHealth] = useState<Health | 'all'>('all');
  const [editor, setEditor] = useState<Link | 'new'>();
  const [deleting, setDeleting] = useState<Link>();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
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
  const shown = sortLinks(matching, 'newest');
  const title = filter === 'health' ? 'Link health' : filter === 'favorite' ? 'Favorite links' :
    filter === 'pinned' ? 'Pinned links' : filter === 'uncategorized' ? 'Uncategorized links' :
      categoryOf(filter, categories)?.name ?? 'My links';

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
      if (failures) setError(`${failures} checks could not sync. Try checking again.`);
      setMessage(controller.signal.aborted ? `Check stopped (${done} of ${targets.length})` : `Checked ${done} ${done === 1 ? 'link' : 'links'}`);
    } finally {
      cancellation.current = null;
      setProgress(undefined);
    }
  }

  function opened(link: Link) {
    if (online) void recordOpen(uid, link.id).catch(() => setError('Link opened, but the usage count could not sync.'));
  }

  return <main className="workspace links-workspace">
    <div className="page-heading"><div><h1>{title}</h1>
      <p className="subtitle">{filter === 'health' ? 'Results show the last check. Open a link to verify it yourself.' : 'Save and find the links you use most.'}</p>
    </div><button className="primary resource-action" aria-label="New link" title="New link" disabled={!online || !loaded || !categoriesReady || !!loadError || busy} onClick={() => { setMessage(''); setEditor('new'); }}><Plus size={18}/></button></div>
    <div className="resource-toolbar">
      <label className="resource-search"><Search size={17}/><input aria-label="Search links" placeholder="Search"
        value={query} onChange={event => setQuery(event.target.value)}/></label>
      <div className="link-view-switch" aria-label="Link view">
        <button className="icon" aria-label="Card view" title="Card view" aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={18}/></button>
        <button className="icon" aria-label="List view" title="List view" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={19}/></button>
      </div>
    </div>
    {filter === 'health' && <div className="health-toolbar">
      <select aria-label="Filter by link health" value={health} onChange={event => setHealth(event.target.value as typeof health)}>
        <option value="all">All statuses</option>
        {Object.entries(healthLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <button disabled={!online || !!progress || !shown.length} onClick={() => void check(shown)}><RotateCw size={16}/>Check visible links</button>
      {progress && <button onClick={() => cancellation.current?.abort()}>Stop checking</button>}
    </div>}
    {progress && <p role="status" className="notice">Checking links ({progress.done} of {progress.total})</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {(error || loadError) && <p className="dialog-error" role="alert">{error || loadError}</p>}
    {!loaded ? <div className="empty"><LoaderCircle className="spin"/><p>Loading links…</p></div> :
      !shown.length ? <div className="empty"><span className="empty-symbol"><Link2 size={28}/></span>
        <h2>{loadError ? 'Could not load links' : query.trim() ? 'No matching links' : items.length ? 'No links here yet' : 'Save your first link'}</h2>
        {!items.length && !loadError && <p>Paste a URL to add it to your library.</p>}
      </div> : <ul className={'link-collection link-' + view}>{shown.map(item => {
        const category = categoryOf(item.categoryId, categories);
        const httpStatus = /^HTTP (\d{3})\b/.exec(item.healthReason);
        const reason = httpStatus ? classifyHealth(Number(httpStatus[1])).healthReason
          : item.health === 'unknown' ? unverifiedLinkReason : healthLabel[item.health];
        return <li key={item.id} className="link-entry">
          <a className="link-target" href={item.url} target="_blank" rel="noopener noreferrer" onClick={() => opened(item)}
            onAuxClick={event => { if (event.button === 1) opened(item); }}>
            <SiteIcon key={item.favicon} favicon={item.favicon}/><span className="link-text">
              <strong title={item.title}>{item.title || 'Untitled link'}</strong><span title={[item.url, `Opened ${item.openCount} ${item.openCount === 1 ? 'time' : 'times'} in PromptKeep`, item.lastOpenedAt ? timeLabel(item.lastOpenedAt) : ''].filter(Boolean).join('\n')}>{new URL(item.url).hostname}</span>
            </span><ExternalLink size={15}/>
          </a>
          {item.notes && <details className="link-notes"><summary title={item.notes}>{item.notes}</summary><p>{item.notes}</p></details>}
          <div className="link-metadata">
            <span className="ellipsis" title={category?.name ?? 'Uncategorized'}>{category?.name ?? 'Uncategorized'}</span>
            <span className={'link-health health-' + item.health} title={[reason, item.lastCheckedAt ? timeLabel(item.lastCheckedAt) : ''].filter(Boolean).join(' · ')}>{healthLabel[item.health]}</span>
          </div>
          {filter === 'health' && <p className="hint health-detail">{reason}
            {item.lastCheckedAt && <> · <time dateTime={new Date(item.lastCheckedAt).toISOString()}>{timeLabel(item.lastCheckedAt)}</time></>}
          </p>}
          <div className="link-actions">
            <button className="icon" aria-label="Favorite" aria-pressed={item.favorite} title={item.favorite ? 'Remove favorite' : 'Favorite'} disabled={!online || busy}
              onClick={() => void act(() => setLinkFlag(uid, item, 'favorite'))}><Star size={17} fill={item.favorite ? 'currentColor' : 'none'}/></button>
            <button className="icon" aria-label="Pin" aria-pressed={item.pinned} title={item.pinned ? 'Unpin' : 'Pin'} disabled={!online || busy}
              onClick={() => void act(() => setLinkFlag(uid, item, 'pinned'))}><Pin size={17} fill={item.pinned ? 'currentColor' : 'none'}/></button>
            <button className="icon" aria-label="Copy URL" title="Copy URL" disabled={busy}
              onClick={() => void act(() => navigator.clipboard.writeText(item.url), 'URL copied')}><Clipboard size={17}/></button>
            <button className="icon" aria-label="Edit link" title="Edit link" disabled={!online || !categoriesReady || busy}
              onClick={() => setEditor(item)}><Pencil size={17}/></button>
            <button className="icon" aria-label="Check link" title="Check link" disabled={!online || !!progress}
              onClick={() => void check([item])}><RotateCw size={17}/></button>
            <button className="icon" aria-label="Delete link" title="Delete link" disabled={!online || busy}
              onClick={() => { setError(''); setDeleting(item); }}><Trash2 size={17}/></button>
          </div>
        </li>;
      })}</ul>}
    {editor && <LinkEditor item={editor === 'new' ? undefined : editor} items={items} uid={uid} categories={categories} online={online}
      defaultCategory={categoryOf(filter, categories)?.id} close={() => setEditor(undefined)}
      saved={() => { setEditor(undefined); setMessage('Link saved'); }}/>}
    {deleting && <ResourceDialog title="Delete link permanently?" close={() => setDeleting(undefined)} busy={busy}>
      <div className="dialog-body"><p>“{deleting.title}” and its usage history will be permanently deleted.</p>
        {error && <p role="alert" className="dialog-error">{error}</p>}
      </div><footer className="dialog-actions"><button onClick={() => setDeleting(undefined)} disabled={busy}>Cancel</button>
        <button className="destructive" disabled={busy || !online} onClick={() => void act(async () => {
          await removeLink(uid, deleting.id); setDeleting(undefined);
        }, 'Link deleted')}>Delete permanently</button></footer>
    </ResourceDialog>}
  </main>;
}
