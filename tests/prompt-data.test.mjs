import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Exercise the real persistence functions with a recording transport; no credentials or network.
// Firestore authorization is tested separately in rules.integration.ts.
const firestore='data:text/javascript,'+encodeURIComponent(`
 export const collection=(_, ...parts)=>parts.join('/');
 export const doc=(path,id)=>path+'/'+id;
 export const serverTimestamp=()=>({serverTimestamp:true});
 export const increment=n=>({increment:n});
 export const addDoc=(ref,data)=>Promise.resolve({kind:'add',ref,data});
 export const updateDoc=(ref,data)=>Promise.resolve({kind:'update',ref,data});
 export const deleteDoc=ref=>Promise.resolve({kind:'delete',ref});
`);
const hooks=registerHooks({resolve(specifier,context,next){
 if(context.parentURL?.endsWith('/src/lib/prompts.ts')){
  if(specifier==='firebase/firestore')return {url:firestore,shortCircuit:true};
  if(specifier==='./firebase')return {url:'data:text/javascript,export const db={};',shortCircuit:true};
 }
 return next(specifier,context);
}});
const {createPrompt,editPrompt,overwritePrompt,recordUse}=await import('../src/lib/prompts.ts');
hooks.deregister();

test('description is separate metadata; creation preserves exact command content',async()=>{
 const content='  # 內文\n{{topic}} 🖤\r\n';
 const result=await createPrompt('owner',' 標題 ',content,'  提案前使用，找出風險  ');
 assert.equal(result.ref,'users/owner/prompts');
 assert.equal(result.data.title,'標題');
 assert.equal(result.data.description,'提案前使用，找出風險');
 assert.equal(result.data.content,content);
 assert.equal(result.data.useCount,0);
 assert.equal(result.data.lastUsedAt,null);
});

test('editing description never overwrites statistics or creation time',async()=>{
 const {data}=await editPrompt('owner','one','title','body','  新說明  ');
 assert.deepEqual(Object.keys(data).sort(),['content','description','title','updatedAt']);
 assert.equal(data.description,'新說明');
 assert.equal((await editPrompt('owner','one','title','body','')).data.description,'');
});

test('legacy calls omit description updates and legacy creates allow an empty description',async()=>{
 assert.equal(Object.hasOwn((await editPrompt('owner','one','title','body')).data,'description'),false);
 assert.equal((await createPrompt('owner','title','body')).data.description,'');
});

test('clipboard overwrite and copy statistics do not write description or title',async()=>{
 const overwrite=await overwritePrompt('owner','one','replacement');
 assert.equal(overwrite.ref,'users/owner/prompts/one');
 assert.deepEqual(Object.keys(overwrite.data).sort(),['content','updatedAt']);
 const use=await recordUse('owner','one');
 assert.deepEqual(Object.keys(use.data).sort(),['lastUsedAt','useCount']);
 assert.deepEqual(use.data.useCount,{increment:1});
});
