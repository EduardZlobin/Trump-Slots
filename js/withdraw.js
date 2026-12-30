import { sb, rpc, signIn, $, $$, esc, usd, skin, img, toast, calm, BANK } from './api.js';
import { me, fail } from './app.js';
import { snd, confetti, ms, fastToggle } from './fx.js';

export async function page(box) {
  if (!me.user) { box.innerHTML = '<div class="empty"><p class="big">Вывод скинов</p><p>Выберите скины, и они превратятся в деньги на карте JokerBank. Войдите, чтобы увидеть инвентарь.</p><button class="btn">Войти через Discord</button></div>'; $('button', box).onclick = signIn; return; }
  const [list, { data: cards, error }] = await Promise.all([rpc('inventory'), sb.from('cards').select('id,name,number,currency').order('created_at')]);
  if (error) throw error;
  let inv = list, busy = false; const mine = new Set();
  box.innerHTML = `<div class="title"><h1>Вывод скинов</h1><p>Выберите скины, и они превратятся в деньги на карте JokerBank.</p></div>
    <section class="cashout"><div class="side"><div class="title"><h2>Ваши скины</h2><button class="btn alt" id="all"></button></div><div class="items sm" id="mine"></div></div>
      <div class="till"><div id="belt" class="belt" aria-hidden="true"></div><p class="huge" id="sum"></p><p id="cnt"></p>
        ${cards?.length ? `<label for="card">Карта JokerBank</label><select id="card">${cards.map(c => `<option value="${esc(c.id)}">${esc(c.name)} ••${esc(c.number.slice(-4))} (${esc(c.currency)})</option>`).join('')}</select>
        <button class="btn wide" id="go"></button><div class="center">${fastToggle()}</div>` : `<p>В JokerBank нет карт. <a href="${BANK}">Создать карту</a></p>`}
        <p class="note" id="fee"></p></div></section>`;
  const sum = () => inv.filter(i => mine.has(i.id)).reduce((a, i) => a + Math.round(i.value * 100), 0) / 100;
  const cur = () => cards?.find(c => c.id === $('#card', box)?.value)?.currency || 'USD', net = s => cur() === 'USD' ? s : Math.round(s * 96) / 100;
  const total = () => {
    const s = sum(), g = $('#go', box); $('#sum', box).textContent = usd(net(s)); $('#cnt', box).textContent = mine.size ? `Выбрано скинов: ${mine.size}, на ${usd(s)}` : 'Скины ещё не выбраны';
    if (g) { g.disabled = busy || s < 1; g.textContent = busy ? 'Выводим…' : !mine.size ? 'Выберите скины' : s < 1 ? 'Вывод от $1' : `Вывести ${usd(net(s))}`; }
    $('#fee', box).textContent = cur() === 'USD' ? 'Скин выводится за полную цену, без комиссии.' : `Карта не в долларах: банк удержит 4% за обмен. ${cur()} придут по курсу JokerBank.`;
    $('#all', box).hidden = !inv.length; $('#all', box).textContent = mine.size === inv.length ? 'Снять выбор' : 'Выбрать все';
  };
  const draw = () => {
    $('#mine', box).innerHTML = inv.map(i => `<button class="item" aria-pressed="${mine.has(i.id)}" data-i="${esc(i.id)}" style="--c:${esc(i.color)}">${skin(i)}</button>`).join('') || '<p class="note">Пусто. <a href="#/">Откройте кейс</a>, и скины появятся здесь.</p>';
    $$('[data-i]', box).forEach(b => (b.onclick = () => { if (busy) return; const i = b.dataset.i, on = !mine.has(i); on ? mine.add(i) : mine.delete(i); b.setAttribute('aria-pressed', on); total(); })); total();
  };
  $('#all', box).onclick = () => { if (busy) return; if (mine.size === inv.length) mine.clear(); else inv.forEach(i => mine.add(i.id)); draw(); };
  $('#card', box)?.addEventListener('change', total);
  draw();
  $('#go', box)?.addEventListener('click', async () => {
    if (busy) return; busy = true; total();
    try {
      const gone = inv.filter(i => mine.has(i.id)), r = await rpc('withdraw_items', { p_items: gone.map(i => i.id), p_card: $('#card', box).value });
      // деньги уже на карте, дальше только показ: скины по одному превращаются в доллары
      const belt = $('#belt', box), out = $('#sum', box), show = gone.slice(0, 12), rest = gone.length - show.length; let acc = 0;
      $('#cnt', box).textContent = 'Скины превращаются в деньги…'; out.textContent = usd(0);
      for (const [k, i] of show.entries()) {
        if (!belt.isConnected) return;
        belt.innerHTML = `<div class="melt" style="--c:${esc(i.color)};--t:${ms(900)}ms"><img src="${img(i.image, 192)}" alt=""><b>${usd(i.value)}</b></div>`;
        await new Promise(s => setTimeout(s, calm ? 0 : ms(900))); acc += Number(i.value);
        out.textContent = usd(k === show.length - 1 ? r.net : net(acc)); snd.coin();
      }
      belt.innerHTML = `<div class="paid">✓</div>`; snd.win(); confetti();
      $('#cnt', box).textContent = `Деньги на карте, чек ${r.receipt_id}` + (rest > 0 ? `. Скинов выведено: ${gone.length}` : '');
      toast(`${usd(r.net)} на карте JokerBank`, false, null);
      inv = inv.filter(i => !mine.has(i.id)); mine.clear(); const text = [$('#cnt', box).textContent, out.textContent]; busy = false; draw(); [$('#cnt', box).textContent, out.textContent] = text;
    } catch (e) { busy = false; fail(e); inv = await rpc('inventory').catch(() => inv); [...mine].forEach(i => inv.some(x => x.id === i) || mine.delete(i)); draw(); }
  });
}
