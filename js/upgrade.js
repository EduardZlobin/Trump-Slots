import { rpc, signIn, $, $$, esc, usd, pct, skin, toast, calm } from './api.js';
import { me, fail, refresh } from './app.js';
import { snd, confetti, ms, fastToggle, ticking } from './fx.js';
import { pause } from './feed.js';

export async function page(box) {
  if (!me.user) { box.innerHTML = '<div class="empty"><p class="big">Апгрейд скинов</p><p>Поставьте свои скины против более дорогого. Войдите, чтобы увидеть инвентарь.</p><button class="btn">Войти через Discord</button></div>'; $('button', box).onclick = signIn; return; }
  let inv = await rpc('inventory'), targets = [], target = null, mult = 2, q = '', busy = false, ask = 0; const mine = new Set();
  box.innerHTML = `<h1>Апгрейд</h1><section class="up"><div class="side"><h2>Ваши скины <small id="sum"></small></h2><div class="items sm" id="mine"></div></div>
    <div class="mid"><div class="wheel"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84" class="lose"/><circle cx="100" cy="100" r="84" class="win" pathLength="1"/></svg><div class="arrow"></div><div class="hub"><b id="ch">–</b><span id="hint">выберите скины</span></div></div>
      <button class="btn go wide" id="go" disabled>Рискнуть</button><div class="center">${fastToggle()}</div><p class="note">Шанс = 90% от отношения цен. Стрелка в золотом секторе: скин ваш. Мимо: поставленные скины сгорают.</p></div>
    <div class="side"><h2>Цель</h2><div class="chips" id="mult">${[1.5, 2, 3, 5, 10, 50].map(m => `<button data-m="${m}">×${String(m).replace('.', ',')}</button>`).join('')}</div>
      <input id="q" type="search" placeholder="Например, Asiimov" aria-label="Найти скин"><div class="items sm" id="tg"></div></div></section>`;
  const sum = () => inv.filter(i => mine.has(i.id)).reduce((a, i) => a + Math.round(i.value * 100), 0) / 100;
  const chance = () => target && mine.size ? Math.floor(sum() / target.value * .9 * 10000 + 1e-7) / 10000 : 0;
  const draw = () => {
    const c = chance(), ok = c >= .001 && c <= .8;
    $('#mine', box).innerHTML = inv.map(i => `<button class="item" aria-pressed="${mine.has(i.id)}" data-i="${esc(i.id)}" style="--c:${esc(i.color)}">${skin(i)}</button>`).join('') || '<p class="note">Пусто. <a href="#/">Откройте кейс</a>, и скины появятся здесь.</p>';
    $('#sum', box).textContent = mine.size ? `${mine.size} на ${usd(sum())}` : inv.length ? 'до 10 штук' : '';
    $('#ch', box).textContent = c ? pct(c) : '–'; $('#hint', box).textContent = !mine.size ? 'выберите скины' : !target ? 'выберите цель' : ok ? `на ${usd(target.value)}` : c > .8 ? 'цель слишком дешёвая' : 'цель слишком дорогая';
    $('.win', box).style.strokeDasharray = `${Math.min(c, 1)} 1`;
    $('#go', box).disabled = busy || !ok;
    $$('[data-m]', box).forEach(b => b.setAttribute('aria-pressed', !q && +b.dataset.m === mult));
    $$('#mine [data-i]', box).forEach(b => (b.onclick = () => { if (busy) return; const i = b.dataset.i; if (mine.has(i)) mine.delete(i); else if (mine.size < 10) mine.add(i); else return toast('Не больше 10 скинов'); target = null; draw(); load(); }));
  };
  const drawT = () => {
    $('#tg', box).innerHTML = targets.map(t => `<button class="item" aria-pressed="${t.variant === target?.variant}" data-v="${t.variant}" style="--c:${esc(t.color)}">${skin(t)}</button>`).join('') || `<p class="note">${mine.size ? 'Ничего не нашлось' : 'Сначала выберите свои скины слева.'}</p>`;
    $$('[data-v]', box).forEach(b => (b.onclick = () => { if (busy) return; target = targets.find(t => t.variant === +b.dataset.v); drawT(); draw(); if (innerWidth < 600) $('.mid', box).scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }));
  };
  async function load() {
    const s = sum(), k = ++ask; if (!s) { targets = []; return drawT(); }
    try { const r = await rpc('targets', q ? { p_min: Math.ceil(s * 112.5) / 100, p_max: s * 900, p_q: q } : { p_min: Math.max(s * mult, Math.ceil(s * 112.5) / 100), p_max: s * mult * 1.4 }); if (k === ask) { targets = r; drawT(); } } catch (e) { fail(e); }
  }
  $$('[data-m]', box).forEach(b => (b.onclick = () => { if (busy) return; mult = +b.dataset.m; q = $('#q', box).value = ''; target = null; draw(); load(); }));
  let tm; $('#q', box).oninput = e => { clearTimeout(tm); tm = setTimeout(() => { if (busy) return; q = e.target.value.trim(); target = null; draw(); load(); }, 300); };
  $('#go', box).onclick = async () => {
    if (busy) return; busy = true; $('#go', box).disabled = true;
    try { await pause((async () => {
      const r = await rpc('upgrade', { p_items: [...mine], p_variant: target.variant, p_price: target.value }), end = 360 * 6 + r.roll * 360;
      const ar = $('.arrow', box), an = ar.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], { duration: calm ? 1 : ms(8500), easing: 'cubic-bezier(.1,.7,.1,1)', fill: 'forwards' });
      const stop = ticking(() => { if (!ar.isConnected) return null; const m = new DOMMatrix(getComputedStyle(ar).transform); return Math.floor(Math.atan2(m.b, m.a) * 12 / Math.PI); });
      await an.finished; stop();
      $('.wheel', box).classList.toggle('good', r.win); $('.wheel', box).classList.toggle('miss', !r.win);
      toast(r.win ? `Апгрейд удался: ${usd(r.item.value)}` : 'Мимо, скины сгорели', !r.win, null); if (r.win) { snd.win(); confetti(); } else snd.lose();
      })());
      await new Promise(s => setTimeout(s, calm ? 0 : 900));
      mine.clear(); target = null; busy = false; inv = await rpc('inventory'); draw(); load(); refresh().catch(() => {});
    } catch (e) { busy = false; fail(e); draw(); }
  };
  draw(); drawT();
}
