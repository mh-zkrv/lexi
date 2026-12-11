import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
export async function build() {
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
  if (Boolean(url) !== Boolean(key)) throw new Error('Укажите оба параметра Supabase.');
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) throw new Error('Некорректный SUPABASE_URL.');
  if (key.startsWith('sb_secret_')) throw new Error('Secret ключ нельзя публиковать.');
  if (key.startsWith('eyJ')) {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    if (payload.role !== 'anon') throw new Error('Разрешён только публичный anon ключ.');
  } else if (key && !key.startsWith('sb_publishable_')) throw new Error('Нужен publishable или anon ключ.');
  await mkdir(path.join(root, 'dist'), { recursive: true });
  for (const name of ['index.html', 'styles.css', 'app.js', 'srs.js', 'storage.js', 'supabase.js', 'favicon.svg']) {
    await copyFile(path.join(root, 'src', name), path.join(root, 'dist', name));
  }
  const revision = process.env.VERCEL_GIT_COMMIT_SHA || null;
  await writeFile(path.join(root, 'dist/config.js'), `export default ${JSON.stringify({ url: url.replace(/\/$/, ''), key, revision })};\n`);
  console.log(`Сборка готова: ${url ? 'Supabase' : 'локальный деморежим'} · dist/`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
