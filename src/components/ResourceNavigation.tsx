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
      <button className="icon" aria-label="關閉視窗" disabled={busy} onClick={close}><X size={20}/></button>
    </header>{children}
  </dialog>;
}

export function useCategories(uid: string, kind: Kind) {
  const [state, setState] = useState<{ uid: string; items: Category[]; error: string; loaded: boolean }>();
  useEffect(() => {
    if (!uid) return;
    return watchCategories(uid, kind, items => setState({ uid, items, error: '', loaded: true }),
      () => setState(previous => ({
        uid, items: previous?.uid === uid ? previous.items : [], error: '無法載入分類，請確認連線。', loaded: false,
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
  return <label>分類<select value={value} onChange={event => change(event.target.value)} disabled={disabled}>
    <option value="">未分類</option>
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
    <div className="resource-nav-main" aria-label="資源類型">
      <button aria-pressed={kind === 'prompts'} onClick={() => selectKind('prompts')}><Layers size={17}/>指令</button>
      <button aria-pressed={kind === 'links'} onClick={() => selectKind('links')}><Link2 size={17}/>連結</button>
    </div>
    <div className="resource-nav-secondary">
      {navItem('all', kind === 'prompts' ? '所有指令' : '所有連結', kind === 'prompts' ? Layers : Link2, counts.all)}
      {kind === 'links' && <>
        {navItem('favorite', '收藏', Star, counts.favorite)}
        {navItem('pinned', '置頂', Pin, counts.pinned)}
        {navItem('health', '連結健康狀態', Activity)}
      </>}
    </div>
    <div className="resource-nav-heading"><span>分類</span>
      <button className="icon" aria-label="新增或管理分類" title="新增或管理分類" onClick={manage}><Plus size={16}/></button>
    </div>
    <div className="resource-nav-categories">
      {navItem('uncategorized', '未分類', Archive, counts.uncategorized)}
      {categories.map(category => navItem(category.id, category.name, Folder, counts[category.id] ?? 0))}
    </div>
  </>;
}

export function Sidebar(props: Navigation) {
  const [collapsed, setCollapsed] = usePreference('promptkeep-sidebar', 'open', ['open', 'closed'] as const);
  const [drawer, setDrawer] = useState(false);
  return <aside className={'resource-sidebar' + (collapsed === 'closed' ? ' sidebar-collapsed' : '')}>
    <button className="resource-desktop-toggle icon" aria-label={collapsed === 'closed' ? '展開導覽' : '收合導覽'}
      title={collapsed === 'closed' ? '展開導覽' : '收合導覽'} aria-expanded={collapsed === 'open'}
      onClick={() => setCollapsed(collapsed === 'open' ? 'closed' : 'open')}>
      {collapsed === 'open' ? <PanelLeftClose size={20}/> : <Menu size={20}/>}
    </button>
    <nav className="resource-desktop-nav" aria-label="資源導覽" hidden={collapsed === 'closed'}><NavigationItems {...props}/></nav>
    <button className="resource-mobile-toggle" aria-expanded={drawer} onClick={() => setDrawer(true)}>
      <Menu size={17}/>資源導覽
    </button>
    {drawer && <ResourceDialog title="資源導覽" close={() => setDrawer(false)}>
      <nav className="dialog-body" aria-label="資源導覽"><NavigationItems {...props}
        selectKind={kind => { props.selectKind(kind); setDrawer(false); }}
        selectFilter={filter => { props.selectFilter(filter); setDrawer(false); }}
        manage={() => { setDrawer(false); props.manage(); }}/></nav>
    </ResourceDialog>}
  </aside>;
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
    if (!deleting && (!trimmed || trimmed.length > 60)) { setFeedback('請輸入 1 至 60 字的分類名稱。'); return; }
    if (!deleting && categories.some(category => category.id !== editing?.id &&
        category.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
      setFeedback('已經有同名分類。'); return;
    }
    setBusy(true);
    setFeedback('');
    try {
      if (deleting) await archiveCategory(uid, kind, deleting.id);
      else await saveCategory(uid, kind, trimmed, editing);
      setFeedback(deleting ? '分類已刪除。' : '分類已儲存。');
      setName('');
      setEditing(undefined);
      setDeleting(undefined);
    } catch { setFeedback('無法更新分類，請確認連線後重試。'); }
    finally { setBusy(false); }
  }
  return <ResourceDialog title={kind === 'links' ? '管理連結分類' : '管理指令分類'} close={close} busy={busy}>
    <form onSubmit={event => { event.preventDefault(); if (!busy && !disabled) void act(); }}>
      <div className="dialog-body">
        {deleting ? <p>刪除「{deleting.name}」後，裡面的資源會移到未分類。</p> :
          <label>{editing ? '重新命名' : '新增分類'}<input autoFocus value={name} maxLength={60}
            onChange={event => setName(event.target.value)} disabled={busy || disabled}/></label>}
        {feedback && <p role="status" className="notice">{feedback}</p>}
        {!deleting && categories.length > 0 && <ul className="category-manager-list">{categories.map(category =>
          <li key={category.id}><span title={category.name}>{category.name}</span><small>{counts[category.id] ?? 0}</small>
            <button type="button" disabled={busy || disabled} onClick={() => { setEditing(category); setName(category.name); setFeedback(''); }}>改名</button>
            <button type="button" disabled={busy || disabled} onClick={() => { setDeleting(category); setFeedback(''); }}>刪除</button>
          </li>)}</ul>}
      </div>
      <footer className="dialog-actions">
        {editing || deleting ? <button type="button" disabled={busy} onClick={() => {
          setEditing(undefined); setDeleting(undefined); setName(''); setFeedback('');
        }}>取消</button> : <button type="button" disabled={busy} onClick={close}>關閉</button>}
        <button className={deleting ? 'destructive' : 'primary'} disabled={busy || disabled}
          type="submit"><Check size={16}/>{deleting ? '刪除分類' : editing ? '儲存名稱' : '新增分類'}</button>
      </footer>
    </form>
  </ResourceDialog>;
}
