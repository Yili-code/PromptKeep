import type {Prompt} from '../types/prompt';
export type SortMode='recent'|'frequent';
export function sortPrompts(items:Prompt[],mode:SortMode='frequent'):Prompt[]{return [...items].sort((a,b)=>(mode==='frequent'?b.useCount-a.useCount:0)||(b.lastUsedAt?.toMillis()??-1)-(a.lastUsedAt?.toMillis()??-1)||(b.updatedAt?.toMillis()??-1)-(a.updatedAt?.toMillis()??-1)||(a.id<b.id?-1:a.id>b.id?1:0));}
