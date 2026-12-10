import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({plugins:[react(),tailwindcss(),VitePWA({registerType:'prompt',includeAssets:['icons/*.png'],manifest:{name:'PromptKeep',short_name:'PromptKeep',description:'A private library for prompts and links across devices.',display:'standalone',start_url:'/',scope:'/',theme_color:'#09090b',background_color:'#09090b',icons:[{src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icons/icon-512.png',sizes:'512x512',type:'image/png'},{src:'/icons/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]},workbox:{globPatterns:['**/*.{js,css,html,png,webmanifest}'],navigateFallbackDenylist:[/^\/__\//],runtimeCaching:[],cleanupOutdatedCaches:true}})]});
