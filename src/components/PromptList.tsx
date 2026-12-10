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

 return <section ref={root} className="prompt-list" aria-label="Prompt list">
  {items.map(prompt=>{
   const params=extractParams(prompt.content);
   return <article className="prompt-row" key={prompt.id}>
    <div className="prompt-info">
     <h2 title={prompt.title}>{prompt.title}</h2>
     {prompt.description?.trim()&&<p className="prompt-description">{prompt.description}</p>}
     <div className="prompt-meta">
      <span>{prompt.useCount.toLocaleString('en-US')} {prompt.useCount===1?'use':'uses'}</span>
      <span className="meta-separator" aria-hidden="true">·</span>
      <span>{prompt.lastUsedAt?'Last used '+prompt.lastUsedAt.toDate().toLocaleDateString('en-US',{month:'numeric',day:'numeric'}):'Never used'}</span>
      {params.length>0&&<><span className="meta-separator" aria-hidden="true">·</span><span className="parameter-label" title={params.join(', ')}>{params.length} {params.length===1?'parameter':'parameters'}</span></>}
     </div>
    </div>
    <div className="prompt-actions">
     <button className="copy-button" disabled={disabled} onClick={()=>onCopy(prompt)}><Copy size={16}/>{params.length?'Fill and copy':'Copy prompt'}</button>
     <button className="action-secondary" aria-label={'Edit '+prompt.title} disabled={disabled} onClick={()=>onEdit(prompt)}><Pencil size={16}/><span>Edit</span></button>
     <button className="action-secondary" aria-label={'Replace from clipboard '+prompt.title} title="Replace from clipboard" disabled={disabled} onClick={()=>onOverwrite(prompt)}><ClipboardPaste size={16}/><span>Replace</span></button>
     <details className="prompt-menu" onToggle={event=>{
      if(event.currentTarget.open&&disabled)event.currentTarget.open=false;
     }}>
      <summary aria-label={'More actions '+prompt.title} title="More actions" aria-disabled={disabled} onClick={event=>{if(disabled)event.preventDefault();}}><MoreHorizontal size={19}/></summary>
      <div className="prompt-menu-panel">
       <button className="danger" aria-label="Delete prompt" disabled={disabled} onClick={event=>{const menu=event.currentTarget.closest('details');if(menu){menu.open=false;menu.querySelector('summary')?.focus();}onDelete(prompt);}}><Trash2 size={16}/>Delete prompt</button>
      </div>
     </details>
    </div>
   </article>;
  })}
 </section>;
}
