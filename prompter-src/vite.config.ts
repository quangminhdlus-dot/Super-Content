import { defineConfig,normalizePath } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const runtime=path.dirname(fileURLToPath(import.meta.resolve('@huggingface/transformers')));
const apiRoutes=['/health','/setup','/transcribe','/benchmark','/models','/diagnostics'];
const proxy=Object.fromEntries(apiRoutes.map(route=>[route,{target:'http://127.0.0.1:4173',changeOrigin:false}]));
export default defineConfig(({mode})=>({
  base:mode==='web'?'./':'/',
  plugins:[react()],
  resolve:{alias:{'@ort-runtime':normalizePath(runtime)}},
  server:{proxy:mode==='web'?undefined:proxy},
  preview:{port:5173,proxy:mode==='web'?undefined:proxy},
  worker:{format:'es'},
  build:{target:'es2022',emptyOutDir:mode==='web'},
}));
