import { isDue, schedule } from './srs.js';
const KEY = 'lexi-demo-v1';
export class DemoStore {
  constructor(storage = localStorage) { this.storage = storage; }
  read() {
    const raw = this.storage.getItem(KEY);
    if (!raw) return { cards: [], history: [] };
    try {
      const data = JSON.parse(raw);
      if (!Array.isArray(data.cards) || !Array.isArray(data.history)) throw new Error();
      return data;
    } catch { throw new Error('Не удалось прочитать сохранённые слова. Данные не перезаписаны.'); }
  }
  write(data) {
    try { this.storage.setItem(KEY, JSON.stringify(data)); }
    catch { throw new Error('Браузер не разрешил сохранение. Освободите место или разрешите хранение данных.'); }
  }
  async load() { return this.read(); }
  async add(input) {
    const data = this.read();
    const card = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString(), due_at: new Date().toISOString(), reviews: 0, interval_minutes: 0 };
    data.cards.unshift(card); this.write(data); return card;
  }
  async review(card, rating) {
    const data = this.read();
    const current = data.cards.find(c => c.id === card.id);
    if (!current || current.reviews !== card.reviews || !isDue(current)) throw new Error('Карточка уже изменена. Обновите тренировку.');
    const next = schedule(current, rating);
    data.cards = data.cards.map(c => c.id === next.id ? next : c);
    data.history.push({ id: crypto.randomUUID(), card_id: card.id, rating, reviewed_at: new Date().toISOString() });
    this.write(data); return next;
  }
  async remove(id) {
    const data = this.read(); data.cards = data.cards.filter(c => c.id !== id);
    data.history = data.history.filter(h => h.card_id !== id); this.write(data);
  }
}
