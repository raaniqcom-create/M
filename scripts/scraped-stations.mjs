// يقرأ مخرجاتِ كاشط خرائط Google ويقابلها بما تعرفه المنصّة.
//
//   node scripts/scraped-stations.mjs <ملفّ…>            ← تقريرٌ يُقرأ ولا يكتب
//   node scripts/scraped-stations.mjs <ملفّ…> --csv out.csv   ← يُخرج صيغةَ المنظّف
//
// ── لماذا جسرٌ لا أداةٌ داخل المشروع ──────────────────────────────────────
//
// «أريد تنصيب هذه الأداة في المشروع» (صاحبُ المنصّة، ٢١ أيلول ٢٠٢٦) — وهي
// `google-maps-scraper-kit`: حاويةُ Docker تُصغي على المنفذ 8080 وتسأل خرائطَ
// Google. ولا تُنصَّب هنا:
//
//   · تعمل على حاسبة صاحب المنصّة (Docker Desktop)، والمشروعُ ملفّاتٌ ساكنة.
//   · والمستودعُ لا يبتلع حاويةً ولا يشغّلها.
//
// **والمشروعُ يملك نصفَ الطريق أصلاً.** `scripts/road-stations.mjs` يبتلع
// CSV من نقاط الخرائط ويُنتج `lib/roadStations.ts`، ومعه تنظيفٌ بُني
// بالتجربة: التصنيفُ حَكَمٌ، وما ليس محطةً يُرمى، والمتجاورُ دون ٢٥٠ متراً
// محطةٌ واحدة. فالناقصُ حلقةٌ واحدة: صيغةُ الكاشط ↤ صيغةُ المنظّف. وهي هذه.
//
// ── ولا يُكتب شيءٌ على محطةٍ قائمةٍ تلقائيّاً ────────────────────────────
//
// قاعدةُ المشروع: «لا حذف تلقائي عند تشابه المحطات — يُعرض التشابه، والقرار
// للمدير بعد مكالمة». وموقعٌ وضعه صاحبُ محطةٍ بيده أصدقُ من نقطةٍ على خريطة.
//
// فهذا السكربتُ **يقرأ ويقارن ويقول**، ولا يعدّل حرفاً. والتقريرُ ثلاثةُ
// أقسام: جديدةٌ لا نعرفها، وبعيدةٌ عن موقعنا (يُراجَع أيُّهما الصواب)،
// ومطابِقةٌ لا عملَ فيها.
//
// ── وحقولُ الكاشط تُقرأ بأسمائها المحتملة ───────────────────────────────
//
// مخرجاتُ `gosom/google-maps-scraper` تختلف بين CSV وJSON وبين إصداراته.
// فتُجرَّب أسماءٌ معروفةٌ لكلّ حقل، وإن لم يُعرف حقلٌ طُبعت الرؤوسُ الموجودةُ
// كما هي — فيُقال ما وُجد بدل أن يسقط الملفُّ صامتاً.
import { readFileSync, writeFileSync } from 'node:fs';
import { ROAD_STATIONS } from '../lib/roadStations.ts';
import { metresBetween, normalizeName, searchKnownFuel } from '../lib/nearbyFuel.ts';

/** أبعدُ من هذا يُعدّ موقعاً مختلفاً يُراجَع — وهو حدُّ الدمج في المنظّف. */
const MOVED_M = 250;

/** ما يقوله الكاشطُ عن نوع المكان حين يكون محطةَ وقود. */
const FUEL = /gas.?station|محطة.?وقود|petrol|fuel/i;

const NAME_KEYS = ['name_ar', 'name_en', 'title', 'name', 'business_name'];
const LAT_KEYS = ['lat', 'latitude'];
const LNG_KEYS = ['lng', 'lon', 'lng_', 'longitude'];
const CAT_KEYS = ['category', 'categories', 'type', 'main_category'];
const PHONE_KEYS = ['phone', 'phone_number', 'telephone'];
const ADDR_KEYS = ['address', 'complete_address', 'full_address'];

const pick = (row, keys) => {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
};

/** CSV بفواصلَ واقتباساتٍ — الصيغةُ نفسُها التي يقرأها `road-stations.mjs`. */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length) return [];
  const head = rows.shift().map((h) => h.trim());
  return rows
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

function readRows(file) {
  const text = readFileSync(file, 'utf8');
  if (file.endsWith('.json') || text.trimStart().startsWith('[') || text.trimStart().startsWith('{')) {
    const j = JSON.parse(text);
    if (Array.isArray(j)) return j;
    for (const k of ['results', 'data', 'places', 'items']) if (Array.isArray(j[k])) return j[k];
    return [j];
  }
  return parseCsv(text);
}

const argv = process.argv.slice(2);
const csvAt = argv.indexOf('--csv');
const csvOut = csvAt > -1 ? argv[csvAt + 1] : null;
// وقيمةُ `--csv` ليست ملفَّ دخل: تُستثنى بموضعها لا بشكلها. و`indexOf` تردّ
// ‎-1 حين لا تُمرَّر، فـ`csvAt + 1` تصير صفراً — فيسقط أوّلُ ملفّ.
const skip = csvAt > -1 ? csvAt + 1 : -1;
const files = argv.filter((a, i) => !a.startsWith('--') && i !== skip);

if (!files.length) {
  console.error('استعمال: node scripts/scraped-stations.mjs <ملفّ…> [--csv out.csv]');
  console.error('الملفُّ مخرجاتُ الكاشط — CSV أو JSON.');
  process.exit(1);
}

const places = [];
let skippedCategory = 0, skippedCoords = 0, unknownShape = 0;

for (const f of files) {
  const rows = readRows(f);
  if (!rows.length) {
    console.error(`⚠️ ${f}: لا صفوفَ فيه.`);
    continue;
  }
  for (const r of rows) {
    const name = pick(r, NAME_KEYS);
    const lat = Number(pick(r, LAT_KEYS));
    const lng = Number(pick(r, LNG_KEYS));
    if (!name && !Number.isFinite(lat)) { unknownShape++; continue; }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { skippedCoords++; continue; }
    const cat = pick(r, CAT_KEYS);
    // والتصنيفُ حَكَمٌ حين يوجد — كما في `road-stations.mjs`. وحين لا يوجد
    // يُقبل السطر: ملفُّ بحثٍ عن محطةٍ بعينها لا تصنيفَ فيه.
    if (cat && !FUEL.test(cat)) { skippedCategory++; continue; }
    places.push({ name, lat, lng, phone: pick(r, PHONE_KEYS), address: pick(r, ADDR_KEYS), cat });
  }
  if (unknownShape && !places.length) {
    console.error(`⚠️ ${f}: لم أعرف حقولَه. الرؤوسُ الموجودة:`);
    console.error('   ' + Object.keys(rows[0]).join(' · '));
  }
}

if (!places.length) {
  console.error('لا أماكنَ مقروءة. أرسل لي صفّاً واحداً من الملفّ لأضبط أسماءَ الحقول.');
  process.exit(1);
}

// ── المقابلة ────────────────────────────────────────────────────────────
const fresh = [], moved = [], renamed = [], same = [];

for (const p of places) {
  // أقربُ ما نعرفه إليه مكاناً — لا اسماً: الأسماءُ تختلف والمكانُ لا يكذب.
  let near = null, nearM = Infinity;
  for (const s of ROAD_STATIONS) {
    const m = metresBetween({ lat: p.lat, lng: p.lng }, { lat: s.la, lng: s.lo });
    if (m < nearM) { nearM = m; near = s; }
  }
  // وبالاسم أيضاً: محطةٌ نعرفها بموقعٍ خاطئٍ تبعد كثيراً وتتطابق اسماً.
  const byName = searchKnownFuel(p.name, 1)[0];
  const sameName = byName && byName.score >= 70 ? byName.station : null;

  if (nearM <= MOVED_M) {
    // **وقريبٌ باسمٍ آخرَ ليس «لا عملَ فيه».** حدُّ الدمج ٢٥٠ متراً، وفي
    // الرمادي ثلاثةُ أسماءٍ لموضعٍ واحد — لكنّه قد يكون محطتين متجاورتين
    // حقّاً. فيُفصل ليراه صاحبُ المنصّة بدل أن يُبتلع في «مطابِقة».
    const differs = normalizeName(p.name) !== normalizeName(near.n) && !searchKnownFuel(p.name, 1).some((h) => h.station.n === near.n && h.score >= 70);
    (differs ? renamed : same).push({ p, near, m: nearM });
  } else if (sameName) {
    moved.push({ p, near: sameName, m: metresBetween({ lat: p.lat, lng: p.lng }, { lat: sameName.la, lng: sameName.lo }) });
  } else {
    fresh.push({ p, near, m: nearM });
  }
}

const km = (m) => (m / 1000).toFixed(1);
console.log(`قرأتُ ${places.length} مكاناً من ${files.length} ملفّ.`);
if (skippedCategory) console.log(`  وتُركت ${skippedCategory} — تصنيفُها ليس محطةَ وقود.`);
if (skippedCoords) console.log(`  وتُركت ${skippedCoords} — بلا إحداثيّات.`);

console.log(`\n══ جديدةٌ لا نعرفها (${fresh.length}) ══`);
for (const { p, near, m } of fresh) {
  console.log(`  + ${p.name}`);
  console.log(`      ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}${p.phone ? ' · ' + p.phone : ''}`);
  if (near) console.log(`      أقربُ ما نعرفه: ${near.n} (${near.c}) على ${km(m)} كم`);
}

console.log(`\n══ نعرفها وموقعُنا مختلف (${moved.length}) ══`);
for (const { p, near, m } of moved) {
  console.log(`  ~ ${p.name}`);
  console.log(`      عندنا: ${near.n} (${near.c}) — ${near.la.toFixed(5)}, ${near.lo.toFixed(5)}`);
  console.log(`      الكاشط: ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} — الفرق ${km(m)} كم`);
}

console.log(`\n══ قريبةٌ مكاناً واسمُها مختلف — راجعها (${renamed.length}) ══`);
for (const { p, near, m } of renamed) {
  console.log(`  ? عندنا «${near.n}» (${near.c}) — والكاشط «${p.name}» على ${Math.round(m)} م`);
  console.log(`      أهما واحدةٌ باسمين، أم جارتان؟`);
}

console.log(`\n══ مطابِقةٌ لا عملَ فيها (${same.length}) ══`);
for (const { p, near, m } of same) {
  console.log(`  = ${near.n} (${Math.round(m)} م)`);
}

console.log(
  `\nولا شيءَ كُتب. المراجعةُ لصاحب المنصّة: موقعٌ وضعه صاحبُ محطةٍ بيده` +
    ` أصدقُ من نقطةٍ على خريطة.`
);

// ── وصيغةُ المنظّف حين تُطلب ─────────────────────────────────────────────
if (csvOut) {
  const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = ['category,lat,lng,name_ar,name_en'];
  for (const p of places) {
    lines.push(['gas_station', p.lat, p.lng, esc(p.name), ''].join(','));
  }
  writeFileSync(csvOut, lines.join('\n') + '\n');
  console.log(`\nوكُتبت صيغةُ المنظّف في ${csvOut} — ${places.length} صفّاً.`);
  console.log(`ثمّ: node scripts/road-stations.mjs ${csvOut}`);
}
