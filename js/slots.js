import { rpc, $, $$, esc, usd, pct, img, calm } from './api.js';
import { S } from './skins.js';
import { snd, confetti, ms, fastToggle, ticking } from './fx.js';
import { me, ready, fail, setBalance } from './app.js';

// Символы слотов. Ключи остались от карточной версии: они записаны в базе вместе с таблицей выплат и историей игр
const photo = u => `<img src="${img(u, 192)}" alt="">`, svg = d => `<svg viewBox="0 0 64 64" aria-hidden="true">${d}</svg>`;
const can = (body, band) => svg(`<path d="M24 8h14v8H24z" fill="#5b616e"/><path d="M36 9h10l6 22-5 2-7-17h-4z" fill="#aab2bd"/><circle cx="19" cy="12" r="5" fill="none" stroke="#d5dde8" stroke-width="2.500"/><rect x="17" y="16" width="28" height="42" rx="5" fill="${body}"/><path d="M17 27h28v13H17z" fill="${band}"/><path d="M21 18h5v38h-5z" fill="#fff" opacity=".22"/><path d="M38 17h2q5 0 5 5v31q0 5-5 5h-2z" opacity=".28"/>`);
const SYM = {
  W: ['Бомба C4', '#f0b94f', svg('<rect x="6" y="14" width="52" height="40" rx="5" fill="#b98d54"/><path d="M6 24h52M6 34h52M6 44h52" stroke="#8a6535" stroke-width="2"/><rect x="14" y="19" width="36" height="28" rx="3" fill="#23262e"/><rect x="18" y="23" width="28" height="9" rx="1.500" fill="#0c1a10"/><text x="32" y="30.500" font-size="7.500" text-anchor="middle" font-weight="800" fill="#ff4b3a">7355608</text><path d="M19 36h5v3h-5zM26 36h5v3h-5zM33 36h5v3h-5zM19 41h5v3h-5zM26 41h5v3h-5zM33 41h5v3h-5z" fill="#d5dde8"/><circle cx="44" cy="40" r="3.500" fill="#ff4b3a"/><path d="M12 14C12 4 28 4 28 12M52 14C52 2 36 4 36 12" fill="none" stroke="#c4152f" stroke-width="3"/><path d="M20 14c0-6 14-8 24-1" fill="none" stroke="#3f6ae0" stroke-width="3"/>')],
  A: ['AWP «История о драконе»', '#eb4b4b', photo(S.lore)], K: ['AK-47 «Огненный змей»', '#eb4b4b', photo(S.serpent)], Q: ['M4A4 «Вой»', '#e4ae39', photo(S.howl)], J: ['Desert Eagle «Пламя»', '#4b69ff', photo(S.blaze)],
  seven: ['Нож-бабочка', '#e4ae39', photo(S.bfade)], crown: ['Перчатки «Ящик Пандоры»', '#d32ce6', photo(S.pandora)],
  bar: ['Золотой кейс', '#f0b94f', svg('<path d="M10 10h44l4 20H6z" fill="#b0731a"/><path d="M15 14h34l3 13H12z" fill="#3a1d08"/><path d="M32 4l3 9 9 1-7 5 2 9-7-5-7 5 2-9-7-5 9-1z" fill="#fff1b8"/><path d="M4 30h56l-4 26H8z" fill="#f0b94f"/><path d="M4 30h56l-1 6H5z" fill="#ffdf8e"/><path d="M4 30h9l3 26H8zM60 30h-9l-3 26h8z" fill="#b97a1f"/><path d="M26 33h12v12H26z" fill="#6d4312"/><path d="M29 36h6v6h-6z" fill="#ffdf8e"/>')],
  ten: ['Броня и шлем', '#8847ff', svg('<path d="M14 30C12 12 22 6 32 6s20 6 18 24l-5 4H19z" fill="#4f7043"/><path d="M18 26q14-8 28 0v6H18z" fill="#2c3f27"/><path d="M12 38l12-5q8 6 16 0l12 5-3 20H15z" fill="#5b616e"/><path d="M20 42h24v6H20zM21 51h22v5H21z" fill="#3a3f49"/><path d="M22 10q6-4 10-2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>')],
  nine: ['Набор сапёра', '#4b69ff', svg('<path d="M18 6l14 26 14-26 5 4-13 28-6 4-6-4L13 10z" fill="#d5dde8"/><circle cx="32" cy="34" r="5" fill="#5b616e"/><path d="M27 38l7 5-8 17q-9 1-9-6zM37 38l-7 5 8 17q9 1 9-6z" fill="#3f6ae0"/><path d="M24 44l4 2-5 11-4-1zM40 44l-4 2 5 11 4-1z" fill="#fff" opacity=".25"/>')],
  spade: ['Дымовая', '#8b95a5', can('#5d6d62', '#c3ccd6')], heart: ['Молотов', '#eb4b4b', svg('<path d="M31 2c9 9 3 10 9 14 3-2 3-4 3-6 6 9 2 18-9 18s-14-9-8-16c1 3 2 3 3 3 3-4 0-8 2-13z" fill="#f2701d"/><path d="M33 12c4 5 5 7 4 11h-8c-1-5 4-6 4-11z" fill="#ffd34d"/><path d="M27 20h10v11l7 8v18q0 5-5 5H25q-5 0-5-5V39l7-8z" fill="#7a3b16"/><path d="M20 43h24v11H20z" fill="#ffe9bd"/><path d="M23 40l5-6v26h-3q-2-2-2-4z" fill="#fff" opacity=".25"/>')],
  diamond: ['Световая', '#4b69ff', can('#3b4a5c', '#8fd0ff')], club: ['Осколочная', '#5fd66a', svg('<path d="M26 6h13v10H26z" fill="#5b616e"/><path d="M37 7h10l7 22-5 2-8-16h-4z" fill="#aab2bd"/><circle cx="20" cy="11" r="5" fill="none" stroke="#d5dde8" stroke-width="2.500"/><ellipse cx="32" cy="38" rx="17" ry="22" fill="#5b7a3c"/><path d="M32 16v44M16 31h32M16 45h32M23 18q-6 20 0 40M41 18q6 20 0 40" fill="none" stroke="#33481f" stroke-width="2.500"/><path d="M21 28q3-8 9-9" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>')],
};
const sym = id => `<div class="sym" role="img" aria-label="${SYM[id][0]}" style="--c:${SYM[id][1]}">${SYM[id][2]}</div>`;
const LOOKS = { calm: ['Эко-раунд', '#3f6b52'], tower: ['Форс-бай', '#8a5a1f'], joker: ['Эйс', '#6a2a8f'] };
const title = s => LOOKS[s.id]?.[0] || s.name;
const BETS = [0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 500];
let bet = 2;

export async function page(box, id) {
  const all = await rpc('slots'), s = all.find(x => x.id === id) || all[0], { symbols, pays, lines } = s.cfg;
  let busy = false;
  const tot = symbols.reduce((a, x) => a + x.w, 0), rnd = () => { let x = Math.random() * tot; for (const y of symbols) if ((x -= y.w) < 0) return y.id; };
  const start = Array.from({ length: 15 }, rnd);
  box.innerHTML = `<div class="tabs scroll">${all.map(x => `<a href="#/slots/${esc(x.id)}" ${x === s ? 'aria-current="page"' : ''}>${esc(title(x))}</a>`).join('')}</div>
    <section class="machine" style="--m:${LOOKS[s.id]?.[1] || '#3f6b52'}"><div class="sign"><h1>${esc(title(s))}</h1><p>${esc(s.note)}</p></div>
      <div class="field">${[0, 1, 2, 3, 4].map(r => `<div class="reel"><div class="col">${start.slice(r * 3, r * 3 + 3).map(sym).join('')}</div></div>`).join('')}<svg class="lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <p class="res" role="status">10 линий, слева направо, от трёх одинаковых. Бомба C4 заменяет любой символ.</p>
      <div class="desk"><div class="step"><button id="less" aria-label="Меньше ставка">−</button><output id="bet"></output><button id="more" aria-label="Больше ставка">+</button></div><button class="btn go" id="spin">Крутить</button>${fastToggle()}</div></section>
    <section class="info"><div><h2>Шансы</h2><dl><div><dt>Выигрыш больше ставки</dt><dd>${pct(s.win)}</dd></div><div><dt>Любая выплата</dt><dd>${pct(s.hit)}</dd></div><div><dt>Возврат в среднем</dt><dd>${pct(s.rtp)}</dd></div></dl></div>
      <div><h2>Выплаты на ставку</h2><table class="pay"><thead><tr><th></th><th>3</th><th>4</th><th>5</th></tr></thead>${symbols.map(x => `<tr><td>${sym(x.id)}${SYM[x.id][0]}</td>${pays[x.id].map(p => `<td data-p="${p}"></td>`).join('')}</tr>`).join('')}</table></div></section>`;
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
        const old = $$('.sym', el).slice(0, 3).map(x => x.outerHTML).join(''), k = 16 + i * 7, now = r.cells.slice(i * 3, i * 3 + 3).map(sym).join('');
        const col = $('.col', el); col.innerHTML = now + Array.from({ length: k }, () => sym(rnd())).join('') + old;
        const an = col.animate([{ transform: `translateY(-${(k + 3) / (k + 6) * 100}%)` }, { transform: 'translateY(0)' }], { duration: calm ? 1 : ms(2200 + i * 750), easing: 'cubic-bezier(.2,.6,.2,1.04)' });
        // щёлкает крайний барабан: он крутится дольше всех
        const stop = i === 4 ? ticking(() => col.isConnected ? Math.floor(new DOMMatrix(getComputedStyle(col).transform).m42 / col.offsetHeight * (k + 6)) : null) : () => {};
        await an.finished; stop();
        col.innerHTML = now; snd.click();
      }));
      setBalance(r.balance);
      const cells = $$('.reel', box).map(x => $$('.sym', x));
      r.wins.forEach(w => { const l = lines[w.line]; for (let i = 0; i < w.n; i++) cells[i][l[i]].classList.add('on'); });
      svg.innerHTML = r.wins.map(w => `<polyline points="${lines[w.line].slice(0, w.n).map((y, i) => `${i * 100 + 50},${y * 100 + 50}`).join(' ')}"/>`).join('');
      res.textContent = r.win > 0 ? `Выплата ${usd(r.win)}${r.win < b ? ', меньше ставки' : r.win >= b * 20 ? '. Эйс!' : ''}` : 'Пусто'; if (r.win > b) { res.classList.add('up'); snd.win(); if (r.win >= b * 10) confetti(); } else if (r.win > 0) snd.drop();
    } catch (e) { res.textContent = e.message; fail(e); }
    busy = false; btn.disabled = false;
  };
}
