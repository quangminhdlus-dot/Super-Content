import {build} from 'vite';
import {cp, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const outDir = path.resolve(root, 'dist-embedded');
await build({
  configFile: path.join(root, 'vite.config.ts'),
  root,
  mode: 'web',
  publicDir: false,
  envPrefix: 'SUPER_CONTENT_EMBED_UNUSED_',
  define: {'import.meta.env.BASE_URL': JSON.stringify('./prompter/')},
  build: {
    outDir, emptyOutDir: true, sourcemap: false,
    rollupOptions: {
      input: path.join(root, 'src/hosted.tsx'),
      preserveEntrySignatures: 'strict',
      output: {entryFileNames: 'runtime.js'},
    },
    minify: 'esbuild',
  },
});

const assets = [
  'AI-NOTICES.txt','pcm-capture.js','sherpa-commercial-worker.js','model-assets.js',
  'offline-model.json','vosk-model.json','vendor/sherpa-2.0.3','vendor/vosk-0.0.8',
];
for (const asset of assets) {
  const dest = path.join(outDir, asset);
  await mkdir(path.dirname(dest), {recursive:true});
  await cp(path.join(root, 'public', asset), dest, {recursive:true});
}
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).trim();
await writeFile(path.join(outDir, 'release.json'), JSON.stringify({revision})+'\n');
