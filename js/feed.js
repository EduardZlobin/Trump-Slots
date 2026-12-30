import { rpc, $, esc, usd, img } from './api.js';

const FROM = { case: 'кейс', free: 'бесплатный кейс', battle: 'баттл', upgrade: 'апгрейд', contract: 'контракт' };
let seen = null, held = [];
const card = (i, top) => {
  const [w, n] = i.name.replace('★ ', '').split(' | '), href = i.from === 'battle' ? '#/battle' : i.from === 'upgrade' ? '#/upgrade' : i.from === 'contract' ? '#/contract' : '#/case/' + encodeURIComponent(i.case || '');
  return `<a class="live${top ? ' best' : ''}" href="${href}" style="--c:${esc(i.color)}" title="${esc(`${i.name}: ${FROM[i.from] || ''} ${i.case_name || ''}`)}"><img src="${img(i.image, 128)}" alt=""><span><b>${top ? 'Топ дня' : esc(n || w)}</b><i>${usd(i.value)}</i></span></a>`;
};
// пока крутится лента, новые дропы придерживаем: иначе результат видно раньше, чем он выпал
let hold = 0;
export const pause = async p => { hold++; try { return await p; } finally { hold--; load(); } };
async function load() {
  if (document.hidden || hold) return;
  const box = $('#feed');
  try {
    const { last, top } = await rpc('feed'); if (hold) return;
    box.hidden = !last.length; const key = last.map(i => i.id).join() + top?.id; if (key === seen) return;
    seen = key; const old = new Set(held); held = last.map(i => i.id);
    box.innerHTML = `<p><i></i>Живые дропы</p>${top ? card(top, true) : ''}<div>${last.map(i => card(i)).join('')}</div>`;
    if (old.size) last.forEach((i, k) => { if (!old.has(i.id)) box.lastChild.children[k].classList.add('new'); });
  } catch { box.hidden = !seen; } // лента не главная: без неё сайт работает
}
export function startFeed() { load(); setInterval(load, 12000); document.addEventListener('visibilitychange', load); }
