import {beforeAll,afterAll,beforeEach,describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds,type RulesTestEnvironment} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,deleteDoc,serverTimestamp,increment,onSnapshot} from 'firebase/firestore';
let env:RulesTestEnvironment;
const data=()=>({title:'測試指令',content:'# 原文\n  中文 🖤\r\n'.repeat(1200),useCount:0,lastUsedAt:null,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
beforeAll(async()=>{env=await initializeTestEnvironment({projectId:'demo-promptkeep',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}});});
beforeEach(()=>env.clearFirestore());afterAll(()=>env.cleanup());
describe('Firestore authorization and field integrity',()=>{
 it('description is optional for old documents and round-trips for new documents',async()=>{
  const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/description');
  await assertSucceeds(setDoc(ref,{...data(),description:'準備提案時，檢查風險'}));
  expect((await getDoc(ref)).data()?.description).toBe('準備提案時，檢查風險');
  await assertSucceeds(updateDoc(ref,{description:'',updatedAt:serverTimestamp()}));
 });
 it('adding a description to an old document preserves command content and history',async()=>{
  const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/legacy');
  await assertSucceeds(setDoc(ref,data()));
  await updateDoc(ref,{useCount:increment(1),lastUsedAt:serverTimestamp()});
  const before=(await getDoc(ref)).data()!;
  await assertSucceeds(updateDoc(ref,{description:'使用時機與效果',updatedAt:serverTimestamp()}));
  const after=(await getDoc(ref)).data()!;
  for(const key of ['title','content','useCount','lastUsedAt','createdAt'])expect(after[key]).toEqual(before[key]);
  await assertSucceeds(updateDoc(ref,{content:'新版內文',updatedAt:serverTimestamp()}));
  expect((await getDoc(ref)).data()?.description).toBe('使用時機與效果');
  await assertSucceeds(updateDoc(ref,{useCount:increment(1),lastUsedAt:serverTimestamp()}));
 });
 it('rejects invalid descriptions and cross-account description writes',async()=>{
  const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/description');
  for(const description of [null,42,'說'.repeat(301)])await assertFails(setDoc(ref,{...data(),description}));
  await assertSucceeds(setDoc(ref,{...data(),description:'🖤'.repeat(300)}));
  await assertFails(updateDoc(ref,{description:'說'.repeat(301),updatedAt:serverTimestamp()}));
  const other=doc(env.authenticatedContext('b').firestore(),'users/a/prompts/description');
  await assertFails(updateDoc(other,{description:'attack',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(ref,{description:'valid',useCount:100,updatedAt:serverTimestamp()}));
 });
 it('A02 rejects unauthenticated reads and writes',async()=>{const ref=doc(env.unauthenticatedContext().firestore(),'users/a/prompts/one');await assertFails(getDoc(ref));await assertFails(setDoc(ref,data()));});
 it('A03 permits owner and blocks another account reading/writing/deleting',async()=>{const a=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');await assertSucceeds(setDoc(a,data()));await assertSucceeds(getDoc(a));const b=doc(env.authenticatedContext('b').firestore(),'users/a/prompts/one');await assertFails(getDoc(b));await assertFails(updateDoc(b,{content:'attack',updatedAt:serverTimestamp()}));await assertFails(deleteDoc(b));});
 it('D01 round-trips exact long Unicode content',async()=>{const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');const d=data();await assertSucceeds(setDoc(ref,d));expect((await getDoc(ref)).data()?.content).toBe(d.content);});
 it('D02 preserves statistics and creation time while editing and overwriting',async()=>{const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');await setDoc(ref,data());await assertSucceeds(updateDoc(ref,{useCount:increment(1),lastUsedAt:serverTimestamp()}));const before=(await getDoc(ref)).data()!;await assertSucceeds(updateDoc(ref,{content:'新版',updatedAt:serverTimestamp()}));const after=(await getDoc(ref)).data()!;expect(after.title).toEqual(before.title);expect(after.createdAt).toEqual(before.createdAt);expect(after.useCount).toBe(1);expect(after.lastUsedAt).toEqual(before.lastUsedAt);await assertSucceeds(updateDoc(ref,{title:'新標題',content:'新內文',updatedAt:serverTimestamp()}));});
 it('S01 allows only atomic +1 and rejects tampering with fields',async()=>{const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');await setDoc(ref,data());await assertFails(updateDoc(ref,{useCount:99,lastUsedAt:serverTimestamp()}));await assertFails(updateDoc(ref,{createdAt:serverTimestamp()}));await assertFails(updateDoc(ref,{extra:'bad'}));await assertSucceeds(updateDoc(ref,{useCount:increment(1),lastUsedAt:serverTimestamp()}));});
 it('D05 rejects overlimit bytes and malformed documents',async()=>{const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');await assertFails(setDoc(ref,{...data(),title:''}));await assertFails(setDoc(ref,{...data(),content:'中'.repeat(280000)}));await assertFails(setDoc(ref,{...data(),useCount:1}));});
 it('D04 owner may delete',async()=>{const ref=doc(env.authenticatedContext('a').firestore(),'users/a/prompts/one');await setDoc(ref,data());await assertSucceeds(deleteDoc(ref));expect((await getDoc(ref)).exists()).toBe(false);});
});

it('S02 two independent same-account sessions receive create, edit, overwrite and delete',async()=>{
 const a=doc(env.authenticatedContext('sync').firestore(),'users/sync/prompts/live');
 const b=doc(env.authenticatedContext('sync').firestore(),'users/sync/prompts/live');
 async function observe(predicate:(d:any)=>boolean,action:()=>Promise<unknown>){
  let unsubscribe=()=>{};let timer:ReturnType<typeof setTimeout>;
  const seen=new Promise<void>((resolve,reject)=>{timer=setTimeout(()=>reject(new Error('Realtime synchronization timed out')),5000);unsubscribe=onSnapshot(b,s=>{if(predicate(s.exists()?s.data():null))resolve();},reject);});
  try{await Promise.all([seen,action()]);}finally{unsubscribe();clearTimeout(timer!);}
 }
 await observe(d=>d?.content==='created',()=>setDoc(a,{...data(),content:'created'}));
 await observe(d=>d?.title==='edited',()=>updateDoc(a,{title:'edited',updatedAt:serverTimestamp()}));
 await observe(d=>d?.content==='overwritten',()=>updateDoc(a,{content:'overwritten',updatedAt:serverTimestamp()}));
 await Promise.all([updateDoc(a,{useCount:increment(1),lastUsedAt:serverTimestamp()}),updateDoc(b,{useCount:increment(1),lastUsedAt:serverTimestamp()})]);
 expect((await getDoc(a)).data()?.useCount).toBe(2);
 await observe(d=>d===null,()=>deleteDoc(a));
});
