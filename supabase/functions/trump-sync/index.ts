// Обновляет каталог скинов (?mode=skins) и реальные цены (?mode=prices). Вызывается расписанием базы.
import { createClient } from "npm:@supabase/supabase-js@2";

const RAW = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/";
const RANK: Record<string, number> = {
  "Consumer Grade": 0, "Industrial Grade": 1, "Mil-Spec Grade": 2, "Restricted": 3, "Classified": 4, "Covert": 5, "Extraordinary": 5, "Contraband": 6,
};
const get = async (url: string) => {
  const r = await fetch(url, { headers: { "Accept-Encoding": "br, gzip" } });
  if (!r.ok) throw new Error(`${new URL(url).host}: ${r.status}`);
  return r.json();
};

// deno-lint-ignore no-explicit-any
export function packSkins(skins: any[], crates: any[]) {
  return {
    p_skins: skins.filter((s) => s.image && s.weapon?.name && s.rarity?.name in RANK).map((s) => ({
      id: s.id, name: s.name, phase: s.phase ?? null, weapon: s.weapon.name, category: s.category?.name ?? "Equipment",
      rarity: s.rarity.name, rank: RANK[s.rarity.name], color: s.rarity.color,
      fmin: s.wears?.length ? s.min_float : null, fmax: s.wears?.length ? s.max_float : null,
      st: !!s.stattrak, sv: !!s.souvenir, image: s.image,
    })),
    p_crates: crates.filter((c) => c.type === "Case").map((c, i) => ({
      id: c.id, name: c.name, image: c.image, sort: -i, skins: [...c.contains, ...c.contains_rare].map((x) => x.id),
    })),
  };
}

// Настоящая цена: самое дешёвое предложение, если скин продают хотя бы трое и оно не выбивается из справочной цены Skinport.
// deno-lint-ignore no-explicit-any
export function packPrices(items: any[]) {
  return items.flatMap((i) => {
    const s = i.suggested_price, m = i.min_price;
    const price = m && i.quantity >= 3 && (!s || (m > s * 0.3 && m < s * 1.5)) ? m : s ?? m;
    return price && /\||★/.test(i.market_hash_name) ? [[i.market_hash_name, i.version ?? "", price]] : [];
  });
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: allowed } = await sb.rpc("ts_sync_auth", { p_token: req.headers.get("x-sync-token") ?? "" });
  if (allowed !== true) return new Response("forbidden", { status: 403 });
  try {
    const mode = new URL(req.url).searchParams.get("mode");
    const { data, error } = mode === "skins"
      ? await sb.rpc("ts_sync_skins", packSkins(await get(RAW + "skins.json"), await get(RAW + "crates.json")))
      : await sb.rpc("ts_sync_prices", { p_prices: packPrices(await get("https://api.skinport.com/v1/items?app_id=730&currency=USD")) });
    if (error) throw new Error(error.message);
    return Response.json(data);
  } catch (e) {
    console.error(e);
    return new Response(String(e), { status: 500 });
  }
});
