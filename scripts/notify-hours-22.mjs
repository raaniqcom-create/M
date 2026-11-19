// إخبارُ أصحاب المحطات بتمديد الإغلاق إلى العاشرة مساءً — مرّةً واحدة.
//
//   node scripts/notify-hours-22.mjs --dry-run   ← يعرض ولا يرسل
//   node scripts/notify-hours-22.mjs
//
// ── ولماذا إخبارٌ أصلاً ──────────────────────────────────────────────────
//
// الدوامُ بياناتُ صاحب المحطة لا سياسةُ المنصّة: `stations_guard` لا يثبّت
// `opens_at`/`closes_at`، فله أن يردَّه من لوحته متى شاء. ومن يجد وقتَه تبدّل
// بلا سببٍ يظنُّ المنصّةَ عطِبت — أو يظنُّ أنّه هو من أخطأ.
//
// فالرسالةُ تقول ثلاثة: ما تبدّل، ولماذا، وكيف يُعاد في ضغطتين.
//
// ── والمسارُ هو مسارُ محادثة الإدارة نفسُه ──────────────────────────────
//
// صفٌّ في `station_messages` بـ`sender='admin'` يظهر في محادثة صاحب المحطة،
// ثمّ `owner-daily?deliver=<id>` يدفعه إشعاراً إلى جهازه وتيليجرامه. وهو
// بعينه ما يفعله زرُّ «راسل المالك» في لوحة الإدارة (`OwnerOutreach`) — فلا
// طريقَ ثانٍ يُبنى لرسالةٍ واحدة.
//
// ── ولمن تُرسَل ─────────────────────────────────────────────────────────
//
// للمعتمَدة وحدَها. والمعلّقةُ والمرفوضةُ تبدّل وقتُها كذلك (رقمُ النظام واحدٌ
// في الحالات الثلاث)، لكنّ صاحبَها لم يبدأ العملَ بعد فلا خبرَ يعنيه.
import { readFileSync } from 'node:fs';

const DRY = process.argv.includes('--dry-run');

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);

const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) {
  console.error('يلزم NEXT_PUBLIC_SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في .env.local');
  process.exit(1);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

const BODY =
  'مدّدنا وقتَ إغلاق محطتك من الثامنة إلى العاشرة مساءً (22:00)، ليبقى وقودُك ظاهراً للناس ساعتين إضافيّتين كلَّ ليلة. ' +
  'ووقتُ الافتتاح كما هو. ' +
  'وإن كان دوامُك غيرَ ذلك فعدّله بنفسك: لوحة محطتك ← الدوام ← وقت الإغلاق. ' +
  'ما تكتبه أنت يبقى ولا نغيّره.';

const rest = async (path, init = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
};

// المعتمَدةُ التي تغلق العاشرةَ الآن — أي التي مسّها الترحيل، ومعها اللتان
// كانتا عليها أصلاً. وتُستثنى الأخيرتان: لم يتبدّل عندهما شيءٌ يُخبَر عنه.
const stations = await rest(
  'stations?select=id,name,city,opens_at,closes_at,owner_id&status=eq.approved&is_demo=eq.false&is_24h=eq.false&closes_at=eq.22:00:00&opens_at=eq.07:00:00&order=city,name'
);

console.log(`محطاتٌ يُخبَر أصحابُها: ${stations.length}`);
for (const s of stations) console.log(`  ${s.name} · ${s.city}`);

// ولا تُرسَل مرّتين: من وصله الخبرُ اليومَ يُتخطّى، فإعادةُ تشغيل السكربت
// بعد انقطاعٍ تُكمل ولا تُكرّر.
const since = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
const already = await rest(
  `station_messages?select=station_id&sender=eq.admin&created_at=gte.${since}&body=like.*${encodeURIComponent('العاشرة مساءً')}*`
);
const done = new Set((already ?? []).map((m) => m.station_id));
if (done.size) console.log(`\nوصلها الخبرُ سلفاً: ${done.size} — تُتخطّى.`);

const todo = stations.filter((s) => !done.has(s.id));
console.log(`\nسيُرسل إلى: ${todo.length}`);
console.log(`\n«${BODY}»`);

if (DRY) {
  console.log('\n(تجربةٌ جافّة — لم يُرسل شيء)');
  process.exit(0);
}

let sent = 0;
let failed = 0;
for (const s of todo) {
  try {
    const [msg] = await rest('station_messages', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ station_id: s.id, sender: 'admin', body: BODY }),
    });
    // والدفعُ بعد الإدراج: الدالّةُ تقرأ الصفَّ بمعرّفه وترفض ما ليس من الإدارة.
    const r = await fetch(`${URL_}/functions/v1/owner-daily?deliver=${msg.id}`, { headers: H });
    if (!r.ok) throw new Error(`deliver ${r.status} ${(await r.text()).slice(0, 120)}`);
    sent++;
    console.log(`  ✓ ${s.name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${s.name}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log(`\nأُرسل: ${sent}${failed ? ` · سقط: ${failed}` : ''}`);
