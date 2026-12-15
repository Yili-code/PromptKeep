import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Archive, Check, Folder, Layers, Link2, Menu, PanelLeftClose, Plus, Star, Pin, Activity, X } from 'lucide-react';
import { archiveCategory, saveCategory, watchCategories } from '../lib/resourceStore';
import { type Category, type Kind } from '../lib/library';

export function ResourceDialog({ title, close, busy, children }: {
  title: string; close: () => void; busy?: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => { element.close(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby={id} onCancel={event => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <header className="dialog-head"><h2 id={id}>{title}</h2>
      <button className="icon" aria-label="Close dialog" disabled={busy} onClick={close}><X size={20}/></button>
    </header>{children}
  </dialog>;
}

export function useCategories(uid: string, kind: Kind) {
  const [state, setState] = useState<{ uid: string; items: Category[]; error: string; loaded: boolean }>();
  useEffect(() => {
    if (!uid) return;
    return watchCategories(uid, kind, items => setState({ uid, items, error: '', loaded: true }),
      () => setState(previous => ({
        uid, items: previous?.uid === uid ? previous.items : [], error: 'Could not load categories. Check your connection.', loaded: false,
      })));
  }, [uid, kind]);
  return state?.uid === uid ? state : { items: [], error: '', loaded: false };
}

export function usePreference<T extends string>(name: string, fallback: T, valid: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(name) as T;
      return valid.includes(saved) ? saved : fallback;
    } catch { return fallback; }
  });
  return [value, (next: T) => {
    setValue(next);
    try { localStorage.setItem(name, next); } catch { /* Preference is optional. */ }
  }] as const;
}

export function CategorySelect({ categories, value, change, disabled }: {
  categories: Category[]; value: string; change: (value: string) => void; disabled?: boolean;
}) {
  return <label>Category<select className="category-select" value={value} onChange={event => change(event.target.value)} disabled={disabled}>
    <option value="">Uncategorized</option>
    {categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}
  </select></label>;
}

type Navigation = {
  kind: Kind; filter: string; categories: Category[]; counts: Record<string, number>;
  selectKind: (kind: Kind) => void; selectFilter: (filter: string) => void; manage: () => void;
};

function NavigationItems({ kind, filter, categories, counts, selectKind, selectFilter, manage }: Navigation) {
  const navItem = (id: string, label: string, Icon: typeof Folder, count?: number) =>
    <button key={id} className="resource-nav-item" aria-current={filter === id ? 'page' : undefined}
      onClick={() => selectFilter(id)} title={label}><Icon size={16}/><span>{label}</span>{count !== undefined && <small>{count}</small>}</button>;
  return <>
    <div className="resource-nav-main" aria-label="Resource type">
      <button aria-pressed={kind === 'prompts'} onClick={() => selectKind('prompts')}><Layers size={17}/>Prompt</button>
      <button aria-pressed={kind === 'links'} onClick={() => selectKind('links')}><Link2 size={17}/>Link</button>
    </div>
    <div className="resource-nav-secondary">
      {navItem('all', kind === 'prompts' ? 'All prompts' : 'All links', kind === 'prompts' ? Layers : Link2, counts.all)}
      {kind === 'links' && <>
        {navItem('favorite', 'Favorites', Star, counts.favorite)}
        {navItem('pinned', 'Pinned', Pin, counts.pinned)}
        {navItem('health', 'Link health', Activity)}
      </>}
    </div>
    <div className="resource-nav-heading"><span>Categories</span>
      <button className="icon" aria-label="Manage categories" title="Manage categories" onClick={manage}><Plus size={16}/></button>
    </div>
    <div className="resource-nav-categories">
      {navItem('uncategorized', 'Uncategorized', Archive, counts.uncategorized)}
      {categories.map(category => navItem(category.id, category.name, Folder, counts[category.id] ?? 0))}
    </div>
  </>;
}

export function ResourceNavigationToggle({ sidebarId, expanded, drawer, toggle, openDrawer }: {
  sidebarId: string; expanded: boolean; drawer: boolean; toggle: () => void; openDrawer: () => void;
}) {
  return <>
    <button className="resource-action resource-desktop-toggle" type="button" aria-label="Resource navigation" title="Resource navigation" aria-expanded={expanded}
      aria-controls={sidebarId} onClick={toggle}>
      {expanded ? <PanelLeftClose size={18}/> : <Menu size={18}/>}
    </button>
    <button className="resource-action resource-mobile-toggle" type="button" aria-label="Resource navigation" title="Resource navigation" aria-haspopup="dialog"
      aria-expanded={drawer} onClick={openDrawer}>
      <Menu size={18}/>
    </button>
  </>;
}

export function Sidebar({ sidebarId, expanded, drawer, closeDrawer, ...props }: Navigation & {
  sidebarId: string; expanded: boolean; drawer: boolean; closeDrawer: () => void;
}) {
  return <>
    <aside className="resource-sidebar" id={sidebarId} hidden={!expanded}>
      <nav aria-label="Resource navigation"><NavigationItems {...props}/></nav>
    </aside>
    {drawer && <ResourceDialog title="Resource navigation" close={closeDrawer}>
      <nav className="dialog-body" aria-label="Resource navigation"><NavigationItems {...props}
        selectKind={kind => { props.selectKind(kind); closeDrawer(); }}
        selectFilter={filter => { props.selectFilter(filter); closeDrawer(); }}
        manage={() => { closeDrawer(); props.manage(); }}/></nav>
    </ResourceDialog>}
  </>;
}

export function CategoriesDialog({ uid, kind, categories, counts, close, disabled }: {
  uid: string; kind: Kind; categories: Category[]; counts: Record<string, number>; close: () => void; disabled: boolean;
}) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<Category>();
  const [deleting, setDeleting] = useState<Category>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  async function act() {
    const trimmed = name.trim();
    if (!deleting && (!trimmed || trimmed.length > 60)) { setFeedback('Enter a category name between 1 and 60 characters.'); return; }
    if (!deleting && categories.some(category => category.id !== editing?.id &&
        category.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
      setFeedback('A category with this name already exists.'); return;
    }
    setBusy(true);
    setFeedback('');
    try {
      if (deleting) await archiveCategory(uid, kind, deleting.id);
      else await saveCategory(uid, kind, trimmed, editing);
      setFeedback(deleting ? 'Category deleted.' : 'Category saved.');
      setName('');
      setEditing(undefined);
      setDeleting(undefined);
    } catch { setFeedback('Could not update the category. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  return <ResourceDialog title={kind === 'links' ? 'Link categories' : 'Prompt categories'} close={close} busy={busy}>
    <form onSubmit={event => { event.preventDefault(); if (!busy && !disabled) void act(); }}>
      <div className="dialog-body">
        {deleting ? <p>Delete “{deleting.name}”? Its items will move to Uncategorized.</p> :
          <label>{editing ? 'Rename' : 'Add category'}<input autoFocus value={name} maxLength={60}
            onChange={event => setName(event.target.value)} disabled={busy || disabled}/></label>}
        {feedback && <p role="status" className="notice">{feedback}</p>}
        {!deleting && categories.length > 0 && <ul className="category-manager-list">{categories.map(category =>
          <li key={category.id}><span title={category.name}>{category.name}</span><small>{counts[category.id] ?? 0}</small>
            <button type="button" disabled={busy || disabled} onClick={() => { setEditing(category); setName(category.name); setFeedback(''); }}>Rename</button>
            <button type="button" disabled={busy || disabled} onClick={() => { setDeleting(category); setFeedback(''); }}>Delete</button>
          </li>)}</ul>}
      </div>
      <footer className="dialog-actions">
        {editing || deleting ? <button type="button" disabled={busy} onClick={() => {
          setEditing(undefined); setDeleting(undefined); setName(''); setFeedback('');
        }}>Cancel</button> : <button type="button" disabled={busy} onClick={close}>Close</button>}
        <button className={deleting ? 'destructive' : 'primary'} disabled={busy || disabled}
          type="submit"><Check size={16}/>{deleting ? 'Delete category' : editing ? 'Save name' : 'Add category'}</button>
      </footer>
    </form>
  </ResourceDialog>;
}
