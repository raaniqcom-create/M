// هل وصل أساسُ «الصيانة التقنية» إلى القاعدة؟ وهل أعلامُه كما تُركت؟
//
//   node scripts/fix-probe.mjs
//
// يُقرأ بمفتاح الخدمة، فيتجاوز RLS ويرى ما يراه الخادم. وهو فحصُ وصولٍ
// لا فحصُ منطق: المنطقُ مُثبَتٌ في حارس الترحيل نفسِه.
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };

const get = async (path) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H });
  const t = await r.text();
  return { ok: r.ok, status: r.status, body: t ? JSON.parse(t) : null };
};

const tables = ['fix_services', 'fix_providers', 'fix_coverage', 'fix_vehicles',
                'fix_requests', 'fix_events', 'fix_offers', 'fix_quotes', 'fix_pricing'];

let missing = 0;
for (const t of tables) {
  const r = await get(`${t}?select=*&limit=1`);
  if (!r.ok) { missing++; console.log(`✗ ${t} — ${r.status} ${JSON.stringify(r.body).slice(0, 90)}`); }
  else console.log(`✓ ${t}`);
}

const cfg = await get("app_config?select=key,value&key=like.fix\_*&order=key");
if (cfg.ok) {
  console.log('\nالأعلام:');
  for (const r of cfg.body) console.log(`  ${r.key.padEnd(24)} ${r.value === '' ? '(فارغ)' : r.value}`);
}

const svc = await get('fix_services?select=slug,title,category,mode&order=sort');
if (svc.ok) {
  const road = svc.body.filter((s) => s.category === 'road');
  const shop = svc.body.filter((s) => s.category === 'workshop');
  console.log(`\nالكتالوج: ${svc.body.length} خدمة — ${road.length} فزعة طريق، ${shop.length} ورشة`);
}

// التسعيرةُ يجب أن تكون فارغةً: لا سعرَ مخترع.
const price = await get('fix_pricing?select=id');
if (price.ok) {
  console.log(`التسعيرة: ${price.body.length} صفّاً` + (price.body.length === 0 ? ' — فارغةٌ كما يجب' : ' ⚠ فيها أرقام'));
}

process.exit(missing ? 1 : 0);
