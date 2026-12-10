import {useEffect,useRef,useState,createContext,useContext,useId,type ReactNode} from 'react';
import {onAuthStateChanged,getRedirectResult,GoogleAuthProvider,signInWithPopup,signInWithRedirect,signOut,type User} from 'firebase/auth';
import {collection,onSnapshot,Timestamp} from 'firebase/firestore';
import {Copy,Plus,LogOut,ClipboardPaste,X,Layers,Check,WifiOff,Download,LoaderCircle} from 'lucide-react';
import {registerSW} from 'virtual:pwa-register';
import {auth,db,configured,persistenceReady,usingEmulators} from './lib/firebase';
import {createPrompt,editPrompt,overwritePrompt,recordUse,removePrompt} from './lib/prompts';
import {extractParams,renderPrompt,validate,MAX_DESCRIPTION_CHARS} from './lib/template';
import {sortPrompts,type SortMode} from './lib/sort';
import {copyAndRecord} from './lib/clipboard';
import {connectAuthEvents} from './lib/authSync';
import type {Prompt} from './types/prompt';
import PromptList from './components/PromptList';
import LinksWorkspace,{useLinks} from './components/LinksWorkspace';
import {CategoriesDialog,CategorySelect,Sidebar,useCategories} from './components/ResourceNavigation';
import {categoryOf,matchesSearch,type Category,type Kind} from './lib/library';
import {localPreview,watchPreview,type PreviewPrompt} from './lib/previewStore';
import {Search} from 'lucide-react';

const previewUser = {uid:'local-review',displayName:'本機驗收',email:null};
const previewTimestamp=(value:number|null)=>value===null?null:Timestamp.fromMillis(value);


type Modal={kind:'editor';prompt?:Prompt}|{kind:'params'|'overwrite'|'delete';prompt:Prompt}|{kind:'install'};
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
const errorText=(e:unknown)=>{const code=(e as {code?:string})?.code;return code==='auth/popup-closed-by-user'?'已取消登入，可以再試一次。':code==='auth/popup-blocked'?'瀏覽器封鎖登入視窗，請允許彈出式視窗後重試。':code==='permission-denied'?'沒有資料存取權限，請重新登入或檢查安全規則。':code==='auth/unauthorized-domain'?'目前網域尚未獲 Firebase 授權。':'操作失敗，請確認網路連線後重試。';};

const ErrorContext=createContext('');

function Dialog({title,children,onClose,busy=false,variant='default'}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean;variant?:'default'|'editor'}){
 const titleId=useId();const dialogError=useContext(ErrorContext);const ref=useRef<HTMLDialogElement>(null);const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{const d=ref.current!;const previous=document.activeElement as HTMLElement|null;d.showModal();return()=>{d.close();previous?.focus();};},[]);
 return <dialog ref={ref} className={variant==='editor'?'dialog-editor':undefined} onCancel={e=>{e.preventDefault();if(!busy)close.current();}} aria-labelledby={titleId}><header className="dialog-head"><h2 id={titleId}>{title}</h2><button className="icon" aria-label="關閉視窗" disabled={busy} onClick={onClose}><X size={20}/></button></header>{dialogError&&<p role="alert" className="dialog-error">{dialogError}</p>}{children}</dialog>;
}

export function Editor({prompt,save,close,busy,categories,defaultCategory}:{prompt?:Prompt;save:(title:string,content:string,description:string,categoryId?:string|null)=>Promise<void>;close:()=>void;busy:boolean;categories?:Category[];defaultCategory?:string}){
 const [category,setCategory]=useState(prompt ? categoryOf(prompt.categoryId,categories??[])?.id??'' : defaultCategory??'');
 const [title,setTitle]=useState(prompt?.title??'');const [description,setDescription]=useState(prompt?.description??'');const [content,setContent]=useState(prompt?.content??'');const [message,setMessage]=useState('');
 const dirty=title!==(prompt?.title??'')||description!==(prompt?.description??'')||content!==(prompt?.content??'');
 useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[dirty]);
 const leave=()=>{if(!dirty||window.confirm('尚有未儲存的變更，確定放棄？'))close();};
 async function paste(){try{const text=await navigator.clipboard.readText();if(!text.trim()){setMessage('剪貼簿沒有可用內文');return;}if(content&&text!==content&&!window.confirm('使用剪貼簿內容替換目前未儲存的內文？'))return;setContent(text);setMessage('已貼入，儲存後才會更新雲端。');}catch{setMessage('無法讀取剪貼簿，請直接貼到下方內文欄位。');}}
 const params=extractParams(content);
 return <Dialog variant="editor" title={prompt?'編輯指令':'新增指令'} onClose={leave} busy={busy}><form onSubmit={async e=>{e.preventDefault();const invalid=validate(title,content,description);if(invalid){setMessage(invalid);return;}await save(title,content,description,categories?categoryOf(category,categories)?.id??null:undefined);}}><div className="dialog-body"><label>管理標題<input autoFocus value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：影片學習家教" disabled={busy}/></label><p className="hint">僅用於辨識，複製時不會包含這個標題。</p><label htmlFor="description">指令描述 <span className="optional-label">選填</span><textarea id="description" aria-describedby="description-help description-count" rows={2} value={description} onChange={e=>setDescription(e.target.value)} placeholder="例如：準備競賽提案時使用，協助釐清差異化與驗證風險" disabled={busy}/></label><div className="description-meta"><p id="description-help" className="hint">簡述使用時機與預期效果，複製時不會包含。</p><span id="description-count" className={[...description.trim()].length>MAX_DESCRIPTION_CHARS?'error':undefined}>{[...description.trim()].length} / {MAX_DESCRIPTION_CHARS}</span></div>{categories&&<CategorySelect categories={categories} value={categoryOf(category,categories)?.id??''} change={setCategory} disabled={busy}/>}<div className="label-row"><label htmlFor="content">指令內文</label><button type="button" className="text-button" disabled={busy} onClick={paste}><ClipboardPaste size={16}/>從剪貼簿貼上</button></div><textarea id="content" className="editor" spellCheck={false} value={content} onChange={e=>setContent(e.target.value)} placeholder={'貼上你的完整 Markdown 指令…\n\n需要填入的內容可以標記為 {{影片網址}}。'} disabled={busy}/><div className="field-meta"><span>{content.length.toLocaleString()} 字元 · {(new TextEncoder().encode(content).length/1024).toFixed(1)} / 800 KiB</span><span>{params.length} 個參數</span></div><p className="hint parameter-help">參數寫成 <code>{'{{參數名稱}}'}</code>，複製時會自動產生填寫欄位。</p>{params.length>0&&<div className="tags">{params.map(p=><span key={p}>{p}</span>)}</div>}{message&&<p role="status" className="notice">{message}</p>}</div><footer className="dialog-actions"><button type="button" onClick={leave} disabled={busy}>取消</button><button className="primary" disabled={busy} type="submit">{busy?<><LoaderCircle className="spin" size={16}/>儲存中</>:<><Check size={16}/>儲存指令</>}</button></footer></form></Dialog>;
}

export function Parameters({prompt,copy,close,busy}:{prompt:Prompt;copy:(p:Prompt,text:string)=>Promise<void>;close:()=>void;busy:boolean}){
 const params=extractParams(prompt.content);const [values,setValues]=useState<Record<string,string>>(()=>Object.create(null));
 const filled=Object.fromEntries(Object.entries(values).filter(([,value])=>value.trim()));const rendered=renderPrompt(prompt.content,filled);
 return <Dialog title="填寫並複製" onClose={close} busy={busy}><form onSubmit={e=>{e.preventDefault();if(!busy)void copy(prompt,rendered);}}><div className="dialog-body"><p className="subtitle">{prompt.title}</p><p className="hint">參數可不填完。未填的欄位會保留 {'{{參數名稱}}'}，填寫內容只用於這次複製，不會儲存。</p>{params.map((p,i)=><label key={p}>{p}<textarea autoFocus={i===0} value={values[p]??''} onChange={e=>setValues(v=>Object.assign(Object.create(null),v,{[p]:e.target.value}))} rows={2} disabled={busy}/></label>)}<details><summary>完整指令預覽</summary><pre>{rendered}</pre></details></div><footer className="dialog-actions"><button type="button" disabled={busy} onClick={close}>取消</button><button className="primary" disabled={busy}><Copy size={16}/>{busy?'複製中':'複製完整指令'}</button></footer></form></Dialog>;
}

export function Overwrite({prompt,close,save,busy}:{prompt:Prompt;close:()=>void;save:(content:string)=>Promise<void>;busy:boolean}){
 const [content,setContent]=useState('');const [message,setMessage]=useState('正在讀取剪貼簿…');const [reading,setReading]=useState(true);const once=useRef(false);
 useEffect(()=>{if(once.current)return;once.current=true;if(!navigator.clipboard?.readText){setMessage('瀏覽器不支援讀取剪貼簿，請手動貼上。');setReading(false);return;}void navigator.clipboard.readText().then(t=>{setContent(t);setMessage(t.trim()?'請確認新版內文後再覆蓋。':'剪貼簿為空，請在下方貼上新版內文。');}).catch(()=>setMessage('無法讀取剪貼簿，請在下方手動貼上新版內文。')).finally(()=>setReading(false));if(!navigator.clipboard?.readText){setMessage('瀏覽器不支援讀取剪貼簿，請手動貼上。');setReading(false);}},[]);
 const invalid=validate(prompt.title,content);
 return <Dialog title="從剪貼簿覆蓋" onClose={close} busy={busy}><form onSubmit={e=>{e.preventDefault();if(!invalid)void save(content);}}><div className="dialog-body"><p className="subtitle">{prompt.title}</p><p className="hint">只替換內文，保留標題、描述、建立時間與使用紀錄。舊內文無法還原。</p><p role="status" className="notice">{message}</p><label>新版完整內文<textarea autoFocus className="editor" value={content} onChange={e=>setContent(e.target.value)} disabled={busy||reading}/></label><div className="field-meta">{content.length.toLocaleString()} 字元</div>{invalid&&content&&<p className="error">{invalid}</p>}</div><footer className="dialog-actions"><button type="button" onClick={close} disabled={busy}>取消</button><button className="primary" disabled={!!invalid||busy||reading}>{busy?'儲存中':'確認覆蓋'}</button></footer></form></Dialog>;
}

export default function App(){
 const authEvents=useRef<ReturnType<typeof connectAuthEvents>|null>(null);
 const [fallback,setFallback]=useState<string|null>(null);
 const [user,setUser]=useState<Pick<User,'uid'|'displayName'|'email'>|null>(null);const [initializing,setInitializing]=useState(true);const [loading,setLoading]=useState(false);const [items,setItems]=useState<Prompt[]>([]);const [modal,setModal]=useState<Modal|null>(null);const [busy,setBusy]=useState(false);const [authBusy,setAuthBusy]=useState(false);const [error,setError]=useState('');const [toast,setToast]=useState('');const [online,setOnline]=useState(navigator.onLine);const [synced,setSynced]=useState(false);const [install,setInstall]=useState<InstallEvent|null>(null);const [update,setUpdate]=useState<null|(()=>Promise<void>)>(null);
 const [sort,setSort]=useState<SortMode>(()=>{try{return localStorage.getItem('promptkeep-sort')==='frequent'?'frequent':'recent';}catch{return 'recent';}});const generation=useRef(0);const currentUid=useRef<string|null>(null);
 const [kind,setKind]=useState<Kind>('prompts');
 const [filter,setFilter]=useState('all');
 const [promptQuery,setPromptQuery]=useState('');
 const [manage,setManage]=useState(false);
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
   },()=>setError('無法讀取本機驗收資料。'));
 },[uid]);
 useEffect(()=>{if(!uid){setKind('prompts');setFilter('all');setPromptQuery('');setManage(false);}},[uid]);

 useEffect(()=>{if(localPreview)return;let unsubscribe=()=>{};let active=true;if(!auth){setInitializing(false);return;}void getRedirectResult(auth).catch(e=>active&&setError(errorText(e)));const off=onAuthStateChanged(auth,u=>{generation.current++;currentUid.current=u?.uid??null;unsubscribe();setItems([]);setModal(null);setFallback(null);setBusy(false);setError('');setToast('');setUser(u);setInitializing(false);setSynced(false);setLoading(!!u);if(u){const g=generation.current;unsubscribe=onSnapshot(collection(db!,'users',u.uid,'prompts'),{includeMetadataChanges:true},s=>{if(g!==generation.current)return;setItems(s.docs.map(d=>({id:d.id,...d.data({serverTimestamps:'estimate'})}) as Prompt));setLoading(false);setSynced(!s.metadata.fromCache&&!s.metadata.hasPendingWrites);setError('');},e=>{if(g!==generation.current)return;setLoading(false);setSynced(false);setError(errorText(e));});}});return()=>{active=false;off();unsubscribe();};},[]);
 useEffect(()=>{if(localPreview)return;authEvents.current=connectAuthEvents(()=>{if(auth)void signOut(auth).catch(e=>setError(errorText(e)));});return()=>authEvents.current?.close();},[]);
 useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);const capture=(e:Event)=>{e.preventDefault();setInstall(e as InstallEvent);};window.addEventListener('beforeinstallprompt',capture);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);window.removeEventListener('beforeinstallprompt',capture);};},[]);
 useEffect(()=>{if(localPreview)return;const updater=registerSW({onNeedRefresh:()=>setUpdate(()=>()=>updater(true)),onRegisterError:()=>setError('無法準備安裝功能，仍可使用網站。')});},[]);
 useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(''),5500);return()=>clearTimeout(timer);},[toast]);
 async function login(){if(localPreview){previewLogin();return;}if(!auth)return;setAuthBusy(true);setError('');try{await persistenceReady;const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(display-mode: standalone)').matches){await signInWithRedirect(auth,provider);}else await signInWithPopup(auth,provider);}catch(e){setError(errorText(e));}finally{setAuthBusy(false);}}
 async function mutate(action:(uid:string)=>Promise<unknown>,message:string){if(!user||!online){setError('需要網路連線才能儲存變更。');return;}const uid=user.uid;setBusy(true);setError('');try{await action(uid);if(currentUid.current===uid){setModal(null);setToast(message);}}catch(e){if(currentUid.current===uid)setError(errorText(e));}finally{if(currentUid.current===uid)setBusy(false);}}
 async function copy(p:Prompt,text:string){
  if(!user||!online){setError('需要網路連線才能複製並同步使用紀錄。');return;}
  const uid=user.uid;
  const resultPromise=copyAndRecord(()=>navigator.clipboard.writeText(text),async()=>{
   setModal(null);setToast('已複製完整指令');await recordUse(uid,p.id);
  },()=>currentUid.current===uid);
  setBusy(true);
  const result=await resultPromise;
  if(currentUid.current!==uid)return;
  if(result==='clipboard-failed')setFallback(text);
  if(result==='statistics-failed')setError('已複製，但使用紀錄同步失敗。未自動重試，避免重複計數。');
  setBusy(false);
 }
 async function logout(){if(localPreview){currentUid.current=null;setUser(null);setItems([]);setModal(null);setFallback(null);setToast('');setError('');return;}if(!auth)return;try{await signOut(auth);authEvents.current?.notifyLogout();}catch(e){setError(errorText(e));}}
 const chooseSort=(s:SortMode)=>{setSort(s);try{localStorage.setItem('promptkeep-sort',s);}catch{/* preference is optional */}};
 const disabled=busy||!online;
 return <ErrorContext.Provider value={error}><div className={user?'app app-library':'app'}><header className="site-header"><a className="brand" href={localPreview?"/?preview=1":"/"} aria-label="PromptKeep 首頁"><span className="brand-symbol"><Layers size={22}/></span>PromptKeep</a><div className="account">{user&&<><span className="account-name">{user.displayName??user.email}</span><button className="icon" aria-label="登出" title="登出" disabled={busy} onClick={logout}><LogOut size={18}/></button></>}<button className="icon" aria-label="安裝至主畫面" title="安裝至主畫面" onClick={()=>setModal({kind:'install'})}><Download size={18}/></button></div></header>
 {(localPreview||usingEmulators)&&<p className="preview-notice" role="status">{localPreview
   ? '本機驗收 · 資料只存於此瀏覽器，請使用測試資料。'
   : 'Firebase 模擬器驗收 · 請使用測試帳號與測試資料。'}</p>}
 {!online&&<div className="connection" role="status"><WifiOff size={16}/>目前離線，需要連線才能同步或變更資源。</div>}
 {error&&<div role="alert" className="error-banner"><span>{error}</span><button className="icon" aria-label="關閉錯誤提示" onClick={()=>setError('')}><X size={16}/></button></div>}
 {update&&<div className="update-banner">新版本已準備好。<button onClick={()=>{if(!modal||window.confirm('更新會重新載入頁面，請先儲存變更。確定更新？'))void update();}}>重新載入更新</button></div>}
 {initializing?<main className="loading"><LoaderCircle size={24} className="spin"/><p>確認登入狀態…</p></main>:!user?<main className="login"><div className="login-mark"><Layers size={34}/></div><h1>你的指令，<br/><span>隨時準備好。</span></h1><p className="login-description">儲存常用指令，填入需要的內容。<br/>電腦與手機同步，一次完整複製。</p><button className="primary google" onClick={login} disabled={(!configured&&!localPreview)||authBusy||!online}>{authBusy?<LoaderCircle className="spin" size={18}/>:<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.61 4.61 0 0 1-2 3.03v2.52h3.24c1.9-1.75 2.98-4.33 2.98-7.38ZM12 22c2.7 0 4.96-.9 6.61-2.39l-3.24-2.52c-.9.6-2.05.96-3.37.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.6A10 10 0 0 0 12 22ZM6.4 13.93A6 6 0 0 1 6.09 12c0-.67.11-1.32.31-1.93v-2.6H3.06A10 10 0 0 0 2 12c0 1.61.38 3.14 1.06 4.53l3.34-2.6ZM12 5.95c1.47 0 2.79.51 3.83 1.51l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.47l3.34 2.6C7.19 7.71 9.4 5.95 12 5.95Z"/></svg>}{localPreview?'進入本機驗收':authBusy?'正在登入…':'使用 Google 帳號登入'}</button>{!configured&&!localPreview&&<p className="notice">Firebase 尚未連接，完成設定後即可登入。</p>}<div className="login-note"><span>私人指令庫</span><span>跨裝置同步</span><span>免費使用</span></div></main>:<div className="resource-shell">
 <Sidebar kind={kind} filter={activeFilter} categories={categories} counts={counts} selectKind={selectKind}
   selectFilter={setFilter} manage={()=>setManage(true)}/>
 <div className="resource-content">
 {categoryState.error&&<p role="alert" className="notice">{categoryState.error}</p>}
 {kind==='links'?<LinksWorkspace key={uid} uid={uid} items={links.items} loaded={links.loaded}
   loadError={links.error} filter={activeFilter} categories={categories} categoriesReady={linkCategories.loaded} online={online}/>:
 <main className="workspace"><div className="page-heading"><div><h1>{activeFilter==='uncategorized'?'未分類指令':categoryOf(activeFilter,categories)?.name??'我的指令'} <span>{filteredPrompts.length}</span></h1><p className="subtitle">選好指令，填入參數，完整複製。</p></div><button className="primary" disabled={disabled} onClick={()=>setModal({kind:'editor'})}><Plus size={18}/>新增指令</button></div>
 <div className="resource-toolbar prompt-search"><label className="resource-search"><Search size={17}/>
   <input aria-label="搜尋指令" placeholder="搜尋標題、描述、內文或分類" value={promptQuery} onChange={e=>setPromptQuery(e.target.value)}/>
 </label></div><div className="toolbar"><div className="sort-tabs" aria-label="指令排序"><button aria-pressed={sort==='recent'} onClick={()=>chooseSort('recent')}>最近使用</button><button aria-pressed={sort==='frequent'} onClick={()=>chooseSort('frequent')}>最常使用</button></div><span className="sync-status" role="status" aria-live="polite">{!online?'離線':loading?'載入中':synced?(localPreview?'本機已儲存':'已同步'):'同步中…'}</span></div>{loading?<div className="empty"><LoaderCircle className="spin"/><p>正在載入你的指令…</p></div>:items.length===0?<div className="empty"><span className="empty-symbol"><Layers size={30}/></span><h2>{error?'暫時無法載入指令':'從第一個好指令開始'}</h2><p>{error?'請確認連線或重新登入。':'把常用的長指令放在這裡，下次一鍵就能帶走。'}</p>{!error&&<button disabled={disabled} onClick={()=>setModal({kind:'editor'})}><Plus size={17}/>建立第一個指令</button>}</div>:filteredPrompts.length===0?<div className="empty"><h2>{promptQuery.trim()?'找不到符合的指令':'這裡還沒有指令'}</h2></div>:<PromptList items={sortPrompts(filteredPrompts,sort)} disabled={disabled}
 onCopy={p=>extractParams(p.content).length?setModal({kind:'params',prompt:p}):void copy(p,p.content)}
 onEdit={p=>setModal({kind:'editor',prompt:p})}
 onOverwrite={p=>setModal({kind:'overwrite',prompt:p})}
 onDelete={p=>setModal({kind:'delete',prompt:p})}/>}<footer className="workspace-footer"><span>指令僅供目前登入的帳號存取</span><span>PromptKeep</span></footer></main>}
 </div>
 {manage&&<CategoriesDialog uid={uid} kind={kind} categories={categories} counts={counts}
   close={()=>setManage(false)} disabled={!online||!categoryState.loaded}/>}
 </div>}
 {toast&&<div role="status" className="toast"><Check size={17}/>{toast}</div>}
 {modal?.kind==='editor'&&<Editor prompt={modal.prompt} busy={busy} categories={promptCategories.loaded?promptCategories.items:undefined}
   defaultCategory={categoryOf(activeFilter,promptCategories.items)?.id}
   close={()=>setModal(null)} save={(title,content,description,categoryId)=>mutate(uid=>modal.prompt?editPrompt(uid,modal.prompt.id,title,content,description,categoryId):createPrompt(uid,title,content,description,categoryId),'指令已儲存')}/>}
 {modal?.kind==='params'&&<Parameters prompt={modal.prompt} busy={busy} copy={copy} close={()=>setModal(null)}/>}
 {modal?.kind==='overwrite'&&<Overwrite prompt={modal.prompt} busy={busy} close={()=>setModal(null)} save={content=>mutate(uid=>overwritePrompt(uid,modal.prompt.id,content),'指令內文已更新')}/>}
 {modal?.kind==='delete'&&<Dialog title="永久刪除指令？" onClose={()=>setModal(null)} busy={busy}><div className="dialog-body"><p>確定刪除「{modal.prompt.title}」？</p><p className="hint">內文與使用紀錄將永久刪除，無法還原。</p></div><footer className="dialog-actions"><button disabled={busy} onClick={()=>setModal(null)}>取消</button><button className="destructive" disabled={disabled} onClick={()=>void mutate(uid=>removePrompt(uid,modal.prompt.id),'指令已刪除')}>{busy?'刪除中':'永久刪除'}</button></footer></Dialog>}
 {fallback!==null&&<Dialog title="請手動複製" onClose={()=>setFallback(null)}><div className="dialog-body"><p className="notice">瀏覽器無法自動寫入剪貼簿。請全選下方完整文字後複製；這次不計入使用次數。</p><textarea aria-label="完整指令文字" className="editor" readOnly value={fallback} onFocus={e=>e.target.select()}/><button onClick={e=>(e.currentTarget.previousElementSibling as HTMLTextAreaElement)?.select()}>全選文字</button><p className="hint">電腦：Ctrl / ⌘ + C。手機：長按後選擇複製。</p></div><footer className="dialog-actions"><button onClick={()=>setFallback(null)}>完成</button></footer></Dialog>}
 {modal?.kind==='install'&&<Dialog title="讓指令隨手可得" onClose={()=>setModal(null)}><div className="dialog-body"><p>將 PromptKeep 加入主畫面，以獨立視窗開啟。</p><p className="hint">iPhone / iPad：使用 Safari 開啟，點「分享」，再選「加入主畫面」。</p><p className="hint">Android / Chrome：在瀏覽器選單選擇「安裝應用程式」或「加到主畫面」。</p><p className="hint">需要網路連線。安裝後仍使用同一 Google 帳號登入。</p></div><footer className="dialog-actions"><button onClick={()=>setModal(null)}>關閉</button>{install&&<button className="primary" onClick={async()=>{await install.prompt();await install.userChoice;setInstall(null);setModal(null);}}>安裝 PromptKeep</button>}</footer></Dialog>}
 </div></ErrorContext.Provider>;
}
