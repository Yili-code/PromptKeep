import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractParams,renderPrompt,validate,MAX_BYTES} from '../src/lib/template.ts';
import {sortPrompts} from '../src/lib/sort.ts';
import {copyAndRecord} from '../src/lib/clipboard.ts';
import {connectAuthEvents} from '../src/lib/authSync.ts';

test('description is optional, accepts Unicode and enforces a 300-character limit',()=>{
 assert.equal(validate('title','body'),'');
 assert.equal(validate('title','body','   '),'');
 assert.equal(validate('title','body','🖤'.repeat(300)),'');
 assert.ok(validate('title','body','說'.repeat(301)));
});
test('T02 parameters deduplicate in first-appearance order and ignore invalid names',()=>{assert.deepEqual(extractParams('{{ B }} {{A}} {{B}} {{ }} {{x\ny}} {{}}'),['B','A']);});
test('T03 callback replacement preserves multiline, special values, and non-recursive braces',()=>{const v=Object.assign(Object.create(null),{x:'\n $& $1 {{y}} \n',y:'Y',__proto__:'not copied'});Object.defineProperty(v,'__proto__',{value:'special',enumerable:true});assert.equal(renderPrompt('{{ x }}|{{x}}|{{y}}|{{__proto__}}|{{ }}',v),'\n $& $1 {{y}} \n|\n $& $1 {{y}} \n|Y|special|{{ }}');});
test('T01 unchanged Markdown and Unicode are preserved',()=>{const text='# 真實標題\n\n  縮排\t中文 🖤\r\n```cpp\nint x;\n```';assert.equal(renderPrompt(text,{}),text);});
test('D01 long 10000+ character prompt remains exact',()=>{const text='  # 指令🖤\r\n\n'.repeat(2000);assert.ok(text.length>10000);assert.equal(validate('長指令',text),'');assert.equal(renderPrompt(text,{}),text);});
test('D05 validates whitespace title/content, title limit, UTF8 byte limit',()=>{assert.ok(validate(' ','x'));assert.ok(validate('title',' \r\n'));assert.ok(validate('x'.repeat(121),'x'));assert.equal(validate('x','a'.repeat(MAX_BYTES)),'');assert.ok(validate('x','中'.repeat(Math.floor(MAX_BYTES/3)+1)));});
const ts=n=>({toMillis:()=>n});const p=(id,count,last,updated)=>({id,title:id,content:'text',useCount:count,lastUsedAt:last===null?null:ts(last),updatedAt:ts(updated),createdAt:ts(0)});
test('S01 recent order: null last, update and ID stable tie breaks, immutable input',()=>{const items=[p('z',8,null,9),p('b',1,3,7),p('a',9,3,7),p('c',0,3,8)];assert.deepEqual(sortPrompts(items,'recent').map(p=>p.id),['c','a','b','z']);assert.equal(items[0].id,'z');});
test('S01 frequent order: count then recency, unresolved timestamps supported',()=>{assert.deepEqual(sortPrompts([p('a',2,null,1),p('b',3,0,1),p('c',2,2,1)],'frequent').map(p=>p.id),['b','c','a']);});
test('T02 no prototype inherited values are inserted',()=>{assert.equal(renderPrompt('{{constructor}} {{missing}}',{}),'{{constructor}} {{missing}}');});
test('T04 clipboard failure never increments usage',async()=>{let count=0;assert.equal(await copyAndRecord(()=>Promise.reject(new Error('denied')),async()=>count++),'clipboard-failed');assert.equal(count,0);});
test('T04 successful clipboard with failed statistics is separate and not retried',async()=>{let tries=0;assert.equal(await copyAndRecord(async()=>{},async()=>{tries++;throw new Error('offline');}),'statistics-failed');assert.equal(tries,1);});
test('T01 clipboard starts synchronously and statistics wait for success',async()=>{const events=[];let finish;const pending=new Promise(r=>finish=r);const result=copyAndRecord(()=>{events.push('write');return pending;},async()=>events.push('record'));assert.deepEqual(events,['write']);finish();assert.equal(await result,'copied');assert.deepEqual(events,['write','record']);});
test('S03 account change while copying does not update old-account statistics',async()=>{let count=0;assert.equal(await copyAndRecord(async()=>{},async()=>count++,()=>false),'account-changed');assert.equal(count,0);});
test('S03 logout reaches another tab without echo or private data',async()=>{let ownCalls=0,otherCalls=0,resolve;const received=new Promise(r=>resolve=r);const own=connectAuthEvents(()=>ownCalls++);const other=connectAuthEvents(()=>{otherCalls++;resolve();});const timer=setTimeout(()=>resolve('timeout'),2000);try{own.notifyLogout();assert.notEqual(await received,'timeout');assert.equal(ownCalls,0);assert.equal(otherCalls,1);}finally{clearTimeout(timer);own.close();other.close();}});
