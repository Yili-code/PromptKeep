/** Development-only test entry. Not a Vite production build input. No real user data. */
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Layers,Plus,Copy} from 'lucide-react';
import PromptList from '../src/components/PromptList';
import {Editor,Parameters,Overwrite} from '../src/App';
import {extractParams} from '../src/lib/template';
import {sortPrompts,type SortMode} from '../src/lib/sort';
import type {Prompt} from '../src/types/prompt';
import '../src/index.css';

const samples:Prompt[]=[
 {id:'one',title:'課程學習｜詳細版',content:'# 學習教材\n\n  中文與 emoji 🖤\n'.repeat(600),useCount:24,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'two',title:'影片學習家教',content:'影片：{{影片網址}}\n程度：{{學習目標}}\n{{影片網址}}',useCount:18,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'three',title:'競賽策略、市場研究與產品差異化分析：這是一個測試長標題換行與手機版操作按鈕的案例',content:'競賽：{{競賽網址}}',useCount:9,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'four',title:'C++ 解題與錯誤分析',content:'請分析以下程式。',useCount:7,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'five',title:'LinkedIn 貼文編輯',description:'參加活動後整理經歷，產生自然、具體的 LinkedIn 貼文。',content:'主題：{{主題}}\n內容：{{內容}}',useCount:3,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'six',title:'UI / UX 最終審查',content:'請檢查可用性。',useCount:0,lastUsedAt:null,createdAt:null,updatedAt:null},
];
function Preview(){
 const [items,setItems]=useState(samples),[sort,setSort]=useState<SortMode>('recent');
 const [modal,setModal]=useState<{kind:'editor'|'params'|'overwrite';prompt?:Prompt}|null>(null);
 const [notice,setNotice]=useState('');
 const save=async(title:string,content:string,description:string=modal?.prompt?.description??'')=>{setItems(v=>modal?.prompt?v.map(p=>p.id===modal.prompt?.id?{...p,title:title.trim(),description:description.trim(),content}:p):[...v,{id:'local-'+Date.now(),title:title.trim(),description:description.trim(),content,useCount:0,lastUsedAt:null,createdAt:null,updatedAt:null}]);setModal(null);setNotice('測試資料已更新，未寫入雲端');};
 return <div className="app"><header className="site-header"><a className="brand" href="/qa.html"><span className="brand-symbol"><Layers size={22}/></span>PromptKeep</a><span className="account-name">UI 驗收</span></header><p className="notice" role="status">獨立測試畫面：使用合成資料，不連線到正式資料庫。</p><main className="workspace"><div className="page-heading"><div><h1>我的指令 <span>{items.length}</span></h1><p className="subtitle">選好指令，填入參數，完整複製。</p></div><button className="primary" onClick={()=>setModal({kind:'editor'})}><Plus size={18}/>新增指令</button></div><div className="toolbar"><div className="sort-tabs"><button aria-pressed={sort==='recent'} onClick={()=>setSort('recent')}>最近使用</button><button aria-pressed={sort==='frequent'} onClick={()=>setSort('frequent')}>最常使用</button></div><span className="sync-status">本機測試</span></div><PromptList items={sortPrompts(items,sort)} disabled={false} onCopy={p=>{if(extractParams(p.content).length)setModal({kind:'params',prompt:p});else void navigator.clipboard.writeText(p.content).then(()=>setNotice('測試指令已複製'));}} onEdit={p=>setModal({kind:'editor',prompt:p})} onOverwrite={p=>setModal({kind:'overwrite',prompt:p})} onDelete={()=>setNotice('測試畫面不執行雲端刪除')}/><footer className="workspace-footer"><span>指令僅供目前登入的帳號存取</span><span>PromptKeep</span></footer></main>{notice&&<div className="toast" role="status"><Copy size={16}/>{notice}<button className="icon" aria-label="關閉提示" onClick={()=>setNotice('')}>×</button></div>}{modal?.kind==='editor'&&<Editor prompt={modal.prompt} busy={false} close={()=>setModal(null)} save={save}/>} {modal?.kind==='params'&&modal.prompt&&<Parameters prompt={modal.prompt} busy={false} close={()=>setModal(null)} copy={async(_,text)=>{await navigator.clipboard.writeText(text);setModal(null);setNotice('測試指令已複製');}}/>}{modal?.kind==='overwrite'&&modal.prompt&&<Overwrite prompt={modal.prompt} busy={false} close={()=>setModal(null)} save={content=>save(modal.prompt!.title,content)}/>}</div>;
}
if(!import.meta.env.DEV)throw new Error('UI preview is development only');
createRoot(document.getElementById('root')!).render(<Preview/>);
