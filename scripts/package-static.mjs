// Пакет для загрузки через Vercel Choose a folder, без GitHub и секретов.
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build, root } from './build.mjs';
await build();
const target = path.join(root, 'deployment', 'lexi');
await mkdir(target, { recursive: true });
for (const file of ['index.html','app.js','styles.css','srs.js','storage.js','supabase.js','favicon.svg','config.js']) {
  await copyFile(path.join(root, 'dist', file), path.join(target, file));
}
const config = JSON.parse(await readFile(path.join(root,'vercel.json'), 'utf8'));
await writeFile(path.join(target,'vercel.json'), JSON.stringify({ framework: null, buildCommand: null, outputDirectory: '.', headers: config.headers },null,2));
console.log('Готово к загрузке: deployment/lexi (статические файлы и публичная конфигурация)');
