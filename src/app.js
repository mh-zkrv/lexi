import config from './config.js';
import { DemoStore } from './storage.js';
import { CloudStore } from './supabase.js';
import { isDue, intervalFor, intervalLabel } from './srs.js';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cloud = config.url && config.key ? new CloudStore(config) : null;
cloud?.restore();
const demo = new DemoStore();
let store = cloud?.session ? cloud : demo;
let cards = [], history = [], view = 'today', session = null, busy = false, pendingDelete = null, toastTimer;
function toast(message) { $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 5000); }
const localDay = date => new Date(date).toLocaleDateString('sv-SE');
const dueCards = () => cards.filter(c => isDue(c)).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
function when(card) {
  if (isDue(card)) return 'Пора повторить';
  const d = new Date(card.due_at);
  return localDay(d) === localDay(Date.now()) ? `Сегодня, ${d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleDateString('ru', { day: 'numeric', month: 'short' });
}
function wordList(items, emptyText = 'Здесь пока нет слов. Добавьте первое — оно сразу появится в тренировке.') {
  if (!items.length) return `<div class="empty">${emptyText}</div>`;
  return `<div class="word-list">${items.map(c => `<div class="word-row"><div><b>${esc(c.word)}</b><small>${esc(c.language)}</small></div><div class="word-definition">${esc(c.definition)}</div><span class="word-status ${isDue(c) ? 'ready' : ''}">${when(c)}</span><button class="delete-word" data-delete="${esc(c.id)}" aria-label="Удалить ${esc(c.word)}">×</button></div>`).join('')}</div>`;
}
function render() {
  $('#total').textContent = cards.length;
  $('#due').textContent = dueCards().length;
  $('#nav-count').textContent = dueCards().length;
  $('#reviewed').textContent = history.filter(h => localDay(h.reviewed_at) === localDay(Date.now())).length;
  $('#recent-list').innerHTML = wordList(cards.slice(0, 3));
  const selected = $('#language-filter').value;
  $('#language-filter').innerHTML = '<option value="">Все языки</option>' + [...new Set(cards.map(c => c.language))].sort().map(l => `<option ${l === selected ? 'selected' : ''}>${esc(l)}</option>`).join('');
  renderDictionary(); renderPractice(); renderProgress(); renderAccount();
}
function renderAccount() {
  const loggedIn = store === cloud;
  $('#account-title').textContent = loggedIn ? cloud.session.user.email : 'Личное пространство';
  $('#account-mode').textContent = loggedIn ? 'Синхронизация · Supabase' : 'Демо · на этом устройстве';
  $('#mode-banner').firstElementChild.textContent = loggedIn ? 'Слова и прогресс сохраняются в вашем аккаунте.' : 'Деморежим: слова и прогресс хранятся только в этом браузере.';
  $('#connect').textContent = loggedIn ? 'Мой аккаунт' : cloud ? 'Войти и синхронизировать' : 'Об аккаунте';
}
function renderDictionary() {
  const query = $('#search').value.trim().toLocaleLowerCase();
  const language = $('#language-filter').value;
  const filtered = cards.filter(c => (!language || c.language === language) && `${c.word} ${c.definition}`.toLocaleLowerCase().includes(query));
  $('#dictionary-list').innerHTML = wordList(filtered, cards.length ? 'Ничего не найдено. Попробуйте другой запрос или язык.' : undefined);
}
function renderPractice() {
  $('.recent-section').hidden = Boolean(session);
  const target = $('#practice-content');
  if (!session) {
    const due = dueCards();
    const next = [...cards].sort((a, b) => new Date(a.due_at) - new Date(b.due_at))[0];
    target.innerHTML = `<div class="practice-welcome"><div class="cards-art" aria-hidden="true"></div><h2>${due.length ? 'Подарите словам 5 минут' : cards.length ? 'На сегодня всё вовремя' : 'Ваше первое слово — начало'}</h2><p>${due.length ? `К повторению: ${due.length}. Вспомните знакомые слова и сделайте их частью своего языка.` : cards.length ? `Все карточки повторены. Следующее повторение: ${esc(when(next).toLowerCase())}.` : 'Сохраните слово, которое хочется запомнить. Мы поможем возвращаться к нему вовремя.'}</p><button class="primary" id="${due.length ? 'start-session' : 'first-word'}">${due.length ? 'Начать тренировку' : 'Добавить слово'}</button>${!cards.length ? '<br><button id="sample-words" class="text-button demo-sample">Попробовать на 5 примерах</button>' : ''}<div class="practice-meta">${due.length ? 'Без спешки · В вашем темпе' : 'Маленькая привычка с большим будущим'}</div></div>`;
    return;
  }
  const card = session.queue[session.index];
  if (!card) {
    target.innerHTML = `<div class="practice-welcome"><div class="finish-icon">✓</div><h2>Ещё немного ближе к цели</h2><p>Вы повторили ${session.index} карточек. Следующие повторения уже запланированы. Забытые слова вернутся через 10 минут.</p><button id="finish-session" class="primary">Отлично, до следующего раза</button><div class="practice-meta">Регулярность важнее идеального ответа</div></div>`; return;
  }
  target.innerHTML = `<div class="session-progress"><span style="width:${session.index / session.queue.length * 100}%"></span></div><div class="flashcard"><div class="flashcard-top"><span>${esc(card.language)}</span><span>${session.index + 1} / ${session.queue.length}</span></div><h2>${esc(card.word)}</h2>${session.revealed ? `<div class="answer">${esc(card.definition)}</div>${card.example ? `<div class="example">${esc(card.example)}</div>` : ''}<div class="ratings">${[['again', 'Не помню'], ['hard', 'Трудно'], ['good', 'Помню']].map(([r, label]) => `<button class="rating" data-rating="${r}" ${busy ? 'disabled' : ''}>${label}<small>${intervalLabel(intervalFor(card, r))}</small></button>`).join('')}</div>` : '<p class="recall-hint">Попробуйте вспомнить значение до подсказки.</p><button id="reveal" class="primary">Показать ответ</button>'}<button id="exit-session" class="text-button">Завершить тренировку</button></div>`;
}
function renderProgress() {
  const counts = ['again', 'hard', 'good'].map(r => history.filter(h => h.rating === r).length);
  $('#progress-summary').textContent = `Слов в словаре: ${cards.length}. Сохранённых повторений: ${history.length}.`;
  const days = Array.from({ length: 7 }, (_, i) => { const day = new Date(); day.setDate(day.getDate() - 6 + i); return { day, count: history.filter(h => localDay(h.reviewed_at) === localDay(day)).length }; });
  const max = Math.max(1, ...days.map(d => d.count));
  $('#week-chart').innerHTML = days.map(({ day, count }) => `<div class="chart-day"><span>${count}</span><div class="chart-bar" style="height:${Math.max(2, count / max * 140)}px"></div><span>${day.toLocaleDateString('ru', { weekday: 'short' })}</span></div>`).join('');
  $('#rating-summary').innerHTML = ['Не помню', 'Трудно', 'Помню'].map((label, i) => `<span>${label}: <b>${counts[i]}</b></span>`).join('');
}
async function load() { ({ cards, history } = await store.load()); render(); }
function changeView(next) {
  view = next;
  for (const name of ['today', 'dictionary', 'progress']) $(`#${name}-view`).hidden = name !== view;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('#page-title').innerHTML = { today: 'Время для новых слов<span>.</span>', dictionary: 'Ваш словарь растёт<span>.</span>', progress: 'Всё начинается с привычки<span>.</span>' }[view];
  $('#page-subtitle').textContent = { today: 'Добавляйте важное. Повторяйте вовремя. Запоминайте надолго.', dictionary: 'Слова, которые вы выбрали для себя.', progress: 'Небольшие усилия складываются в заметный результат.' }[view];
}
function addDialog() { $('#add-error').textContent = ''; $('#add-dialog').showModal(); }
function accountDialog() {
  $('#auth-message').textContent = '';
  $('#auth-form').hidden = !cloud || Boolean(cloud.session);
  $('#logout').hidden = !cloud?.session;
  $('#auth-description').textContent = !cloud ? 'Облачный аккаунт ещё не подключён владельцем сервиса. Сейчас можно учиться в деморежиме: данные сохраняются в этом браузере. После подключения Supabase здесь появятся регистрация и вход.' : cloud.session ? `Вы вошли как ${cloud.session.user.email}. Карточки и история хранятся в Supabase. Демословарь хранится отдельно.` : 'Войдите или зарегистрируйтесь, чтобы учиться на разных устройствах. Демословарь хранится отдельно и не переносится автоматически. После регистрации подтвердите email, затем войдите с паролем.';
  $('#auth-dialog').showModal();
}
async function action(work) {
  if (busy) return;
  busy = true;
  try { await work(); }
  catch (error) { toast(error.message); }
  finally { busy = false; renderPractice(); }
}
document.addEventListener('click', event => {
  const button = event.target.closest('button'); if (!button) return;
  if (busy) return;
  if (button.dataset.view) changeView(button.dataset.view);
  if (button.dataset.close) $(`#${button.dataset.close}`).close();
  if (button.dataset.delete) { pendingDelete = button.dataset.delete; $('#delete-dialog').showModal(); }
  if (button.dataset.rating) action(async () => {
    if (!session?.revealed) return;
    const card = session.queue[session.index];
    document.querySelectorAll('[data-rating]').forEach(b => { b.disabled = true; });
    await store.review(card, button.dataset.rating);
    session.index++; session.revealed = false;
    await load();
  });
  switch (button.id) {
    case 'open-add': case 'first-word': addDialog(); break;
    case 'all-words': changeView('dictionary'); break;
    case 'account': case 'connect': accountDialog(); break;
    case 'start-session': session = { queue: dueCards(), index: 0, revealed: false }; renderPractice(); break;
    case 'reveal': session.revealed = true; renderPractice(); break;
    case 'exit-session': case 'finish-session': session = null; renderPractice(); break;
    case 'cancel-delete': $('#delete-dialog').close(); break;
    case 'confirm-delete': action(async () => { await store.remove(pendingDelete); session = null; $('#delete-dialog').close(); await load(); toast('Слово удалено'); }); break;
    case 'sample-words': action(async () => {
      for (const [word, definition, example] of [
        ['serendipity', 'Счастливая случайность; неожиданная удачная находка', 'Finding this book was pure serendipity.'],
        ['wanderlust', 'Сильное желание путешествовать', 'Her wanderlust took her around the world.'],
        ['resilience', 'Способность восстанавливаться после трудностей', 'Learning a language takes resilience.'],
        ['bloom', 'Цвести; расцветать', 'The flowers bloom in spring.'],
        ['cherish', 'Дорожить; бережно хранить', 'Cherish the little moments.']
      ]) await store.add({ word, definition, example, language: 'Английский' });
      await load(); toast('Добавлены 5 слов для знакомства с Lexi');
    }); break;
    case 'logout': action(async () => { try { await cloud.logout(); } finally { store = demo; session = null; $('#auth-dialog').close(); await load(); } }); break;
  }
});
$('#add-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  const input = Object.fromEntries(new FormData(event.target));
  for (const key in input) input[key] = input[key].trim();
  if (!input.word || !input.definition) { $('#add-error').textContent = 'Введите слово и определение — одних пробелов недостаточно.'; return; }
  if (cards.some(c => c.word.toLocaleLowerCase() === input.word.toLocaleLowerCase() && c.language === input.language)) { $('#add-error').textContent = 'Это слово на выбранном языке уже есть в словаре.'; return; }
  busy = true; event.submitter.disabled = true;
  try {
    await store.add(input); await load(); event.target.reset(); $('#add-dialog').close(); toast('Слово добавлено. Можно начинать тренировку!');
  } catch (error) { $('#add-error').textContent = error.message; }
  finally { busy = false; event.submitter.disabled = false; }
});
$('#auth-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  busy = true;
  const buttons = [...event.target.querySelectorAll('button')]; buttons.forEach(b => { b.disabled = true; });
  const { email, password } = Object.fromEntries(new FormData(event.target));
  $('#auth-message').textContent = 'Подключаемся…';
  try {
    if (event.submitter.value === 'signup') {
      const signedIn = await cloud.signup(email.trim(), password);
      if (!signedIn) { $('#auth-message').textContent = 'Если регистрация доступна для этого email, придёт письмо с подтверждением. После подтверждения нажмите «Войти».'; return; }
    } else await cloud.login(email.trim(), password);
    store = cloud; cards = []; history = []; session = null; render(); await load(); $('#auth-dialog').close(); event.target.reset(); toast('Вы вошли. Открыт ваш облачный словарь.');
  } catch (error) { $('#auth-message').textContent = error.message; }
  finally { busy = false; buttons.forEach(b => { b.disabled = false; }); }
});
$('#search').addEventListener('input', renderDictionary);
$('#language-filter').addEventListener('change', renderDictionary);
$('#date').textContent = new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long', weekday: 'long' });
// Email-подтверждение завершает регистрацию; вход выполняется паролем.
if (location.hash.includes('access_token=')) historyCleanup();
function historyCleanup() { window.history.replaceState(null, '', location.pathname); toast('Email подтверждён. Войдите с вашим email и паролем.'); }
await load().catch(error => { render(); toast(error.message); });
setInterval(() => { if (!busy && !session) render(); }, 30000);
window.addEventListener('storage', event => {
  if (event.key === 'lexi-demo-v1' && store === demo) { session = null; load().catch(error => toast(error.message)); }
});
