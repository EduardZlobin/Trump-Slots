import { rpc, usd, esc, $ } from './api.js';

// данные отдаёт база и только владельцу: чужой аккаунт получит отказ, даже если откроет эту страницу по ссылке
export async function page(box) {
  const t = await rpc('treasury'), max = Math.max(1, ...t.days.map(d => Math.abs(d.profit)));
  const K = { case: 'Кейсы', slot: 'Слоты', upgrade: 'Апгрейд', free: 'Бесплатные кейсы', battle: 'Баттлы', contract: 'Контракты' };
  box.innerHTML = `<section class="vault"><h1>Казна</h1><p class="huge">${usd(t.total)}</p><p>Столько казино заработало за всё время. Эту страницу видите только вы.</p>
      <dl><div><dt>Сегодня</dt><dd>${usd(t.today)}</dd></div><div><dt>За 7 дней</dt><dd>${usd(t.week)}</dd></div></dl></section>
    <section><h2>Прибыль по дням</h2><div class="days">${t.days.map(d => `<div title="${esc(d.day)}: ${usd(d.profit)}"><span>${d.profit ? usd(Math.round(d.profit)).replace(/,00$/, '') : ''}</span><i class="${d.profit < 0 ? 'neg' : ''}" style="height:${Math.abs(d.profit) / max * 100}px"></i><small>${+d.day.slice(8)}.${d.day.slice(5, 7)}</small></div>`).join('')}</div></section>
    <section><h2>Откуда деньги</h2>${t.kinds.length ? `<table class="hist"><thead><tr><th>Игра</th><th>Игр</th><th>Поставили</th><th>Выиграли</th><th>В казну</th></tr></thead>${t.kinds.map(k => `<tr><td><b>${K[k.kind]}</b></td><td>${k.games}</td><td>${usd(k.bets)}</td><td>${usd(k.payouts)}</td><td>${usd(k.profit)}</td></tr>`).join('')}</table>` : '<p class="note">Ещё никто не играл.</p>'}</section>
    <section><h2>Деньги игроков</h2><dl><div><dt>Завели из банка</dt><dd>${usd(t.deposits)}</dd></div><div><dt>Вывели в банк</dt><dd>${usd(t.withdrawals)}</dd></div><div><dt>На балансах</dt><dd>${usd(t.wallets)}</dd></div><div><dt>В скинах</dt><dd>${usd(t.inventory)}</dd></div></dl></section>`;
}
