type AuthEvents={notifyLogout:()=>void;close:()=>void};
/** Transient logout notification only. No identities, tokens or private content. */
export function connectAuthEvents(onLogout:()=>void):AuthEvents {
 const name='promptkeep-auth-events';
 if(typeof BroadcastChannel!=='undefined'){
  const channel=new BroadcastChannel(name);
  const receive=(event:MessageEvent)=>{if(event.data==='signed-out')onLogout();};
  channel.addEventListener('message',receive);
  return {notifyLogout:()=>channel.postMessage('signed-out'),close:()=>{channel.removeEventListener('message',receive);channel.close();}};
 }
 if(typeof window!=='undefined'){
  const receive=(event:StorageEvent)=>{if(event.key===name&&event.newValue)onLogout();};
  window.addEventListener('storage',receive);
  return {notifyLogout:()=>{try{localStorage.setItem(name,String(Date.now()));localStorage.removeItem(name);}catch{/* No cross-tab transport is available. */}},close:()=>window.removeEventListener('storage',receive)};
 }
 return {notifyLogout:()=>{},close:()=>{}};
}
