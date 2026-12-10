import {initializeApp} from 'firebase/app';
import {getAuth,browserLocalPersistence,setPersistence,connectAuthEmulator} from 'firebase/auth';
import {initializeFirestore,memoryLocalCache,connectFirestoreEmulator} from 'firebase/firestore';
import {localPreview} from './previewStore';
const e=import.meta.env;
export const configured=!!(e.VITE_FIREBASE_API_KEY&&e.VITE_FIREBASE_PROJECT_ID&&e.VITE_FIREBASE_APP_ID&&e.VITE_FIREBASE_AUTH_DOMAIN);
const app=configured&&!localPreview?initializeApp({apiKey:e.VITE_FIREBASE_API_KEY,authDomain:e.VITE_FIREBASE_AUTH_DOMAIN,projectId:e.VITE_FIREBASE_PROJECT_ID,appId:e.VITE_FIREBASE_APP_ID}):null;
export const auth=app?getAuth(app):null;
export const db=app?initializeFirestore(app,{localCache:memoryLocalCache()}):null;
export const persistenceReady=auth?setPersistence(auth,browserLocalPersistence).catch(()=>undefined):Promise.resolve();
export const usingEmulators=import.meta.env.DEV&&e.VITE_USE_EMULATORS==='true';
if(usingEmulators&&auth&&db){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);}
