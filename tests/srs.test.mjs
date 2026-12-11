import test from 'node:test';
import assert from 'node:assert/strict';
import { isDue, intervalFor, schedule } from '../src/srs.js';
import { DemoStore } from '../src/storage.js';
const now = Date.parse('2026-12-11T12:00:00Z');
const card = { reviews: 0, interval_minutes: 0, due_at: new Date(now).toISOString() };
test('Новая карточка: 10 минут / 1 час / 1 день', () => {
  assert.equal(intervalFor(card, 'again'), 10);
  assert.equal(intervalFor(card, 'hard'), 60);
  assert.equal(intervalFor(card, 'good'), 1440);
  assert.equal(schedule(card, 'good', now).due_at, '2026-12-12T12:00:00.000Z');
  assert.equal(card.reviews, 0);
});
test('Интервал растёт при успехе и сбрасывается при забывании', () => {
  const learned = { ...card, interval_minutes: 3600 };
  assert.equal(intervalFor(learned, 'good'), 9000);
  assert.equal(intervalFor(learned, 'hard'), 4320);
  assert.equal(intervalFor(learned, 'again'), 10);
  assert.throws(() => intervalFor(card, 'oops'));
});
test('Точная граница повторения включена, будущее исключено', () => {
  assert.equal(isDue(card, now), true);
  assert.equal(isDue(card, now - 1), false);
});
function memoryStorage() { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; }
test('Слова и история переживают пересоздание хранилища; повторный ответ отклоняется', async () => {
  const storage = memoryStorage(); const store = new DemoStore(storage);
  const c = await store.add({ word: 'bloom', definition: 'цвести', language: 'Английский', example: '' });
  assert.equal((await new DemoStore(storage).load()).cards[0].word, 'bloom');
  await store.review(c, 'good');
  await assert.rejects(() => store.review(c, 'again'), /уже изменена/);
  const loaded = await new DemoStore(storage).load();
  assert.equal(loaded.cards[0].reviews, 1); assert.equal(loaded.history.length, 1);
  await store.remove(c.id);
  assert.deepEqual(await store.load(), { cards: [], history: [] });
});
test('Повреждённые данные и ошибка записи не маскируются', async () => {
  const broken = new DemoStore({ getItem: () => '{broken', setItem: () => assert.fail('Данные не должны перезаписываться') });
  await assert.rejects(() => broken.load(), /не перезаписаны/);
  const full = new DemoStore({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } });
  await assert.rejects(() => full.add({ word: 'a' }), /не разрешил сохранение/);
});
