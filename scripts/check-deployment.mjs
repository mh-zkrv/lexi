import assert from 'node:assert/strict';
const origin = process.argv[2] || 'https://lexi-flax-six.vercel.app';
const home = await fetch(origin, { signal: AbortSignal.timeout(15000) });
assert.equal(home.status, 200, 'Главная страница должна отвечать HTTP 200');
assert.match(await home.text(), /Lexi — слова, которые остаются/);
assert.match(home.headers.get('content-security-policy') || '', /script-src 'self'/);
assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
for (const file of ['styles.css','app.js','srs.js','storage.js','supabase.js','favicon.svg','config.js']) {
  const response = await fetch(`${origin}/${file}`, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, `${file} должен загружаться`);
  const body = await response.text();
  if (file === 'config.js') {
    assert.match(body,/https:\/\/entddobhuxaawpchjfwk\.supabase\.co/);
    assert.match(body,/sb_publishable_/);
    assert.doesNotMatch(body,/sb_secret_|service_role/);
    if (process.argv[3]) {
      const config = JSON.parse(body.replace(/^export default\s*/, '').replace(/;\s*$/, ''));
      assert.equal(config.revision, process.argv[3], 'Опубликованная версия должна совпадать с проверяемым коммитом GitHub');
    }
  }
}
console.log(`${origin}: HTTP 200, все 7 ресурсов доступны, заголовки безопасности и публичная конфигурация Supabase проверены`);
