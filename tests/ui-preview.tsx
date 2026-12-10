/** Development-only test entry. Not a Vite production build input. No real user data. */
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Layers,Plus,Copy} from 'lucide-react';
import PromptList from '../src/components/PromptList';
import {Editor,Parameters,Overwrite} from '../src/App';
import {extractParams} from '../src/lib/template';
import {sortPrompts} from '../src/lib/sort';
import type {Prompt} from '../src/types/prompt';
import '../src/index.css';

const samples:Prompt[]=[
 {id:'one',title:'Course study guide',content:'# 學習教材\n\n  中文與 emoji 🖤\n'.repeat(600),useCount:24,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'two',title:'Video study tutor',content:'影片：{{video URL}}\n程度：{{學習目標}}\n{{video URL}}',useCount:18,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'three',title:'競賽策略、市場研究與產品差異化分析：這是一個測試長標題換行與手機版操作按鈕的案例',content:'競賽：{{競賽URL}}',useCount:9,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'four',title:'C++ 解題與錯誤分析',content:'請分析以下程式。',useCount:7,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'five',title:'LinkedIn 貼文Edit',description:'參加活動後整理經歷，產生自然、具體的 LinkedIn 貼文。',content:'主題：{{主題}}\n內容：{{內容}}',useCount:3,lastUsedAt:null,createdAt:null,updatedAt:null},
 {id:'six',title:'UI / UX 最終審查',content:'請檢查可用性。',useCount:0,lastUsedAt:null,createdAt:null,updatedAt:null},
];
function Preview(){
 const [items,setItems]=useState(samples);
 const [modal,setModal]=useState<{kind:'editor'|'params'|'overwrite';prompt?:Prompt}|null>(null);
 const [notice,setNotice]=useState('');
 const save=async(title:string,content:string,description:string=modal?.prompt?.description??'')=>{setItems(v=>modal?.prompt?v.map(p=>p.id===modal.prompt?.id?{...p,title:title.trim(),description:description.trim(),content}:p):[...v,{id:'local-'+Date.now(),title:title.trim(),description:description.trim(),content,useCount:0,lastUsedAt:null,createdAt:null,updatedAt:null}]);setModal(null);setNotice('Test data saved locally');};
 return <div className="app"><header className="site-header"><a className="brand" href="/qa.html"><span className="brand-symbol"><Layers size={22}/></span>PromptKeep</a><span className="account-name">UI preview</span></header><p className="notice" role="status">This preview uses test data and does not connect to production.</p><main className="workspace"><div className="page-heading"><div><h1>My prompts</h1></div><button className="primary" onClick={()=>setModal({kind:'editor'})}><Plus size={18}/>New prompt</button></div><div className="toolbar"><span className="sync-status">Local test</span></div><PromptList items={sortPrompts(items)} disabled={false} onCopy={p=>{if(extractParams(p.content).length)setModal({kind:'params',prompt:p});else void navigator.clipboard.writeText(p.content).then(()=>setNotice('Test prompt copied'));}} onEdit={p=>setModal({kind:'editor',prompt:p})} onOverwrite={p=>setModal({kind:'overwrite',prompt:p})} onDelete={()=>setNotice('This preview does not delete cloud data.')}/><footer className="workspace-footer"><span>Only you can access your prompts</span><span>PromptKeep</span></footer></main>{notice&&<div className="toast" role="status"><Copy size={16}/>{notice}<button className="icon" aria-label="Dismiss message" onClick={()=>setNotice('')}>×</button></div>}{modal?.kind==='editor'&&<Editor prompt={modal.prompt} busy={false} close={()=>setModal(null)} save={save}/>} {modal?.kind==='params'&&modal.prompt&&<Parameters prompt={modal.prompt} busy={false} close={()=>setModal(null)} copy={async(_,text)=>{await navigator.clipboard.writeText(text);setModal(null);setNotice('Test prompt copied');}}/>}{modal?.kind==='overwrite'&&modal.prompt&&<Overwrite prompt={modal.prompt} busy={false} close={()=>setModal(null)} save={content=>save(modal.prompt!.title,content)}/>}</div>;
}
if(!import.meta.env.DEV)throw new Error('UI preview is development only');
createRoot(document.getElementById('root')!).render(<Preview/>);
