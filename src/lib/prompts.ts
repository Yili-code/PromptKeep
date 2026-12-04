import {addDoc,collection,doc,updateDoc,deleteDoc,increment,serverTimestamp} from 'firebase/firestore';
import {db} from './firebase';
const path=(uid:string)=>collection(db!,'users',uid,'prompts');
export const createPrompt=(uid:string,title:string,content:string,description:string='')=>addDoc(path(uid),{title:title.trim(),description:description.trim(),content,useCount:0,lastUsedAt:null,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
export const editPrompt=(uid:string,id:string,title:string,content:string,description?:string)=>updateDoc(doc(path(uid),id),{title:title.trim(),content,...(description===undefined?{}:{description:description.trim()}),updatedAt:serverTimestamp()});
export const overwritePrompt=(uid:string,id:string,content:string)=>updateDoc(doc(path(uid),id),{content,updatedAt:serverTimestamp()});
export const recordUse=(uid:string,id:string)=>updateDoc(doc(path(uid),id),{useCount:increment(1),lastUsedAt:serverTimestamp()});
export const removePrompt=(uid:string,id:string)=>deleteDoc(doc(path(uid),id));
