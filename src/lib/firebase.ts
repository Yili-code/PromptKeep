import {initializeApp} from 'firebase/app';
import {initializeAppCheck,ReCaptchaEnterpriseProvider} from 'firebase/app-check';
import {getAuth,browserLocalPersistence,setPersistence,connectAuthEmulator} from 'firebase/auth';
import {initializeFirestore,memoryLocalCache,connectFirestoreEmulator} from 'firebase/firestore';
import {localPreview} from './previewStore';
const e=import.meta.env;
export const configured=!!(e.VITE_FIREBASE_API_KEY&&e.VITE_FIREBASE_PROJECT_ID&&e.VITE_FIREBASE_APP_ID&&e.VITE_FIREBASE_AUTH_DOMAIN);
const app=configured&&!localPreview?initializeApp({apiKey:e.VITE_FIREBASE_API_KEY,authDomain:e.VITE_FIREBASE_AUTH_DOMAIN,projectId:e.VITE_FIREBASE_PROJECT_ID,appId:e.VITE_FIREBASE_APP_ID}):null;
if(app && e.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY && e.VITE_USE_EMULATORS!=='true'){
  initializeAppCheck(app,{
    provider:new ReCaptchaEnterpriseProvider(e.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY),
    isTokenAutoRefreshEnabled:true,
  });
}
export const auth=app?getAuth(app):null;
export const aiModel=app && e.VITE_LINK_AI_MODEL && e.VITE_USE_EMULATORS!=='true'
  ? { app, model: e.VITE_LINK_AI_MODEL as string } : null;
export const db=app?initializeFirestore(app,{localCache:memoryLocalCache()}):null;
export const persistenceReady=auth?setPersistence(auth,browserLocalPersistence).catch(()=>undefined):Promise.resolve();
export const usingEmulators=import.meta.env.DEV&&e.VITE_USE_EMULATORS==='true';
if(usingEmulators&&auth&&db){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);}
