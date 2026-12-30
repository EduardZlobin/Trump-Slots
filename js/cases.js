import { rpc, $, $$, esc, usd, pct, img, skin, toast, WEAR, KIND } from './api.js';
import { me, ready, fail, setBalance } from './app.js';
import { art } from './art.js';
import { strip as tape, spin, snd, confetti } from './fx.js';
import { pause } from './feed.js';

const ORDER = ['По бюджету', 'Кейсы CS', 'Тематические', 'Ножи', 'Перчатки', 'По оружию'];
let state = { grp: ORDER[0], q: '', sort: 'std' }, fast = localStorage.getItem('ts_fast') === '1';

export async function list(box) {
  const { cases, prices_at } = await rpc('cases');
  const top = ['w-butterfly-knife', 'w-awp', 'w-karambit', 'w-ak-47', 'w-sport-gloves'].map(id => cases.find(c => c.id === id)).filter(Boolean);
  box.innerHTML = `<section class="hero"><div><h1>Кейсы, баттлы и апгрейд на деньги JokerBank</h1>
      <p>${cases.length} кейсов со всеми скинами CS2. Цены настоящие, обновлены ${prices_at ? esc(new Date(prices_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })) : 'недавно'}. В среднем выигрывает казино, поэтому шансы написаны на каждом кейсе.</p>
      <p class="row"><a class="btn" href="#/case/r-3">Открыть кейс «Валет»</a><a class="btn alt" href="#/battle">Баттл с ботами</a></p></div>
      <div class="fan" aria-hidden="true">${top.map((c, i) => `<div class="pcard" style="--i:${i - (top.length - 1) / 2}"><i>${'JQAK♠'[i] ?? '♠'}</i><img src="${img(c.image)}" alt=""><i>${'JQAK♠'[i] ?? '♠'}</i></div>`).join('')}</div></section>
    <section class="free" id="free" hidden></section>
    <section class="shelf"><div class="bar"><div class="tabs scroll" role="group" aria-label="Раздел">${ORDER.map(g => `<button data-g="${g}">${g}</button>`).join('')}</div>
      <input id="q" type="search" placeholder="Найти кейс" aria-label="Найти кейс" value="${esc(state.q)}">
      <select id="sort" aria-label="Порядок"><option value="std">По порядку</option><option value="cheap">Сначала дешёвые</option><option value="rich">Сначала дорогие</option><option value="win">Чаще окупаются</option></select></div>
      <div class="cases"></div></section>`;
  const draw = () => {
    $$('[data-g]', box).forEach(b => b.setAttribute('aria-pressed', !state.q && b.dataset.g === state.grp));
    const q = state.q.toLowerCase(), f = { cheap: (a, b) => a.price - b.price, rich: (a, b) => b.price - a.price, win: (a, b) => b.win - a.win }[state.sort];
    let l = cases.filter(c => q ? c.name.toLowerCase().includes(q) : c.grp === state.grp); if (f) l = [...l].sort(f);
    $('.cases', box).innerHTML = l.map(c => `<a class="case" href="#/case/${encodeURIComponent(c.id)}">${art(c)}<b>${esc(c.name)}</b>
      <span class="price">${usd(c.price)}</span><small>окупается в ${pct(c.win)}</small></a>`).join('') || '<p class="empty">Такого кейса нет</p>';
  };
  $$('[data-g]', box).forEach(b => (b.onclick = () => { state.grp = b.dataset.g; state.q = $('#q', box).value = ''; draw(); }));
  $('#q', box).oninput = e => { state.q = e.target.value.trim(); draw(); };
  $('#sort', box).value = state.sort; $('#sort', box).onchange = e => { state.sort = e.target.value; draw(); };
  draw(); freeCase($('#free', box), cases.find(c => c.id === 'r-1'));
}

// бесплатный кейс дня. Если база его ещё не знает, блок просто не появляется
async function freeCase(el, c) {
  if (!c) return;
  let s = null; if (me.user) try { s = await rpc('free_state'); } catch { return; }
  el.hidden = false;
  const draw = () => {
    const h = s && !s.ready ? Math.max(1, Math.ceil((new Date(s.next) - Date.now()) / 36e5)) : 0;
    el.innerHTML = `${art(c)}<div><h2>Бесплатный кейс дня</h2><p>Кейс «${esc(c.name)}» раз в сутки за наш счёт. Обычно он стоит ${usd(c.price)}.</p></div><button class="btn" ${h ? 'disabled' : ''}>${!s ? 'Войти и забрать' : h ? `Следующий через ${h} ч` : 'Забрать'}</button>`;
    $('button', el).onclick = async e => {
      if (!ready()) return; e.target.disabled = true;
      try {
        await pause((async () => {
          const [{ item }, { drops }] = await Promise.all([rpc('free'), rpc('case', { p_id: c.id })]);
          el.innerHTML = `<div class="reels">${tape(drops, cell, item)}</div>`; await spin(el, 3200).done; (item.value > c.price ? snd.win : snd.drop)();
          el.innerHTML = `<div class="items one"><article class="item pop" style="--c:${esc(item.color)}">${skin(item)}</article></div><div><h2>Ваш скин дня</h2><p>Он уже в инвентаре. Новый кейс откроется после полуночи по Киеву.</p></div><a class="btn alt" href="#/items">В инвентарь</a>`;
        })());
      } catch (x) { fail(x); s = await rpc('free_state').catch(() => s); draw(); }
    };
  };
  draw();
}

const cell = d => `<div class="cell" style="--c:${esc(d.color)}"><img src="${img(d.image, 192)}" alt=""></div>`;
export async function one(box, id) {
  const c = await rpc('case', { p_id: id });
  if (!c) { box.innerHTML = '<div class="empty"><p class="big">Такого кейса нет</p><a class="btn" href="#/">Все кейсы</a></div>'; return; }
  let n = 1, busy = false, skip = null;
  const strip = win => tape(c.drops, cell, win);
  box.innerHTML = `<a class="back" href="#/">← Все кейсы</a>
    <section class="open"><div class="head">${art(c, 360)}<div><h1>${esc(c.name)}</h1>
      <dl><div><dt>Окупается</dt><dd>${pct(c.win)}</dd></div><div><dt>Возврат в среднем</dt><dd>${pct(c.rtp)}</dd></div><div><dt>Лучший дроп</dt><dd>${usd(c.drops[0].max)}</dd></div></dl></div></div>
      <div class="reels">${strip()}</div>
      <div class="act"><div class="chips" role="group" aria-label="Сколько открыть">${[1, 2, 3, 4, 5].map(i => `<button data-n="${i}" aria-pressed="${i === 1}">${i}</button>`).join('')}</div>
      <button class="btn go"></button><label class="fast"><input type="checkbox" ${fast ? 'checked' : ''}>Быстро</label></div><div class="got"></div></section>
    <section><h2>Что внутри</h2><p class="note">Нажмите на скин, чтобы увидеть цену и шанс для каждого износа. Узор и точный износ случайны и на цену здесь не влияют.</p><div class="drops">${c.drops.map((d, i) => `<details style="--c:${esc(d.color)}"><summary><img src="${img(d.image, 192)}" alt="" loading="lazy">
      <b>${esc(d.name.replace('★ ', ''))}${d.phase ? ' · ' + esc(d.phase) : ''}</b><span>${d.min === d.max ? usd(d.min) : `${usd(d.min)} – ${usd(d.max)}`}</span><em>${pct(d.p)}</em></summary><div class="vv" data-i="${i}"></div></details>`).join('')}</div></section>`;
  $$('details', box).forEach(t => t.addEventListener('toggle', () => {
    const v = $('.vv', t); if (v.firstChild) return;
    v.innerHTML = `<table>${c.drops[v.dataset.i].v.map(([w, k, price, p]) => `<tr><td>${KIND[k] ? KIND[k] + ' ' : ''}${w == null ? 'Без износа' : WEAR[w]}</td><td>${usd(price)}</td><td>${pct(p)}</td></tr>`).join('')}</table>`;
  }));
  const go = $('.go', box), label = () => (go.textContent = busy ? 'Пропустить' : me.user ? `Открыть за ${usd(c.price * n)}` : 'Войти и открыть');
  $$('[data-n]', box).forEach(b => (b.onclick = () => { if (busy) return; n = +b.dataset.n; $$('[data-n]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); label(); }));
  label(); $('.fast input', box).onchange = e => { fast = e.target.checked; localStorage.setItem('ts_fast', fast ? '1' : '0'); };
  go.onclick = async () => {
    if (busy) return skip?.();
    if (!ready(c.price * n)) return;
    busy = true; label(); go.disabled = true; $('.got', box).innerHTML = '';
    try { await pause((async () => {
      const r = await rpc('open', { p_case: c.id, p_count: n, p_price: c.price });
      setBalance(me.balance - r.cost); go.disabled = false;
      const reels = $('.reels', box); reels.innerHTML = r.items.map(strip).join(''); reels.classList.toggle('many', n > 1);
      const s = spin(reels, fast ? 900 : 4600, fast ? 60 : 350); skip = s.skip; await s.done;
      setBalance(r.balance); show(r);
      if (r.value >= r.cost * 3 || r.items.some(i => i.name.startsWith('★') && i.value > c.price)) { snd.win(); confetti(); } else if (r.value > r.cost) snd.win(); else snd.drop();
      })());
    } catch (e) { go.disabled = false; fail(e); }
    busy = false; skip = null; label();
  };
  function show(r) {
    const d = r.value - r.cost, g = $('.got', box), left = new Set(r.items.map(i => i.id));
    g.innerHTML = `<p class="sum ${d > 0 ? 'up' : 'down'}">Выпало на ${usd(r.value)}, ${d > 0 ? 'плюс ' + usd(d) : d < 0 ? 'минус ' + usd(-d) : 'ровно в ноль'}</p>
      <div class="items">${r.items.map(i => `<article class="item" style="--c:${esc(i.color)}">${skin(i, `<button class="btn alt" data-s="${esc(i.id)}">Продать</button>`)}</article>`).join('')}</div>
      ${r.items.length > 1 ? '<button class="btn alt all">Продать всё</button>' : ''}`;
    const sell = async ids => {
      try { const s = await rpc('sell', { p_ids: ids }); setBalance(s.balance); toast(`Продано за ${usd(s.sum)}`);
        ids.forEach(i => { left.delete(i); const b = $(`[data-s="${i}"]`, g); b.disabled = true; b.textContent = 'Продано'; }); if (!left.size) $('.all', g)?.remove(); } catch (e) { fail(e); } };
    $$('[data-s]', g).forEach(b => (b.onclick = () => { b.disabled = true; sell([b.dataset.s]); }));
    $('.all', g)?.addEventListener('click', e => { e.target.disabled = true; sell([...left]); });
  }
}
