// Проверка публичного API без создания аккаунта и без секретных ключей.
import assert from 'node:assert/strict';
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
assert.ok(url && key, 'Укажите параметры Supabase в .env');
for (const table of ['cards','reviews']) {
  const result = await fetch(`${url}/rest/v1/${table}?select=*`, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
  assert.ok([401,403].includes(result.status), `Анонимный доступ к ${table}: ожидался запрет, получен ${result.status}`);
  console.log(`${table}: анонимное чтение запрещено (HTTP ${result.status})`);
}
const settingsResponse = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
assert.equal(settingsResponse.status,200);
const settings = await settingsResponse.json();
assert.equal(settings.external.email,true,'Email-вход должен быть включён');
assert.equal(settings.mailer_autoconfirm,false,'Подтверждение email должно оставаться включённым');
console.log('Auth: email-вход и подтверждение email включены');
