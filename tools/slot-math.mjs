// Точный расчёт слотов: перебор всех исходов одной линии (RTP) и симуляция поля (частота выигрышей).
// node tools/slot-math.mjs > sql/03-slots.sql
const lines = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[1,0,1,2,1]];
const S = (id, w) => ({ id, w });
const slots = [
  { id: 'calm', name: 'Козырный двор', note: 'Каждая выплата больше ставки, но джекпот скромнее',
    symbols: [S('W',2),S('A',4),S('K',5),S('Q',6),S('J',7),S('spade',10),S('heart',10),S('diamond',11),S('club',11)],
    pays: { W:[130,550,2200], A:[65,220,900], K:[45,155,550], Q:[33,110,350], J:[26,90,270], spade:[16,45,135], heart:[16,45,135], diamond:[13,36,110], club:[13,36,110] } },
  { id: 'tower', name: 'Золотая башня', note: 'Платит чаще остальных, но иногда меньше ставки',
    symbols: [S('W',2),S('bar',3),S('A',5),S('K',7),S('Q',8),S('J',9),S('ten',11),S('nine',12)],
    pays: { W:[150,750,3600], bar:[90,450,2200], A:[37,150,600], K:[22,75,300], Q:[15,52,180], J:[10,37,130], ten:[6,20,65], nine:[6,17,58] } },
  { id: 'joker', name: 'Последний козырь', note: 'Высокий риск: чаще пусто, редко очень много',
    symbols: [S('W',1),S('seven',2),S('crown',3),S('bar',5),S('spade',8),S('heart',9),S('diamond',10),S('club',11)],
    pays: { W:[700,7000,70000], seven:[280,2100,14000], crown:[110,560,3500], bar:[42,210,850], spade:[11,56,210], heart:[8,35,140], diamond:[6,22,85], club:[0,17,70] } },
];
const target = { calm: .92, tower: .90, joker: .88 };
export function evalLine(cells, pays) {
  let sym = 'W', n = 0;
  for (const c of cells) { if (c !== 'W') { if (sym === 'W') sym = c; else if (c !== sym) break; } n++; }
  return n >= 3 ? pays[sym][n - 3] : 0;
}
function rtp(s) {
  const T = s.symbols.reduce((a, x) => a + x.w, 0); let e = 0;
  const rec = (d, p, cs) => { if (d === 5) { e += p * evalLine(cs, s.pays); return; } for (const x of s.symbols) rec(d + 1, p * x.w / T, [...cs, x.id]); };
  rec(0, 1, []); return e;
}
function sim(s, n = 1_000_000) {
  const T = s.symbols.reduce((a, x) => a + x.w, 0), bag = s.symbols.flatMap(x => Array(x.w).fill(x.id)); let hit = 0, win = 0;
  for (let i = 0; i < n; i++) { const g = Array.from({ length: 15 }, () => bag[Math.random() * T | 0]); let m = 0;
    for (const l of lines) m += evalLine(l.map((y, r) => g[r * 3 + y]), s.pays); if (m > 0) hit++; if (m > 10) win++; }
  return [hit / n, win / n];
}
const out = [];
slots.forEach((s, i) => {
  const r = rtp(s), [h, w] = sim(s);
  console.error(s.id, 'rtp', r.toFixed(4), 'цель', target[s.id], 'любая выплата', h.toFixed(4), 'больше ставки', w.toFixed(4));
  out.push(`  ('${s.id}', '${s.name}', '${s.note}', '${JSON.stringify({ symbols: s.symbols, pays: s.pays, lines })}', ${r.toFixed(4)}, ${h.toFixed(3)}, ${w.toFixed(3)}, ${i + 1})`);
});
console.log('-- Сгенерировано tools/slot-math.mjs, руками не править: rtp должен совпадать с таблицей выплат.\ninsert into trump.slots(id, name, note, cfg, rtp, hit, profit_chance, sort) values\n' + out.join(',\n')
  + '\non conflict (id) do update set name = excluded.name, note = excluded.note, cfg = excluded.cfg, rtp = excluded.rtp, hit = excluded.hit, profit_chance = excluded.profit_chance, sort = excluded.sort;');
