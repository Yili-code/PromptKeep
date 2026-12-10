import type {Timestamp} from 'firebase/firestore';
export interface Prompt {id:string;title:string;description?:string;categoryId?:string|null;content:string;useCount:number;lastUsedAt:Timestamp|null;createdAt:Timestamp|null;updatedAt:Timestamp|null;}
