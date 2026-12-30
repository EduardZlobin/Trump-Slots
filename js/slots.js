import { rpc, $, $$, esc, usd, pct, calm } from './api.js';
import { me, ready, fail, setBalance } from './app.js';

const T = (t, c) => `<text x="32" y="47" text-anchor="middle" font-size="${t.length > 1 ? 38 : 46}" font-weight="800" fill="${c}">${t}</text>`;
const suit = { spade: 'M32 8c8 12 21 17 21 29a11 11 0 0 1-18 8c0 5 2 8 5 11H24c3-3 5-6 5-11a11 11 0 0 1-18-8C11 25 24 20 32 8z', heart: 'M32 56C12 41 8 32 8 24a12 12 0 0 1 24-4 12 12 0 0 1 24 4c0 8-4 17-24 32z',
  diamond: 'M32 6l20 26-20 26-20-26z', club: 'M32 8a11 11 0 0 1 9 17 11 11 0 1 1-6 18c0 6 2 9 5 13H24c3-4 5-7 5-13a11 11 0 1 1-6-18 11 11 0 0 1 9-17z' };
const P = (d, c) => `<path d="${d}" fill="${c}"/>`;
const SYM = {
  A: T('A', '#8f1026'), K: T('K', '#1d2a4d'), Q: T('Q', '#8f1026'), J: T('J', '#1d2a4d'), ten: T('10', '#8f1026'), nine: T('9', '#1d2a4d'),
  spade: P(suit.spade, '#1b1a26'), club: P(suit.club, '#1b1a26'), heart: P(suit.heart, '#c4152f'), diamond: P(suit.diamond, '#c4152f'),
  seven: '<path d="M12 10h40v11C40 32 34 42 33 56H19c1-14 8-25 17-33H22v6H12z" fill="#c4152f"/><path d="M12 10h40v5H12z" fill="#f0556b"/>',
  bar: '<path d="M16 22h32l10 24H6z" fill="#e2a336"/><path d="M16 22h32l3 7H13z" fill="#ffdc84"/><path d="M8 41h48l2 5H6z" fill="#b0731a"/>',
  crown: '<path d="M10 50L6 20l14 11L32 10l12 21 14-11-4 30z" fill="#e2a336"/><path d="M10 50l-1-8h46l-1 8z" fill="#b0731a"/><circle cx="32" cy="38" r="5" fill="#c4152f"/><circle cx="18" cy="39" r="3" fill="#147a58"/><circle cx="46" cy="39" r="3" fill="#147a58"/>',
  W: '<path d="M32 44C14 44 6 34 8 16c8 2 14 8 16 15 1-10 4-17 8-22 4 5 7 12 8 22 2-7 8-13 16-15 2 18-6 28-24 28z" fill="#147a58"/><path d="M32 9c4 5 7 12 8 22 2-7 8-13 16-15 2 18-6 28-24 28z" fill="#c4152f"/><path d="M14 42h36v9H14z" fill="#e2a336"/><circle cx="8" cy="16" r="5" fill="#e2a336"/><circle cx="32" cy="9" r="5" fill="#e2a336"/><circle cx="56" cy="16" r="5" fill="#e2a336"/>',
};
const NAME = { W: 'Джокер', seven: 'Семёрка', crown: 'Корона', bar: 'Слиток', spade: 'Пики', heart: 'Червы', diamond: 'Бубны', club: 'Трефы', ten: 'Десятка', nine: 'Девятка', A: 'Туз', K: 'Король', Q: 'Дама', J: 'Валет' };
const sym = id => `<div class="sym"><svg viewBox="0 0 64 64" role="img" aria-label="${NAME[id]}">${SYM[id]}</svg></div>`;
const BETS = [0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 500];
let bet = 2;

export async function page(box, id) {
  const all = await rpc('slots'), s = all.find(x => x.id === id) || all[0], { symbols, pays, lines } = s.cfg;
  let busy = false;
  const tot = symbols.reduce((a, x) => a + x.w, 0), rnd = () => { let x = Math.random() * tot; for (const y of symbols) if ((x -= y.w) < 0) return y.id; };
  const start = Array.from({ length: 15 }, rnd);
  box.innerHTML = `<div class="tabs scroll">${all.map(x => `<a href="#/slots/${esc(x.id)}" ${x === s ? 'aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</div>
    <section class="machine"><div class="sign"><h1>${esc(s.name)}</h1><p>${esc(s.note)}</p></div>
      <div class="field">${[0, 1, 2, 3, 4].map(r => `<div class="reel"><div class="col">${start.slice(r * 3, r * 3 + 3).map(sym).join('')}</div></div>`).join('')}<svg class="lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <p class="res" role="status">10 линий, слева направо, от трёх одинаковых. Джокер заменяет любой символ.</p>
      <div class="desk"><div class="step"><button id="less" aria-label="Меньше ставка">−</button><output id="bet"></output><button id="more" aria-label="Больше ставка">+</button></div><button class="btn go" id="spin">Крутить</button></div></section>
    <section class="info"><div><h2>Шансы</h2><dl><div><dt>Выигрыш больше ставки</dt><dd>${pct(s.win)}</dd></div><div><dt>Любая выплата</dt><dd>${pct(s.hit)}</dd></div><div><dt>Возврат в среднем</dt><dd>${pct(s.rtp)}</dd></div></dl></div>
      <div><h2>Выплаты на ставку</h2><table class="pay"><thead><tr><th></th><th>3</th><th>4</th><th>5</th></tr></thead>${symbols.map(x => `<tr><td>${sym(x.id)}${NAME[x.id]}</td>${pays[x.id].map(p => `<td data-p="${p}"></td>`).join('')}</tr>`).join('')}</table></div></section>`;
  const paint = () => { $('#bet', box).textContent = 'Ставка ' + usd(bet); $$('[data-p]', box).forEach(t => (t.textContent = +t.dataset.p ? usd(t.dataset.p * bet / 10) : '–')); };
  const step = d => { if (!busy) { bet = BETS[Math.min(BETS.length - 1, Math.max(0, BETS.indexOf(bet) + d))]; paint(); } };
  $('#less', box).onclick = () => step(-1); $('#more', box).onclick = () => step(1); paint();
  const res = $('.res', box), btn = $('#spin', box), svg = $('.lines', box);
  btn.onclick = async () => {
    if (busy || !ready(bet)) return;
    busy = true; btn.disabled = true; svg.innerHTML = ''; res.className = 'res'; res.textContent = 'Крутим…';
    const b = bet;
    try {
      const r = await rpc('spin', { p_slot: s.id, p_bet: b });
      setBalance(me.balance - b);
      await Promise.all($$('.reel', box).map(async (el, i) => {
        const old = $$('.sym', el).slice(0, 3).map(x => x.outerHTML).join(''), k = 12 + i * 5, now = r.cells.slice(i * 3, i * 3 + 3).map(sym).join('');
        const col = $('.col', el); col.innerHTML = now + Array.from({ length: k }, () => sym(rnd())).join('') + old;
        await col.animate([{ transform: `translateY(-${(k + 3) / (k + 6) * 100}%)` }, { transform: 'translateY(0)' }], { duration: calm ? 1 : 900 + i * 330, easing: 'cubic-bezier(.2,.6,.2,1.04)' }).finished;
        col.innerHTML = now;
      }));
      setBalance(r.balance);
      const cells = $$('.reel', box).map(x => $$('.sym', x));
      r.wins.forEach(w => { const l = lines[w.line]; for (let i = 0; i < w.n; i++) cells[i][l[i]].classList.add('on'); });
      svg.innerHTML = r.wins.map(w => `<polyline points="${lines[w.line].slice(0, w.n).map((y, i) => `${i * 100 + 50},${y * 100 + 50}`).join(' ')}"/>`).join('');
      res.textContent = r.win > 0 ? `Выплата ${usd(r.win)}${r.win < b ? ', меньше ставки' : r.win >= b * 20 ? '. Вот это козырь!' : ''}` : 'Пусто'; if (r.win > b) res.classList.add('up');
    } catch (e) { res.textContent = e.message; fail(e); }
    busy = false; btn.disabled = false;
  };
}
