import { rpc, signIn, $, $$, esc, usd, skin, toast, calm } from './api.js';
import { me, fail, setBalance } from './app.js';
import { snd, confetti, ms, fastToggle } from './fx.js';
import { pause } from './feed.js';

export async function page(box) {
  if (!me.user) { box.innerHTML = '<div class="empty"><p class="big">Контракт</p><p>Сдайте от 3 до 10 скинов и получите один случайный. Войдите, чтобы увидеть инвентарь.</p><button class="btn">Войти через Discord</button></div>'; $('button', box).onclick = signIn; return; }
  let inv = await rpc('inventory'), busy = false; const mine = new Set();
  box.innerHTML = `<div class="title"><h1>Контракт</h1><p>Сдайте от 3 до 10 скинов и получите один случайный.</p></div>
    <section class="deal"><div class="paper"><h2>Контракт обмена</h2><ol id="ln"></ol><dl><div><dt>Сдаёте на</dt><dd id="s"></dd></div><div><dt>Получите скин за</dt><dd id="r"></dd></div></dl>
      <button class="btn wide" id="go"></button><div class="center">${fastToggle()}</div><p class="note">Чаще выпадает скин дешевле вложенного: дороже он выходит примерно в 28% случаев. В среднем возвращается не больше 90%.</p></div>
      <div class="side"><h2>Ваши скины</h2><div class="items sm" id="mine"></div></div></section><section id="out"></section>`;
  const sum = () => inv.filter(i => mine.has(i.id)).reduce((a, i) => a + Math.round(i.value * 100), 0) / 100;
  const draw = () => {
    const l = inv.filter(i => mine.has(i.id)), s = sum(), ok = l.length >= 3 && s >= 1 && s <= 5000;
    $('#ln', box).innerHTML = Array.from({ length: 10 }, (_, k) => l[k] ? `<li><span>${esc(l[k].name.replace('★ ', ''))}</span><b>${usd(l[k].value)}</b></li>` : `<li class="no">${k < 3 ? 'нужен скин' : 'можно добавить'}</li>`).join('');
    $('#s', box).textContent = usd(s); $('#r', box).textContent = s ? `${usd(s / 4)} – ${usd(s * 4)}` : '–';
    const g = $('#go', box); g.disabled = busy || !ok; g.textContent = l.length < 3 ? `Выберите ещё ${3 - l.length}` : s < 1 ? 'Нужно хотя бы на $1' : s > 5000 ? 'Не больше $5 000' : 'Подписать контракт';
    $('#mine', box).innerHTML = inv.map(i => `<button class="item" aria-pressed="${mine.has(i.id)}" data-i="${esc(i.id)}" style="--c:${esc(i.color)}">${skin(i)}</button>`).join('') || '<p class="note">Пусто. <a href="#/">Откройте кейс</a>, и скины появятся здесь.</p>';
    $$('[data-i]', box).forEach(b => (b.onclick = () => { if (busy) return; const i = b.dataset.i; if (mine.has(i)) mine.delete(i); else if (mine.size < 10) mine.add(i); else return toast('Не больше 10 скинов'); draw(); }));
  };
  draw();
  $('#go', box).onclick = async () => {
    if (busy) return; busy = true; $('#go', box).disabled = true;
    try {
      await pause((async () => {
        const r = await rpc('contract', { p_items: [...mine] }), p = $('.paper', box), up = r.item.value > r.sum;
        p.classList.add('signed'); snd.stamp(); await new Promise(s => setTimeout(s, calm ? 0 : ms(2600)));
        const o = $('#out', box);
        o.innerHTML = `<p class="sum ${up ? 'up' : 'down'}">${up ? 'Окупилось: плюс ' + usd(r.item.value - r.sum) : 'Минус ' + usd(r.sum - r.item.value)}</p><div class="items one"><article class="item pop" style="--c:${esc(r.item.color)}">${skin(r.item, '<button class="btn alt">Продать</button>')}</article></div>`;
        $('button', o).onclick = async e => { e.target.disabled = true; try { const s = await rpc('sell', { p_ids: [r.item.id] }); setBalance(s.balance); e.target.textContent = 'Продано'; snd.coin(); inv = inv.filter(i => i.id !== r.item.id); mine.delete(r.item.id); draw(); } catch (x) { fail(x); } };
        o.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
        if (up) { snd.win(); if (r.item.value >= r.sum * 2) confetti(); } else snd.lose();
        p.classList.remove('signed');
      })());
      mine.clear(); inv = await rpc('inventory');
    } catch (e) { fail(e); }
    busy = false; draw();
  };
}
