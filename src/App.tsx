import {useEffect,useRef,useState,createContext,useContext,useId,type ReactNode} from 'react';
import {onAuthStateChanged,getRedirectResult,GoogleAuthProvider,signInWithPopup,signInWithRedirect,signOut,type User} from 'firebase/auth';
import {collection,onSnapshot,Timestamp} from 'firebase/firestore';
import {Copy,Plus,LogOut,ClipboardPaste,X,Layers,Check,WifiOff,LoaderCircle} from 'lucide-react';
import {registerSW} from 'virtual:pwa-register';
import {auth,db,configured,persistenceReady,usingEmulators} from './lib/firebase';
import {createPrompt,editPrompt,overwritePrompt,recordUse,removePrompt} from './lib/prompts';
import {extractParams,renderPrompt,validate,MAX_DESCRIPTION_CHARS} from './lib/template';
import {sortPrompts} from './lib/sort';
import {copyAndRecord} from './lib/clipboard';
import {connectAuthEvents} from './lib/authSync';
import type {Prompt} from './types/prompt';
import PromptList from './components/PromptList';
import LinksWorkspace,{useLinks} from './components/LinksWorkspace';
import {CategoriesDialog,CategorySelect,ResourceNavigationToggle,Sidebar,useCategories,usePreference} from './components/ResourceNavigation';
import {categoryOf,matchesSearch,type Category,type Kind} from './lib/library';
import {localPreview,watchPreview,type PreviewPrompt} from './lib/previewStore';
import {Search} from 'lucide-react';

const previewUser = {uid:'local-review',displayName:'Local preview',email:null};
const previewTimestamp=(value:number|null)=>value===null?null:Timestamp.fromMillis(value);


type Modal={kind:'editor';prompt?:Prompt}|{kind:'params'|'overwrite'|'delete';prompt:Prompt};
const errorText=(e:unknown)=>{const code=(e as {code?:string})?.code;return code==='auth/popup-closed-by-user'?'Sign-in canceled. Try again.':code==='auth/popup-blocked'?'Your browser blocked the sign-in window. Allow pop-ups and try again.':code==='permission-denied'?'Access denied. Sign in again or check the security rules.':code==='auth/unauthorized-domain'?'This domain is not authorized by Firebase.':'Check your connection and try again.';};

const ErrorContext=createContext('');

function Dialog({title,children,onClose,busy=false,variant='default'}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean;variant?:'default'|'editor'}){
 const titleId=useId();const dialogError=useContext(ErrorContext);const ref=useRef<HTMLDialogElement>(null);const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{const d=ref.current!;const previous=document.activeElement as HTMLElement|null;d.showModal();return()=>{d.close();previous?.focus();};},[]);
 return <dialog ref={ref} className={variant==='editor'?'dialog-editor':undefined} onCancel={e=>{e.preventDefault();if(!busy)close.current();}} aria-labelledby={titleId}><header className="dialog-head"><h2 id={titleId}>{title}</h2><button className="icon" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={20}/></button></header>{dialogError&&<p role="alert" className="dialog-error">{dialogError}</p>}{children}</dialog>;
}

export function Editor({prompt,save,close,busy,categories,defaultCategory}:{prompt?:Prompt;save:(title:string,content:string,description:string,categoryId?:string|null)=>Promise<void>;close:()=>void;busy:boolean;categories?:Category[];defaultCategory?:string}){
 const [category,setCategory]=useState(prompt ? categoryOf(prompt.categoryId,categories??[])?.id??'' : defaultCategory??'');
 const [title,setTitle]=useState(prompt?.title??'');const [description,setDescription]=useState(prompt?.description??'');const [content,setContent]=useState(prompt?.content??'');const [message,setMessage]=useState('');
 const dirty=title!==(prompt?.title??'')||description!==(prompt?.description??'')||content!==(prompt?.content??'');
 useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[dirty]);
 const leave=()=>{if(!dirty||window.confirm('Discard unsaved changes?'))close();};
 async function paste(){try{const text=await navigator.clipboard.readText();if(!text.trim()){setMessage('The clipboard contains no prompt text.');return;}if(content&&text!==content&&!window.confirm('Replace the unsaved prompt text with the clipboard contents?'))return;setContent(text);setMessage('Pasted. Save to sync your changes.');}catch{setMessage('Could not read the clipboard. Paste directly into the prompt field.');}}
 const params=extractParams(content);
 return <Dialog variant="editor" title={prompt?'Edit prompt':'New prompt'} onClose={leave} busy={busy}><form onSubmit={async e=>{e.preventDefault();const invalid=validate(title,content,description);if(invalid){setMessage(invalid);return;}await save(title,content,description,categories?categoryOf(category,categories)?.id??null:undefined);}}><div className="dialog-body"><label>Title<input autoFocus value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Video study tutor" disabled={busy}/></label><p className="hint">The title is excluded from copied text.</p><label htmlFor="description">Description <span className="optional-label">Optional</span><textarea id="description" aria-describedby="description-help description-count" rows={2} value={description} onChange={e=>setDescription(e.target.value)} placeholder="e.g. Review a competition proposal for differentiation and risks." disabled={busy}/></label><div className="description-meta"><p id="description-help" className="hint">Describe when to use this prompt. The description is excluded from copied text.</p><span id="description-count" className={[...description.trim()].length>MAX_DESCRIPTION_CHARS?'error':undefined}>{[...description.trim()].length} / {MAX_DESCRIPTION_CHARS}</span></div>{categories&&<CategorySelect categories={categories} value={categoryOf(category,categories)?.id??''} change={setCategory} disabled={busy}/>}<div className="label-row"><label htmlFor="content">Prompt text</label><button type="button" className="text-button" disabled={busy} onClick={paste}><ClipboardPaste size={16}/>Paste from clipboard</button></div><textarea id="content" className="editor" spellCheck={false} value={content} onChange={e=>setContent(e.target.value)} placeholder={'Paste your full Markdown prompt…\n\nUse placeholders such as {{video URL}}.'} disabled={busy}/><div className="field-meta"><span>{content.length.toLocaleString()} characters · {(new TextEncoder().encode(content).length/1024).toFixed(1)} / 800 KiB</span><span>{params.length} {params.length===1?'parameter':'parameters'}</span></div><p className="hint parameter-help">Use <code>{'{{parameter}}'}</code> to add a field when copying.</p>{params.length>0&&<div className="tags">{params.map(p=><span key={p}>{p}</span>)}</div>}{message&&<p role="status" className="notice">{message}</p>}</div><footer className="dialog-actions"><button type="button" onClick={leave} disabled={busy}>Cancel</button><button className="primary" disabled={busy} type="submit">{busy?<><LoaderCircle className="spin" size={16}/>Saving…</>:<><Check size={16}/>Save prompt</>}</button></footer></form></Dialog>;
}

export function Parameters({prompt,copy,close,busy}:{prompt:Prompt;copy:(p:Prompt,text:string)=>Promise<void>;close:()=>void;busy:boolean}){
 const params=extractParams(prompt.content);const [values,setValues]=useState<Record<string,string>>(()=>Object.create(null));
 const filled=Object.fromEntries(Object.entries(values).filter(([,value])=>value.trim()));const rendered=renderPrompt(prompt.content,filled);
 return <Dialog title="Fill and copy" onClose={close} busy={busy}><form onSubmit={e=>{e.preventDefault();if(!busy)void copy(prompt,rendered);}}><div className="dialog-body"><p className="subtitle">{prompt.title}</p><p className="hint">Leave any field blank to keep its placeholder, such as {'{{parameter}}'}. Values are used for this copy only.</p>{params.map((p,i)=><label key={p}>{p}<textarea autoFocus={i===0} value={values[p]??''} onChange={e=>setValues(v=>Object.assign(Object.create(null),v,{[p]:e.target.value}))} rows={2} disabled={busy}/></label>)}<details><summary>Full prompt preview</summary><pre>{rendered}</pre></details></div><footer className="dialog-actions"><button type="button" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy}><Copy size={16}/>{busy?'Copying…':'Copy prompt'}</button></footer></form></Dialog>;
}

export function Overwrite({prompt,close,save,busy}:{prompt:Prompt;close:()=>void;save:(content:string)=>Promise<void>;busy:boolean}){
 const [content,setContent]=useState('');const [message,setMessage]=useState('Reading clipboard…');const [reading,setReading]=useState(true);const once=useRef(false);
 useEffect(()=>{if(once.current)return;once.current=true;if(!navigator.clipboard?.readText){setMessage('Clipboard access is unavailable. Paste the text manually.');setReading(false);return;}void navigator.clipboard.readText().then(t=>{setContent(t);setMessage(t.trim()?'Review the new text before replacing the prompt.':'The clipboard is empty. Paste the new text below.');}).catch(()=>setMessage('Could not read the clipboard. Paste the new text below.')).finally(()=>setReading(false));if(!navigator.clipboard?.readText){setMessage('Clipboard access is unavailable. Paste the text manually.');setReading(false);}},[]);
 const invalid=validate(prompt.title,content);
 return <Dialog title="Replace from clipboard" onClose={close} busy={busy}><form onSubmit={e=>{e.preventDefault();if(!invalid)void save(content);}}><div className="dialog-body"><p className="subtitle">{prompt.title}</p><p className="hint">This permanently replaces the prompt text. The title, description, creation date, and usage history stay intact.</p><p role="status" className="notice">{message}</p><label>New prompt text<textarea autoFocus className="editor" value={content} onChange={e=>setContent(e.target.value)} disabled={busy||reading}/></label><div className="field-meta">{content.length.toLocaleString()} characters</div>{invalid&&content&&<p className="error">{invalid}</p>}</div><footer className="dialog-actions"><button type="button" onClick={close} disabled={busy}>Cancel</button><button className="primary" disabled={!!invalid||busy||reading}>{busy?'Saving…':'Replace text'}</button></footer></form></Dialog>;
}

export default function App(){
 const authEvents=useRef<ReturnType<typeof connectAuthEvents>|null>(null);
 const [fallback,setFallback]=useState<string|null>(null);
 const [user,setUser]=useState<Pick<User,'uid'|'displayName'|'email'>|null>(null);const [initializing,setInitializing]=useState(true);const [loading,setLoading]=useState(false);const [items,setItems]=useState<Prompt[]>([]);const [modal,setModal]=useState<Modal|null>(null);const [busy,setBusy]=useState(false);const [authBusy,setAuthBusy]=useState(false);const [error,setError]=useState('');const [toast,setToast]=useState('');const [online,setOnline]=useState(navigator.onLine);const [synced,setSynced]=useState(false);const [update,setUpdate]=useState<null|(()=>Promise<void>)>(null);
 const generation=useRef(0);const currentUid=useRef<string|null>(null);
 const [kind,setKind]=useState<Kind>('prompts');
 const [filter,setFilter]=useState('all');
 const [promptQuery,setPromptQuery]=useState('');
 const [manage,setManage]=useState(false);
 const [sidebar,setSidebar]=usePreference('promptkeep-sidebar','open',['open','closed'] as const);
 const [drawer,setDrawer]=useState(false);
 const sidebarId=useId();
 const uid=user?.uid??'';
 const promptCategories=useCategories(uid,'prompts');
 const linkCategories=useCategories(uid,'links');
 const links=useLinks(uid);
 const categoryState=kind==='prompts'?promptCategories:linkCategories;
 const categories=categoryState.items;
 const activeFilter=['all','uncategorized','favorite','pinned','health'].includes(filter)||categoryOf(filter,categories)?filter:'all';
 const filteredPrompts=items.filter(item=>{
   const category=categoryOf(item.categoryId,promptCategories.items);
   return (activeFilter==='all'||(activeFilter==='uncategorized'&&!category)||activeFilter===category?.id)
     && (!promptQuery.trim()||matchesSearch(promptQuery,item.title,item.description,item.content,category?.name));
 });
 const counts:Record<string,number>={all:kind==='prompts'?items.length:links.items.length,uncategorized:0,
   favorite:links.items.filter(item=>item.favorite).length,pinned:links.items.filter(item=>item.pinned).length};
 for(const item of kind==='prompts'?items:links.items){
   const key=categoryOf(item.categoryId,categories)?.id??'uncategorized';
   counts[key]=(counts[key]??0)+1;
 }
 const selectKind=(next:Kind)=>{if(next!==kind){setKind(next);setFilter('all');}};
 const previewLogin=()=>{currentUid.current=previewUser.uid;setUser(previewUser);};
 useEffect(()=>{
   if(!localPreview)return;
   previewLogin();setInitializing(false);
 },[]);
 useEffect(()=>{
   if(!localPreview||!uid)return;
   return watchPreview<PreviewPrompt>(uid,'prompts',rows=>{
     setItems(rows.map(row=>({...row,createdAt:previewTimestamp(row.createdAt),updatedAt:previewTimestamp(row.updatedAt),lastUsedAt:previewTimestamp(row.lastUsedAt)})));
     setLoading(false);setSynced(true);
   },()=>setError('Could not load local preview data.'));
 },[uid]);
 useEffect(()=>{if(!uid){setKind('prompts');setFilter('all');setPromptQuery('');setManage(false);setDrawer(false);}},[uid]);

 useEffect(()=>{if(localPreview)return;let unsubscribe=()=>{};let active=true;if(!auth){setInitializing(false);return;}void getRedirectResult(auth).catch(e=>active&&setError(errorText(e)));const off=onAuthStateChanged(auth,u=>{generation.current++;currentUid.current=u?.uid??null;unsubscribe();setItems([]);setModal(null);setFallback(null);setBusy(false);setError('');setToast('');setUser(u);setInitializing(false);setSynced(false);setLoading(!!u);if(u){const g=generation.current;unsubscribe=onSnapshot(collection(db!,'users',u.uid,'prompts'),{includeMetadataChanges:true},s=>{if(g!==generation.current)return;setItems(s.docs.map(d=>({id:d.id,...d.data({serverTimestamps:'estimate'})}) as Prompt));setLoading(false);setSynced(!s.metadata.fromCache&&!s.metadata.hasPendingWrites);setError('');},e=>{if(g!==generation.current)return;setLoading(false);setSynced(false);setError(errorText(e));});}});return()=>{active=false;off();unsubscribe();};},[]);
 useEffect(()=>{if(localPreview)return;authEvents.current=connectAuthEvents(()=>{if(auth)void signOut(auth).catch(e=>setError(errorText(e)));});return()=>authEvents.current?.close();},[]);
 useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 useEffect(()=>{if(localPreview)return;const updater=registerSW({onNeedRefresh:()=>setUpdate(()=>()=>updater(true)),onRegisterError:()=>setError('Browser installation is unavailable. You can still use PromptKeep.')});},[]);
 useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(''),5500);return()=>clearTimeout(timer);},[toast]);
 async function login(){if(localPreview){previewLogin();return;}if(!auth)return;setAuthBusy(true);setError('');try{await persistenceReady;const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(display-mode: standalone)').matches){await signInWithRedirect(auth,provider);}else await signInWithPopup(auth,provider);}catch(e){setError(errorText(e));}finally{setAuthBusy(false);}}
 async function mutate(action:(uid:string)=>Promise<unknown>,message:string){if(!user||!online){setError('Connect to the internet to save changes.');return;}const uid=user.uid;setBusy(true);setError('');try{await action(uid);if(currentUid.current===uid){setModal(null);setToast(message);}}catch(e){if(currentUid.current===uid)setError(errorText(e));}finally{if(currentUid.current===uid)setBusy(false);}}
 async function copy(p:Prompt,text:string){
  if(!user||!online){setError('Connect to the internet to copy prompts and sync usage.');return;}
  const uid=user.uid;
  const resultPromise=copyAndRecord(()=>navigator.clipboard.writeText(text),async()=>{
   setModal(null);setToast('Prompt copied');await recordUse(uid,p.id);
  },()=>currentUid.current===uid);
  setBusy(true);
  const result=await resultPromise;
  if(currentUid.current!==uid)return;
  if(result==='clipboard-failed')setFallback(text);
  if(result==='statistics-failed')setError('Prompt copied, but the usage count could not sync.');
  setBusy(false);
 }
 async function logout(){if(localPreview){currentUid.current=null;setUser(null);setItems([]);setModal(null);setFallback(null);setToast('');setError('');return;}if(!auth)return;try{await signOut(auth);authEvents.current?.notifyLogout();}catch(e){setError(errorText(e));}}
 const disabled=busy||!online;
 return <ErrorContext.Provider value={error}><div className={user?'app app-library':'app'}><header className="site-header">{user?<ResourceNavigationToggle sidebarId={sidebarId} expanded={sidebar==='open'} drawer={drawer}
 toggle={()=>setSidebar(sidebar==='open'?'closed':'open')} openDrawer={()=>setDrawer(true)}/>:<a className="brand" href={localPreview?"/?preview=1":"/"} aria-label="PromptKeep home"><span className="brand-symbol"><Layers size={22}/></span>PromptKeep</a>}{user&&<div className="account"><span className="account-name">{user.displayName??user.email}</span><button className="icon" aria-label="Sign out" title="Sign out" disabled={busy} onClick={logout}><LogOut size={18}/></button></div>}</header>
 {(localPreview||usingEmulators)&&<p className="preview-notice" role="status">{localPreview
   ? 'Local preview. Use test data. Changes stay in this browser.'
   : 'Firebase emulator preview. Use a test account and test data.'}</p>}
 {!online&&<div className="connection" role="status"><WifiOff size={16}/>You are offline. Reconnect to sync or make changes.</div>}
 {error&&<div role="alert" className="error-banner"><span>{error}</span><button className="icon" aria-label="Dismiss error" onClick={()=>setError('')}><X size={16}/></button></div>}
 {update&&<div className="update-banner">An update is ready.<button onClick={()=>{if(!modal||window.confirm('Reload for the update? Save your changes first.'))void update();}}>Reload to update</button></div>}
 {initializing?<main className="loading"><LoaderCircle size={24} className="spin"/><p>Checking sign-in…</p></main>:!user?<main className="login"><div className="login-mark"><Layers size={34}/></div><h1>Your prompts,<br/><span>ready when you are.</span></h1><p className="login-description">Save prompts, fill in the details, and copy.<br/>Pick up where you left off on any device.</p><button className="primary google" onClick={login} disabled={(!configured&&!localPreview)||authBusy||!online}>{authBusy?<LoaderCircle className="spin" size={18}/>:<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.61 4.61 0 0 1-2 3.03v2.52h3.24c1.9-1.75 2.98-4.33 2.98-7.38ZM12 22c2.7 0 4.96-.9 6.61-2.39l-3.24-2.52c-.9.6-2.05.96-3.37.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.6A10 10 0 0 0 12 22ZM6.4 13.93A6 6 0 0 1 6.09 12c0-.67.11-1.32.31-1.93v-2.6H3.06A10 10 0 0 0 2 12c0 1.61.38 3.14 1.06 4.53l3.34-2.6ZM12 5.95c1.47 0 2.79.51 3.83 1.51l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.47l3.34 2.6C7.19 7.71 9.4 5.95 12 5.95Z"/></svg>}{localPreview?'Open local preview':authBusy?'Signing in…':'Sign in with Google'}</button>{!configured&&!localPreview&&<p className="notice">Configure Firebase to enable sign-in.</p>}<div className="login-note"><span>Private prompt library</span><span>Sync across devices</span><span>Free to use</span></div></main>:<div className="resource-shell">
 <Sidebar sidebarId={sidebarId} expanded={sidebar==='open'} drawer={drawer} closeDrawer={()=>setDrawer(false)} kind={kind} filter={activeFilter} categories={categories} counts={counts} selectKind={selectKind}
   selectFilter={setFilter} manage={()=>setManage(true)}/>
 <div className="resource-content">
 {categoryState.error&&<p role="alert" className="notice">{categoryState.error}</p>}
 {kind==='links'?<LinksWorkspace key={uid} uid={uid} items={links.items} loaded={links.loaded}
   loadError={links.error} filter={activeFilter} categories={categories} categoriesReady={linkCategories.loaded} online={online}/>:
 <main className="workspace"><div className="page-heading"><div><h1>{activeFilter==='uncategorized'?'Uncategorized prompts':categoryOf(activeFilter,categories)?.name??'My prompts'}</h1></div><button className="primary resource-action" aria-label="New prompt" title="New prompt" disabled={disabled} onClick={()=>setModal({kind:'editor'})}><Plus size={18}/></button></div>
 <div className="resource-toolbar prompt-search"><label className="resource-search"><Search size={17}/>
   <input aria-label="Search prompts" placeholder="Search" value={promptQuery} onChange={e=>setPromptQuery(e.target.value)}/>
 </label></div><div className="toolbar"><span className="sync-status" role="status" aria-live="polite">{!online?'Offline':loading?'Loading…':synced?(localPreview?'Saved locally':'Synced'):'Syncing…'}</span></div>{loading?<div className="empty"><LoaderCircle className="spin"/><p>Loading prompts…</p></div>:items.length===0?<div className="empty"><span className="empty-symbol"><Layers size={30}/></span><h2>{error?'Could not load prompts':'Save your first prompt'}</h2><p>{error?'Check your connection or sign in again.':'Keep a prompt you reuse ready to copy.'}</p>{!error&&<button disabled={disabled} onClick={()=>setModal({kind:'editor'})}><Plus size={17}/>Create a prompt</button>}</div>:filteredPrompts.length===0?<div className="empty"><h2>{promptQuery.trim()?'No matching prompts':'No prompts here yet'}</h2></div>:<PromptList items={sortPrompts(filteredPrompts)} disabled={disabled}
 onCopy={p=>extractParams(p.content).length?setModal({kind:'params',prompt:p}):void copy(p,p.content)}
 onEdit={p=>setModal({kind:'editor',prompt:p})}
 onOverwrite={p=>setModal({kind:'overwrite',prompt:p})}
 onDelete={p=>setModal({kind:'delete',prompt:p})}/>}<footer className="workspace-footer"><span>Only you can access your prompts</span><span>PromptKeep</span></footer></main>}
 </div>
 {manage&&<CategoriesDialog uid={uid} kind={kind} categories={categories} counts={counts}
   close={()=>setManage(false)} disabled={!online||!categoryState.loaded}/>}
 </div>}
 {toast&&<div role="status" className="toast"><Check size={17}/>{toast}</div>}
 {modal?.kind==='editor'&&<Editor prompt={modal.prompt} busy={busy} categories={promptCategories.loaded?promptCategories.items:undefined}
   defaultCategory={categoryOf(activeFilter,promptCategories.items)?.id}
   close={()=>setModal(null)} save={(title,content,description,categoryId)=>mutate(uid=>modal.prompt?editPrompt(uid,modal.prompt.id,title,content,description,categoryId):createPrompt(uid,title,content,description,categoryId),'Prompt saved')}/>}
 {modal?.kind==='params'&&<Parameters prompt={modal.prompt} busy={busy} copy={copy} close={()=>setModal(null)}/>}
 {modal?.kind==='overwrite'&&<Overwrite prompt={modal.prompt} busy={busy} close={()=>setModal(null)} save={content=>mutate(uid=>overwritePrompt(uid,modal.prompt.id,content),'Prompt text updated')}/>}
 {modal?.kind==='delete'&&<Dialog title="Delete prompt permanently?" onClose={()=>setModal(null)} busy={busy}><div className="dialog-body"><p>Delete “{modal.prompt.title}”?</p><p className="hint">The prompt and its usage history will be permanently deleted.</p></div><footer className="dialog-actions"><button disabled={busy} onClick={()=>setModal(null)}>Cancel</button><button className="destructive" disabled={disabled} onClick={()=>void mutate(uid=>removePrompt(uid,modal.prompt.id),'Prompt deleted')}>{busy?'Deleting…':'Delete permanently'}</button></footer></Dialog>}
 {fallback!==null&&<Dialog title="Copy manually" onClose={()=>setFallback(null)}><div className="dialog-body"><p className="notice">Could not copy to the clipboard. Select and copy the text below. This will not count as a use.</p><textarea aria-label="Full prompt text" className="editor" readOnly value={fallback} onFocus={e=>e.target.select()}/><button onClick={e=>(e.currentTarget.previousElementSibling as HTMLTextAreaElement)?.select()}>Select all</button><p className="hint">Press Ctrl or ⌘ + C on desktop. On mobile, touch and hold to copy.</p></div><footer className="dialog-actions"><button onClick={()=>setFallback(null)}>Done</button></footer></Dialog>}
 </div></ErrorContext.Provider>;
}
