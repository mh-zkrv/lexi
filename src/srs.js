export function isDue(card, now = Date.now()) {
  return new Date(card.due_at).getTime() <= now;
}
export function intervalFor(card, rating) {
  if (!['again', 'hard', 'good'].includes(rating)) throw new Error('Неизвестная оценка');
  const previous = Number(card.interval_minutes) || 0;
  if (rating === 'again') return 10;
  if (rating === 'hard') return Math.max(60, Math.round(previous * 1.2));
  return Math.max(1440, Math.round(previous * 2.5));
}
export function schedule(card, rating, now = Date.now()) {
  const minutes = intervalFor(card, rating);
  return { ...card, interval_minutes: minutes, reviews: card.reviews + 1,
    due_at: new Date(now + minutes * 60_000).toISOString() };
}
export function intervalLabel(minutes) {
  if (minutes < 60) return `${minutes} мин`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} ч`;
  return `${Math.round(minutes / 1440 * 10) / 10} дн`;
}
