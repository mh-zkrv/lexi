// Supabase Auth и PostgREST через официальные HTTP API, без сторонних зависимостей.
export class CloudStore {
  constructor(config) { this.config = config; this.session = null; this.sessionKey = `lexi-auth:${config.url}`; this.refreshing = null; }
  restore() {
    try { this.session = JSON.parse(localStorage.getItem(this.sessionKey) || 'null'); }
    catch { this.session = null; }
    return this.session;
  }
  save(session) {
    this.session = { ...session, expires_at: Date.now() + session.expires_in * 1000 };
    localStorage.setItem(this.sessionKey, JSON.stringify(this.session));
  }
  async request(endpoint, { method = 'GET', body, token = false } = {}) {
    if (token) await this.refresh();
    let response;
    try {
      response = await fetch(this.config.url + endpoint, {
        method, headers: { apikey: this.config.key, 'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${this.session?.access_token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000)
      });
    } catch { throw new Error('Нет связи с Supabase. Проверьте подключение и попробуйте снова.'); }
    const text = await response.text();
    let data; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!response.ok) {
      const messages = { invalid_credentials: 'Неверный email или пароль.', email_not_confirmed: 'Подтвердите email по ссылке из письма.', over_email_send_rate_limit: 'Слишком много писем. Подождите перед повторной попыткой.', user_already_exists: 'Этот email уже зарегистрирован.' };
      throw new Error(messages[data?.error_code || data?.code] || data?.msg || data?.message || 'Не удалось выполнить запрос. Попробуйте снова.');
    }
    return data;
  }
  async refresh() {
    if (!this.session) throw new Error('Войдите в аккаунт.');
    if (this.session.expires_at > Date.now() + 60000) return;
    if (!this.refreshing) this.refreshing = this.request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: this.session.refresh_token } }).then(s => this.save(s)).finally(() => { this.refreshing = null; });
    await this.refreshing;
  }
  async login(email, password) {
    this.save(await this.request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
  }
  async signup(email, password) {
    const data = await this.request(`/auth/v1/signup?redirect_to=${encodeURIComponent(location.origin)}`, { method: 'POST', body: { email, password } });
    if (data.access_token) this.save(data);
    return Boolean(data.access_token);
  }
  async logout() {
    try { await this.request('/auth/v1/logout', { method: 'POST', token: true }); }
    finally { this.session = null; localStorage.removeItem(this.sessionKey); }
  }
  async pages(table, order) {
    const all = [];
    for (let offset = 0; ; offset += 500) {
      const page = await this.request(`/rest/v1/${table}?select=*&order=${order}&limit=500&offset=${offset}`, { token: true });
      all.push(...page);
      if (page.length < 500) return all;
    }
  }
  async load() {
    const [cards, history] = await Promise.all([
      this.pages('cards', 'created_at.desc,id.desc'),
      this.pages('reviews', 'reviewed_at.desc,id.desc')
    ]);
    return { cards, history };
  }
  async add(input) {
    await this.request('/rest/v1/cards', { method: 'POST', token: true, body: { ...input, user_id: this.session.user.id } });
  }
  async remove(id) { await this.request(`/rest/v1/cards?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', token: true }); }
  async review(card, rating) {
    await this.request('/rest/v1/rpc/review_card', { method: 'POST', token: true,
      body: { p_card_id: card.id, p_rating: rating, p_expected_reviews: card.reviews } });
  }
}
