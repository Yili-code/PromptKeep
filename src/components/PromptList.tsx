import {useEffect,useRef} from 'react';
import {Copy,Pencil,ClipboardPaste,MoreHorizontal,Trash2} from 'lucide-react';
import {extractParams} from '../lib/template';
import type {Prompt} from '../types/prompt';

interface Props {
 items:Prompt[];
 disabled:boolean;
 onCopy:(prompt:Prompt)=>void;
 onEdit:(prompt:Prompt)=>void;
 onOverwrite:(prompt:Prompt)=>void;
 onDelete:(prompt:Prompt)=>void;
}

export default function PromptList({items,disabled,onCopy,onEdit,onOverwrite,onDelete}:Props){
 const root=useRef<HTMLElement>(null);
 useEffect(()=>{
  const dismiss=(event:PointerEvent)=>{
   root.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu=>{
    if(!menu.contains(event.target as Node))menu.open=false;
   });
  };
  const escape=(event:KeyboardEvent)=>{
   if(event.key!=='Escape')return;
   root.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu=>{
    menu.open=false;menu.querySelector<HTMLElement>('summary')?.focus();
   });
  };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);};
 },[]);

 return <section ref={root} className="prompt-list" aria-label="指令列表">
  {items.map(prompt=>{
   const params=extractParams(prompt.content);
   return <article className="prompt-row" key={prompt.id}>
    <div className="prompt-info">
     <h2 title={prompt.title}>{prompt.title}</h2>
     {prompt.description?.trim()&&<p className="prompt-description">{prompt.description}</p>}
     <div className="prompt-meta">
      <span>使用 {prompt.useCount.toLocaleString()} 次</span>
      <span className="meta-separator" aria-hidden="true">·</span>
      <span>{prompt.lastUsedAt?'最近 '+prompt.lastUsedAt.toDate().toLocaleDateString('zh-TW',{month:'numeric',day:'numeric'}):'尚未使用'}</span>
      {params.length>0&&<><span className="meta-separator" aria-hidden="true">·</span><span className="parameter-label" title={params.join('、')}>{params.length} 個參數</span></>}
     </div>
    </div>
    <div className="prompt-actions">
     <button className="copy-button" disabled={disabled} onClick={()=>onCopy(prompt)}><Copy size={16}/>{params.length?'填寫並複製':'複製指令'}</button>
     <button className="action-secondary" aria-label={'編輯 '+prompt.title} disabled={disabled} onClick={()=>onEdit(prompt)}><Pencil size={16}/><span>編輯</span></button>
     <button className="action-secondary" aria-label={'從剪貼簿覆蓋 '+prompt.title} title="從剪貼簿覆蓋" disabled={disabled} onClick={()=>onOverwrite(prompt)}><ClipboardPaste size={16}/><span>覆蓋</span></button>
     <details className="prompt-menu" onToggle={event=>{
      if(event.currentTarget.open&&disabled)event.currentTarget.open=false;
     }}>
      <summary aria-label={'更多操作 '+prompt.title} title="更多操作" aria-disabled={disabled} onClick={event=>{if(disabled)event.preventDefault();}}><MoreHorizontal size={19}/></summary>
      <div className="prompt-menu-panel">
       <button className="danger" aria-label="刪除指令" disabled={disabled} onClick={event=>{const menu=event.currentTarget.closest('details');if(menu){menu.open=false;menu.querySelector('summary')?.focus();}onDelete(prompt);}}><Trash2 size={16}/>刪除指令</button>
      </div>
     </details>
    </div>
   </article>;
  })}
 </section>;
}
