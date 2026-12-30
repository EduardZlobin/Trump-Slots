// Ключ публичный. Все исходы, балансы и права проверяет база: браузеру верить нельзя.
export const BANK = 'https://eduardzlobin.github.io/jokerbank/';
export const sb = window.supabase.createClient('https://hssyfdeuzjmpaivmftkn.supabase.co', 'sb_publishable_LVFt14V0K2WeaG_PGoEddg_L68jPX4Z');

const ERR = {
  not_authenticated: 'Войдите через Discord', insufficient_funds: 'Не хватает денег на балансе', bad_amount: 'Некорректная сумма',
  price_changed: 'Цены только что обновились, открываю свежие', case_not_found: 'Такого больше нет', item_not_found: 'Скин уже продан или использован',
  bad_chance: 'Шанс должен быть от 0,1% до 80%', card_not_found: 'Карта не найдена', too_many_requests: 'Слишком много неоплаченных счетов. Оплатите или отклоните их, либо подождите час',
  free_used: 'Бесплатный кейс уже открыт сегодня. Следующий после полуночи по Киеву', bad_count: 'Нужно от 3 до 10 скинов', small_withdraw: 'Вывод от $1: выберите ещё скины', bad_sum: 'Сумма контракта: от $1 до $5 000',
  unknown_user: 'Сначала зайдите в JokerBank и создайте карту', forbidden: 'Доступ закрыт',
};
export async function rpc(name, args) {
  const { data, error } = await sb.rpc('ts_' + name, args);
  if (error) throw Object.assign(new Error(ERR[error.message] || (error.code === 'PGRST202' ? 'Этот раздел ещё включают, загляните чуть позже' : /fetch/i.test(error.message) ? 'Нет связи с сервером' : error.message)), { code: error.message });
  return data;
}
export const signIn = () => sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const usd = n => (n < 0 ? '−$' : '$') + Math.abs(Number(n)).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pct = p => { const v = p * 100; return (v >= 10 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v >= 0.001 ? v.toFixed(4) : v > 0 ? v.toFixed(Math.min(12, 1 - Math.floor(Math.log10(v)))) : '0').replace('.', ',') + '%'; };
export const WEAR = ['Прямо с завода', 'Немного поношенное', 'После полевых испытаний', 'Поношенное', 'Закалённое в боях'];
export const WS = ['FN', 'MW', 'FT', 'WW', 'BS'];
export const KIND = { n: '', st: 'StatTrak™', sv: 'Сувенир' };
export const img = (u, s = 256) => esc(/steamstatic\.com\/economy\/image\//.test(u) ? `${u}/${s}fx${s}f` : u);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let tt;
// звук подбирается сам; null, если игра уже озвучила результат
export function toast(text, bad, sound = bad ? 'err' : 'note') {
  dispatchEvent(new CustomEvent('ts-toast', { detail: sound }));
  const t = $('#toast'); t.textContent = text; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(tt); tt = setTimeout(() => (t.className = ''), 3800);
}

// карточка скина: одна на кейсы, инвентарь и апгрейд
export const skin = (i, extra = '') => {
  const [w, n] = i.name.replace('★ ', '').split(' | ');
  return `<div class="pic"><img src="${img(i.image)}" alt="" loading="lazy"></div>
  <p class="nm"><b>${esc(n || 'Без раскраски')}</b><span>${esc(w)}${i.phase ? ' · ' + esc(i.phase) : ''}</span></p>
  <p class="meta">${[KIND[i.kind], WS[i.wear], i.float != null ? Number(i.float).toFixed(4) : '', i.seed != null ? 'узор ' + i.seed : ''].filter(Boolean).map(esc).join(' · ')}</p>
  <p class="val">${usd(i.value)}</p>${extra}`;
};
