import { $, calm } from './api.js';

// ===== звук: всё синтезируется на лету, файлов нет =====
let ac, on = localStorage.getItem('ts_sound') !== '0';
const beep = (f, t, len, type = 'triangle', vol = .08) => {
  if (!on || document.hidden) return;
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + t;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + len);
    o.connect(g).connect(ac.destination); o.start(at); o.stop(at + len);
  } catch { /* без звука тоже можно играть */ }
};
export const snd = {
  tick: () => beep(1500, 0, .03, 'square', .025),
  click: () => beep(620, 0, .05, 'triangle', .05), on: () => { beep(520, 0, .05); beep(780, .04, .07); }, off: () => { beep(600, 0, .05); beep(400, .04, .07); },
  nav: () => { beep(300, 0, .06, 'sine', .07); beep(450, .05, .08, 'sine', .07); }, hover: () => beep(1050, 0, .025, 'sine', .018), key: () => beep(900 + Math.random() * 250, 0, .025, 'square', .012),
  go: () => [196, 262, 392].forEach((f, i) => beep(f, i * .06, .16, 'sawtooth', .035)), coin: () => { beep(988, 0, .08, 'square', .03); beep(1319, .07, .22, 'square', .03); },
  note: () => { beep(700, 0, .1, 'sine', .07); beep(930, .09, .16, 'sine', .07); }, err: () => { beep(200, 0, .12, 'square', .035); beep(160, .11, .18, 'square', .035); }, stamp: () => { beep(90, 0, .22, 'sine', .3); beep(60, .02, .25, 'square', .06); },
  drop: () => { beep(330, 0, .14); beep(440, .07, .2); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, i * .09, .35)),
  lose: () => { beep(220, 0, .22, 'sawtooth', .04); beep(165, .14, .35, 'sawtooth', .04); },
};
export function soundButton() {
  const b = $('#snd'), draw = () => { b.setAttribute('aria-pressed', on); b.title = b.ariaLabel = on ? 'Выключить звук' : 'Включить звук'; };
  b.onclick = () => { on = !on; localStorage.setItem('ts_sound', on ? '1' : '0'); draw(); snd.drop(); }; draw();
}

// один обработчик на весь сайт: новая кнопка получает звук сама
export function soundEverywhere() {
  const hit = 'button,a[href],summary,select,label.fast';
  document.addEventListener('click', e => {
    const b = e.target.closest?.(hit); if (!b || b.disabled || b.id === 'snd' || b.matches('label')) return;
    if (b.matches('.go,#go,#spin,.free button')) snd.go(); else if (b.hasAttribute('data-i')) (b.getAttribute('aria-pressed') === 'true' ? snd.off : snd.on)();
    else if (b.matches('a')) snd.nav(); else if (b.matches('[data-a]')) snd.on(); else if (b.matches('[data-x],.x')) snd.off(); else snd.click();
  }, true);
  document.addEventListener('change', e => { if (e.target.type === 'checkbox') (e.target.checked ? snd.on : snd.off)(); else if (e.target.matches('select')) snd.on(); });
  document.addEventListener('input', e => { if (e.target.matches('input:not([type=checkbox])')) snd.key(); });
  let was = null; document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest?.(hit); if (b && b !== was && !b.disabled && ac) snd.hover(); was = b; });
  addEventListener('ts-toast', e => snd[e.detail]?.());
}

// ===== скорость: обычная неторопливая и быстрая, одна на все игры =====
let quick = localStorage.getItem('ts_fast') === '1';
export const ms = n => quick ? Math.round(n * .16) : n;
export const fastToggle = () => `<label class="fast"><input type="checkbox" data-fast ${quick ? 'checked' : ''}>Быстрый режим</label>`;
document.addEventListener('change', e => { if (e.target.matches('[data-fast]')) { quick = e.target.checked; localStorage.setItem('ts_fast', quick ? '1' : '0'); } });
// щёлкает каждый раз, когда read() возвращает новое число; вернёт функцию остановки
export function ticking(read) {
  let live = !calm, last = null;
  const f = () => { if (!live) return; const n = read(); if (n === null) return; if (last !== null && n !== last) snd.tick(); last = n; requestAnimationFrame(f); };
  if (live) requestAnimationFrame(f); return () => (live = false);
}

// ===== конфетти =====
export function confetti() {
  if (calm) return;
  const c = Object.assign(document.createElement('canvas'), { className: 'confetti', width: innerWidth, height: innerHeight }), x = c.getContext('2d'); document.body.append(c);
  const col = ['#f0b94f', '#eb4b4b', '#d32ce6', '#8847ff', '#4b69ff', '#fff3dc'];
  const p = Array.from({ length: 140 }, (_, i) => ({ x: innerWidth / 2, y: innerHeight * .45, vx: (Math.random() - .5) * 22, vy: -Math.random() * 17 - 3, r: Math.random() * 6, c: col[i % 6], s: 5 + Math.random() * 7 }));
  const t0 = performance.now();
  const f = t => {
    x.clearRect(0, 0, c.width, c.height);
    for (const q of p) { q.x += q.vx; q.y += q.vy; q.vy += .45; q.vx *= .985; q.r += .15; x.save(); x.translate(q.x, q.y); x.rotate(q.r); x.fillStyle = q.c; x.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); x.restore(); }
    if (t - t0 < 2600) requestAnimationFrame(f); else c.remove();
  };
  requestAnimationFrame(f);
}

// ===== лента кейса =====
const WIN = 36;
// лента крутит скины с теми же вероятностями, что и сам кейс, поэтому ножи не мелькают чаще, чем выпадают
const pick = drops => { let x = Math.random(); for (const d of drops) if ((x -= d.p) <= 0) return d; return drops.at(-1); };
export const strip = (drops, cell, win) => `<div class="strip"><div class="tape">${Array.from({ length: WIN + 6 }, (_, i) => cell(i === WIN && win ? win : pick(drops))).join('')}</div></div>`;
// крутит все ленты внутри root, возвращает { done, skip }
export function spin(root, time = 7500, step = 550) {
  const tapes = [...root.querySelectorAll('.tape')], w = tapes[0].parentNode.clientWidth, cw = tapes[0].firstChild.offsetWidth;
  const an = tapes.map((t, i) => t.animate([{ transform: `translateX(${w / 2 - cw / 2}px)` }, { transform: `translateX(${w / 2 - (WIN + .2 + Math.random() * .6) * cw}px)` }],
    { duration: calm ? 1 : ms(time + i * step), easing: 'cubic-bezier(.12,.75,.12,1)', fill: 'forwards' }));
  // щелчок на каждой границе скина под стрелкой
  const stop = ticking(() => tapes[0].isConnected ? Math.floor((w / 2 - new DOMMatrix(getComputedStyle(tapes[0]).transform).m41) / cw) : null);
  const done = Promise.all(an.map(a => a.finished)).then(() => { stop(); tapes.forEach(t => t.children[WIN].classList.add('hit')); });
  return { done, skip: () => an.forEach(a => a.finish()) };
}
