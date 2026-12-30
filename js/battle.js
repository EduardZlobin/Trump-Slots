import { rpc, $, $$, esc, usd, img, toast } from './api.js';
import { me, ready, fail, setBalance } from './app.js';
import { art } from './art.js';
import { strip, spin, snd, confetti, ms, fastToggle } from './fx.js';
import { pause } from './feed.js';

const BOTS = ['BOT Гоша', 'BOT Валера', 'BOT Кайл'];
let picked = ['r-3'], bots = 1, mode = 'max';

export async function page(box) {
  const { cases } = await rpc('cases'), by = new Map(cases.map(c => [c.id, c])); let q = '', busy = false;
  picked = picked.filter(i => by.has(i));
  const cost = () => Math.round(picked.reduce((a, i) => a + by.get(i).price * 100, 0)) / 100;
  box.innerHTML = `<div class="title"><h1>Баттл кейсов</h1><p>Все открывают одинаковые кейсы, победитель забирает скины всех игроков.</p></div>
    <section class="setup"><div class="slots5" id="pk"></div>
      <div class="act"><div class="chips" role="group" aria-label="Соперники">${[1, 2, 3].map(n => `<button data-b="${n}">${n} ${n === 1 ? 'бот' : 'бота'}</button>`).join('')}</div>
        <div class="chips" role="group" aria-label="Правила"><button data-m="max">Больше сумма</button><button data-m="min">Наоборот: меньше</button></div><button class="btn go" id="go"></button>${fastToggle()}</div>
      <p class="note" id="odds"></p></section>
    <section id="arena" class="arena" hidden></section>
    <section class="shelf"><div class="title"><h2>Добавить кейс</h2><p>До пяти раундов, можно повторять</p><input id="q" type="search" placeholder="Найти кейс" aria-label="Найти кейс"></div><div class="cases mini" id="all"></div></section>`;
  const draw = () => {
    $('#pk', box).innerHTML = Array.from({ length: 5 }, (_, i) => { const c = by.get(picked[i]); return c ? `<button class="slot5" data-x="${i}" title="Убрать ${esc(c.name)}">${art(c, 192)}<b>${esc(c.name)}</b><span>${usd(c.price)}</span></button>` : `<div class="slot5 no">Раунд ${i + 1}</div>`; }).join('');
    $$('[data-x]', box).forEach(b => (b.onclick = () => { if (busy) return; picked.splice(+b.dataset.x, 1); draw(); }));
    $$('[data-b]', box).forEach(b => b.setAttribute('aria-pressed', +b.dataset.b === bots)); $$('[data-m]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode));
    const g = $('#go', box); g.disabled = busy || !picked.length; g.textContent = busy ? 'Идёт баттл…' : !picked.length ? 'Добавьте кейс' : me.user ? `В бой за ${usd(cost())}` : 'Войти и играть';
    $('#odds', box).textContent = `Шанс на победу 1 из ${bots + 1}, у всех одинаковый. За ботов платит казино. Проиграли: скины не достаются. ${mode === 'min' ? 'Побеждает тот, у кого сумма меньше.' : 'Побеждает тот, у кого сумма больше.'} Ничью решает жребий.`;
  };
  const list = () => {
    $('#all', box).innerHTML = cases.filter(c => c.name.toLowerCase().includes(q)).map(c => `<button class="case" data-a="${esc(c.id)}">${art(c, 192)}<b>${esc(c.name)}</b><span class="price">${usd(c.price)}</span></button>`).join('') || '<p class="empty">Такого кейса нет</p>';
    $$('[data-a]', box).forEach(b => (b.onclick = () => { if (busy) return; if (picked.length === 5) return toast('Не больше пяти раундов', true); picked.push(b.dataset.a); draw(); }));
  };
  $$('[data-b]', box).forEach(b => (b.onclick = () => { if (!busy) { bots = +b.dataset.b; draw(); } })); $$('[data-m]', box).forEach(b => (b.onclick = () => { if (!busy) { mode = b.dataset.m; draw(); } }));
  $('#q', box).oninput = e => { q = e.target.value.trim().toLowerCase(); list(); };
  draw(); list();

  $('#go', box).onclick = async () => {
    if (busy || !ready(cost())) return;
    busy = true; draw();
    try { await pause(fight()); } catch (e) { fail(e); $('#arena', box).hidden = true; }
    busy = false; draw();
  };
  async function fight() {
    const ids = [...picked], price = cost(), seats = bots + 1;
    const drops = new Map(await Promise.all([...new Set(ids)].map(async i => [i, (await rpc('case', { p_id: i })).drops])));
    const r = await rpc('battle', { p_cases: ids, p_bots: bots, p_mode: mode, p_price: price });
    setBalance(me.balance - r.cost);
    const ar = $('#arena', box), names = ['Вы', ...BOTS.slice(0, bots)], sums = Array(seats).fill(0); let fast = false, now = null;
    ar.hidden = false; ar.innerHTML = `<div class="row mid"><h2 id="rd"></h2><button class="btn alt" id="skip">Пропустить</button></div>
      <div class="seats" style="--n:${seats}">${names.map(n => `<article class="seat"><header><b>${n}</b><span>${usd(0)}</span></header><div class="lane"></div><div class="won"></div></article>`).join('')}</div>`;
    $('#skip', ar).onclick = () => { fast = true; now?.skip(); };
    ar.scrollIntoView({ block: 'start' });
    const el = $$('.seat', ar), cell = d => `<div class="cell" style="--c:${esc(d.color)}"><img src="${img(d.image, 128)}" alt=""></div>`;
    for (const [i, id] of ids.entries()) {
      $('#rd', ar).textContent = `Раунд ${i + 1} из ${ids.length}: ${by.get(id).name}`;
      el.forEach((e, s) => ($('.lane', e).innerHTML = strip(drops.get(id), cell, r.rounds[i][s])));
      now = spin(ar, 5200, 0); if (fast) now.skip(); await now.done;
      el.forEach((e, s) => { const d = r.rounds[i][s]; sums[s] += Number(d.value); $('header span', e).textContent = usd(sums[s]);
        $('.won', e).insertAdjacentHTML('beforeend', `<div class="cell" style="--c:${esc(d.color)}" title="${esc(d.name)}"><img src="${img(d.image, 128)}" alt=""><small>${usd(d.value)}</small></div>`); });
      const best = Math[mode](...sums); el.forEach((e, s) => e.classList.toggle('lead', Math.abs(sums[s] - best) < .005));
      snd.drop(); if (!fast) await new Promise(s => setTimeout(s, ms(1300)));
    }
    const w = r.winner - 1; el.forEach((e, s) => { e.classList.toggle('lead', s === w); e.classList.toggle('out', s !== w); });
    setBalance(r.balance); $('#skip', ar).remove();
    $('#rd', ar).textContent = (w ? `Победил ${names[w]}, банк ${usd(r.pot)} ушёл ему` : `Победа! Все скины ваши: ${usd(r.pot)}`) + (r.tie ? ' (ничья, решил жребий)' : '');
    if (w) return snd.lose();
    snd.win(); confetti();
    ar.insertAdjacentHTML('beforeend', '<p class="row mid"><button class="btn" id="sell">Продать всё</button><a class="btn alt" href="#/items">В инвентарь</a></p>');
    $('#sell', ar).onclick = async e => { e.target.disabled = true; try { const s = await rpc('sell', { p_ids: r.items.map(i => i.id) }); setBalance(s.balance); e.target.textContent = 'Продано'; toast(`Продано за ${usd(s.sum)}`, false, 'coin'); } catch (x) { e.target.disabled = false; fail(x); } };
  }
}
