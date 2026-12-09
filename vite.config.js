import {defineConfig} from 'vite';
export default defineConfig({
  server:{proxy:{'/api':'http://127.0.0.1:8087','/ws':{target:'ws://127.0.0.1:8087',ws:true}}},
  preview:{proxy:{'/api':'http://127.0.0.1:8087','/ws':{target:'ws://127.0.0.1:8087',ws:true}}}
});
