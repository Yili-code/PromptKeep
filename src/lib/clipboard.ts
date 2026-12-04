export type CopyResult='copied'|'clipboard-failed'|'statistics-failed'|'account-changed';
/** write starts during the click event, before any database operation or await. */
export async function copyAndRecord(write:()=>Promise<void>,record:()=>Promise<unknown>,isCurrent:()=>boolean=()=>true):Promise<CopyResult>{
 try{await write();}catch{return 'clipboard-failed';}
 if(!isCurrent())return 'account-changed';
 try{await record();return 'copied';}catch{return 'statistics-failed';}
}
