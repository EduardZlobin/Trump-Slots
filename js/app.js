import { sb, rpc, signIn, $, $$, esc, usd, toast, BANK } from './api.js';
import * as cases from './cases.js';
import * as slots from './slots.js';
import * as upgrade from './upgrade.js';
import * as items from './items.js';
import * as treasury from './treasury.js';
import * as battle from './battle.js';
import * as contract from './contract.js';
import { startFeed } from './feed.js';
import { soundButton } from './fx.js';

export const me = { user: null, balance: 0, owner: false };
const app = $('#app');

export function setBalance(b) { me.balance = Number(b); const e = $('#bal'); if (e) e.textContent = usd(b); }
export async function refresh() {
  if (!me.user) return;
  const d = await rpc('me'); me.owner = d.owner; setBalance(d.balance); $('#nav-treasury').hidden = !d.owner; return d;
}
// true, если можно играть; иначе зовёт войти или пополнить
export function ready(cost = 0) {
  if (!me.user) { signIn(); return false; }
  if (me.balance < cost) { toast('Не хватает денег на балансе', true); openWallet(); return false; }
  return true;
}
export const fail = e => { toast(e.message, true); if (e.code === 'price_changed') route(); };

function who() {
  $('#who').innerHTML = me.user
    ? `<button class="bal" id="w-open" title="Пополнить или вывести"><span id="bal">${usd(me.balance)}</span><i>Пополнить</i></button>
       <button class="ava" id="out" title="Выйти"><img src="${esc(me.user.avatar || 'img/icon.svg')}" alt="Выйти" width="38" height="38"></button>`
    : '<button class="btn" id="in">Войти через Discord</button>';
  $('#in')?.addEventListener('click', signIn);
  $('#w-open')?.addEventListener('click', () => openWallet());
  $('#out')?.addEventListener('click', async () => { if (confirmOut()) { await sb.auth.signOut(); location.reload(); } });
}
let outAt = 0;
const confirmOut = () => { if (Date.now() - outAt < 3000) return true; outAt = Date.now(); toast('Нажмите ещё раз, чтобы выйти. Из JokerBank тоже выйдете'); return false; };

// ===== кошелёк =====
const dlg = $('#wallet');
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
export async function openWallet(tab = 'in') {
  if (!me.user) return signIn();
  dlg.innerHTML = `<button class="x" aria-label="Закрыть">×</button><h2>Баланс ${usd(me.balance)}</h2>
    <div class="tabs"><button data-t="in" ${tab === 'in' ? 'aria-pressed="true"' : ''}>Пополнить</button><button data-t="out" ${tab === 'out' ? 'aria-pressed="true"' : ''}>Вывести</button></div><div id="w-body"></div>`;
  $('.x', dlg).onclick = () => dlg.close();
  $$('[data-t]', dlg).forEach(b => (b.onclick = () => openWallet(b.dataset.t)));
  const body = $('#w-body');
  if (!dlg.open) dlg.showModal();
  if (tab === 'in') {
    body.innerHTML = `<form><label for="amt">Сумма в долларах JokerBank</label><input id="amt" type="number" min="1" max="100000" step="0.01" value="50" inputmode="decimal" required>
      <div class="chips">${[10, 50, 100, 500].map(x => `<button type="button" data-a="${x}">$${x}</button>`).join('')}</div>
      <button class="btn wide">Перейти к оплате</button><p class="note">Оплата откроется на сайте банка. PIN вводится только там. С карты в другой валюте банк берёт 4% за обмен.</p></form>`;
    $$('[data-a]', body).forEach(b => (b.onclick = () => ($('#amt').value = b.dataset.a)));
    $('form', body).onsubmit = async e => {
      e.preventDefault(); const btn = $('.wide', body); btn.disabled = true;
      const w = window.open('about:blank', '_blank'); // открываем сразу, иначе браузер заблокирует окно
      try {
        const r = await rpc('deposit', { p_amount: Number($('#amt').value) }), url = BANK + r.pay_path, before = me.balance;
        if (w) w.location = url;
        body.innerHTML = `<p class="big">Жду оплату в JokerBank</p><p>Как только банк подтвердит платёж, баланс обновится сам.</p><p><a class="btn wide" href="${esc(url)}" target="_blank" rel="noopener">Открыть страницу оплаты</a></p>`;
        for (let i = 0; i < 400 && dlg.open; i++) {
          await new Promise(s => setTimeout(s, 3000));
          await refresh().catch(() => {});
          if (me.balance > before) { toast(`Зачислено ${usd(me.balance - before)}`); dlg.close(); }
        }
      } catch (x) { w?.close(); btn.disabled = false; fail(x); }
    };
  } else {
    const { data: cards } = await sb.from('cards').select('id,name,number,currency').order('created_at');
    if (!cards?.length) return (body.innerHTML = `<p>В JokerBank нет карт. <a href="${BANK}">Создать карту</a></p>`);
    body.innerHTML = `<form><label for="card">Карта</label><select id="card">${cards.map(c => `<option value="${esc(c.id)}">${esc(c.name)} ••${esc(c.number.slice(-4))} (${esc(c.currency)})</option>`).join('')}</select>
      <label for="amt">Сумма</label><input id="amt" type="number" min="1" max="${me.balance}" step="0.01" value="${me.balance}" inputmode="decimal" required>
      <button class="btn wide" ${me.balance < 1 ? 'disabled' : ''}>Вывести на карту</button><p class="note">Вывод от $1. На карту не в долларах удерживается 4% за обмен.</p></form>`;
    $('form', body).onsubmit = async e => {
      e.preventDefault(); const btn = $('.wide', body); btn.disabled = true;
      try { const r = await rpc('withdraw', { p_amount: Number($('#amt').value), p_card: $('#card').value }); setBalance(r.balance); dlg.close(); toast(`Деньги на карте, чек ${r.receipt_id}`); }
      catch (x) { btn.disabled = false; fail(x); }
    };
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });

// ===== страницы =====
const pages = { '': cases.list, case: cases.one, slots: slots.page, upgrade: upgrade.page, items: items.page, treasury: treasury.page, battle: battle.page, contract: contract.page };
let turn = 0;
export async function route() {
  const [p = '', arg] = location.hash.replace(/^#\/?/, '').split('/'), t = ++turn;
  $$('#nav a').forEach(a => { const h = a.getAttribute('href').slice(2); a.toggleAttribute('aria-current', h === (p === 'case' ? '' : p)); });
  // страница рисует в свой узел: если за время загрузки ушли на другую, результат просто не попадёт на экран
  const box = document.createElement('div'); box.className = 'page';
  try { await (p === 'treasury' && !me.owner ? cases.list : pages[p] || cases.list)(box, arg && decodeURIComponent(arg)); }
  catch (e) { box.innerHTML = `<div class="empty"><p class="big">Не получилось загрузить</p><p>${esc(e.message)}</p><button class="btn">Попробовать ещё раз</button></div>`; $('button', box).onclick = route; }
  if (t === turn) { app.replaceChildren(box); box.dispatchEvent(new Event('shown')); }
}
addEventListener('hashchange', () => { scrollTo(0, 0); route(); });

const { data: { session } } = await sb.auth.getSession();
if (session) {
  const m = session.user.user_metadata || {};
  me.user = { id: session.user.id, avatar: m.avatar_url };
  if (/access_token|error/.test(location.hash)) history.replaceState(null, '', location.pathname);
}
who(); soundButton(); startFeed();
await refresh().catch(() => {});
route();
// нет картинки нужного размера: пробуем исходную, потом прячем
document.addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG') return;
  const full = i.src.replace(/\/\d+fx\d+f$/, ''); if (full !== i.src) i.src = full; else i.style.visibility = 'hidden';
}, true);
