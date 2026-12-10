export const MAX_BYTES=800*1024;
export const MAX_DESCRIPTION_CHARS=300;
const pattern=/\{\{([^{}\r\n]+)\}\}/g;
export function extractParams(content:string):string[]{return [...new Set([...content.matchAll(pattern)].map(m=>m[1].trim()).filter(Boolean))];}
export function renderPrompt(content:string, values:Record<string,string>):string{return content.replace(pattern,(match,raw:string)=>{const key=raw.trim();return key&&Object.prototype.hasOwnProperty.call(values,key)?values[key]:match;});}
export function validate(title:string,content:string,description:string=''):string {if(!title.trim())return 'Enter a title.';if([...title.trim()].length>120)return 'Use 120 characters or fewer for the title.';if(!content.trim())return 'Enter some prompt text.';if(new TextEncoder().encode(content).length>MAX_BYTES)return 'Keep prompt text at or below 800 KiB.';if([...description.trim()].length>MAX_DESCRIPTION_CHARS)return 'Use 300 characters or fewer for the description.';return '';}
