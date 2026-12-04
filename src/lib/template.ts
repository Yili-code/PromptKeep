export const MAX_BYTES=800*1024;
export const MAX_DESCRIPTION_CHARS=300;
const pattern=/\{\{([^{}\r\n]+)\}\}/g;
export function extractParams(content:string):string[]{return [...new Set([...content.matchAll(pattern)].map(m=>m[1].trim()).filter(Boolean))];}
export function renderPrompt(content:string, values:Record<string,string>):string{return content.replace(pattern,(match,raw:string)=>{const key=raw.trim();return key&&Object.prototype.hasOwnProperty.call(values,key)?values[key]:match;});}
export function validate(title:string,content:string,description:string=''):string {if(!title.trim())return '請輸入標題';if([...title.trim()].length>120)return '標題最多 120 字元';if(!content.trim())return '指令內文不能只有空白';if(new TextEncoder().encode(content).length>MAX_BYTES)return '指令內文超過 800 KiB 上限';if([...description.trim()].length>MAX_DESCRIPTION_CHARS)return '指令描述最多 300 字元';return '';}
