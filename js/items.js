import { rpc, signIn, $, $$, esc, usd, pct, skin, toast } from './api.js';
import { me, fail, setBalance, route } from './app.js';

const K = { case: 'Кейс', slot: 'Слот', upgrade: 'Апгрейд', free: 'Бесплатный кейс', battle: 'Баттл', contract: 'Контракт', deposit: 'Пополнение', withdraw: 'Вывод' };
export async function page(box) {
  if (!me.user) { box.innerHTML = '<div class="empty"><p class="big">Инвентарь</p><p>Здесь лежат выпавшие скины. Войдите, чтобы их увидеть.</p><button class="btn">Войти через Discord</button></div>'; $('button', box).onclick = signIn; return; }
  const [inv, hist] = await Promise.all([rpc('inventory'), rpc('history')]), total = inv.reduce((a, i) => a + i.value, 0);
  box.innerHTML = `<div class="title"><h1>Инвентарь</h1>${inv.length ? `<p>${inv.length} на ${usd(total)}</p><a class="btn" href="#/withdraw">Вывести</a><a class="btn alt" href="#/upgrade">Апгрейд</a><a class="btn alt" href="#/contract">Контракт</a><button class="btn alt" id="all">Продать всё</button>` : ''}</div>
    ${inv.length ? '<p class="note">На карту JokerBank выводятся только скины. Проданный скин становится балансом, а на баланс можно только играть.</p>' : ''}
    ${inv.length ? `<div class="items">${inv.map(i => `<article class="item" style="--c:${esc(i.color)}">${skin(i, `<button class="btn alt" data-s="${esc(i.id)}">Продать</button>`)}</article>`).join('')}</div>` : '<div class="empty"><p class="big">Пока пусто</p><p>Скины из кейсов и апгрейдов появятся здесь.</p><a class="btn" href="#/">Выбрать кейс</a></div>'}
    <h2>История</h2>${hist.length ? `<table class="hist">${hist.map(h => { const cash = h.kind === 'deposit' || h.kind === 'withdraw', d = h.payout - h.bet;
      return `<tr><td>${esc(new Date(h.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td><b>${K[h.kind]}</b> ${esc(cash ? h.item || '' : h.name || '')}${h.chance != null ? ` (${pct(h.chance)})` : ''}<br><small>${cash ? '' : esc(h.kind === 'slot' ? '' : h.item || (h.kind === 'battle' ? 'проигрыш' : 'мимо'))}</small></td>
      <td>${cash ? (h.kind === 'deposit' ? '+' : '−') + usd(h.bet) : `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${usd(d)}</span>`}</td></tr>`; }).join('')}</table>` : '<p class="note">Вы ещё не играли.</p>'}`;
  const sell = async ids => { try { const r = await rpc('sell', { p_ids: ids }); setBalance(r.balance); toast(`Продано за ${usd(r.sum)}`, false, 'coin'); route(); } catch (e) { fail(e); route(); } };
  $$('[data-s]', box).forEach(b => (b.onclick = () => { b.disabled = true; sell([b.dataset.s]); }));
  const all = $('#all', box); let sure = false;
  if (all) all.onclick = () => { if (!sure) { sure = true; all.textContent = `Точно продать за ${usd(total)}?`; return; } all.disabled = true; sell(null); };
}
