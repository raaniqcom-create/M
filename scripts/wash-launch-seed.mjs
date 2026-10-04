// تجهيزُ قسم المغاسل للفتح — مرّةً واحدة، بمفتاح الخدمة.
//
//   node scripts/wash-launch-seed.mjs --dry-run   ← يعرض ولا يكتب
//   node scripts/wash-launch-seed.mjs
//
// ── ولماذا سكربتٌ لا هجرة ────────────────────────────────────────────────
//
// الهجراتُ تبني ولا تمحو بيانات، و`20260918_wash_plans.sql` ينصّ في رأسه:
// «ولا تُحذف بياناتُ المغسلة أبداً» — ولذلك لا سياسةَ DELETE على `car_washes`
// لأيّ دور. والحذفُ هنا **استثناءٌ مؤرَّخٌ بإذنٍ صريح**: أكّد صاحبُ المنصّة أنّ
// الثلاثَ تجاربُه هو («تجربةٌ منّي — احذفها مع التجريبيّتين»، ٥ تشرين الأوّل
// ٢٠٢٦)، ولا صاحبَ غيرُه يخسر شيئاً. فيُكتب الاستثناءُ في مكانه ويُسمّى، ولا
// يصير قاعدةً في ملفِّ هجرةٍ تُعاد على كلّ قاعدةٍ إلى الأبد.
//
// وهو **غيرُ عكوس**: الحذفُ يجرّ بالتتالي حجوزاتِ المغسلة وخدماتِها وعروضَها
// ومشاهداتِها وطوابعَها. فيُطبع ما سيُحذف أوّلاً، و`--dry-run` يقف عند الطبع.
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

const rest = async (path, init = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${text.slice(0, 300)}`);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** التجاربُ الثلاث — **بالاسم الحرفيّ** لا بنمط «تجربة»: نمطٌ فضفاضٌ يبتلع
 *  مغسلةً حقيقيّةً سمّاها صاحبُها «مغسلة التجربة» بعد شهر. */
const DOOMED = ['تجربة', 'مغسلة النخيل — تجريبية', 'مفسلة المحطة'];

/** الباقيةُ: تُسمّى بالصواب وتُمنح باقةَ الإطلاق. */
const KEEP_FROM = 'غسل الايمان';
const KEEP_TO = 'مغسلة الايمان';
const PLAN = 'launch';

const washes = await rest('car_washes?select=id,name,city,status,plan,phone_hidden');
console.log(`المغاسلُ في القاعدة: ${washes.length}`);
for (const w of washes) console.log(`  ${w.name} | ${w.city} | ${w.status} | ${w.plan}`);

const doomed = washes.filter((w) => DOOMED.includes(w.name));
const keep = washes.find((w) => w.name === KEEP_FROM || w.name === KEEP_TO);

if (doomed.length !== DOOMED.length) {
  console.log(`\n⚠️  المطلوبُ حذفُ ${DOOMED.length} ووُجد ${doomed.length} — لا يُحذف شيءٌ على الشكّ.`);
  console.log(`    المفقود: ${DOOMED.filter((n) => !doomed.some((w) => w.name === n)).join(' · ') || '—'}`);
  process.exit(1);
}
if (!keep) {
  console.log(`\n⚠️  «${KEEP_FROM}» غيرُ موجودة — لا يُحذف شيء.`);
  process.exit(1);
}

// وما يُجرّ معها يُعدّ ويُطبع: الحذفُ لا يُفاجئ.
console.log('\nسيُحذف:');
for (const w of doomed) {
  const [b, s, o] = await Promise.all([
    rest(`wash_bookings?select=id&wash_id=eq.${w.id}`),
    rest(`wash_services?select=id&wash_id=eq.${w.id}`),
    rest(`wash_offers?select=id&wash_id=eq.${w.id}`),
  ]);
  console.log(`  ${w.name} — ${b.length} حجزاً · ${s.length} خدمةً · ${o.length} عرضاً`);
}
console.log(`\nوتبقى: «${keep.name}» → تُسمّى «${KEEP_TO}» وتُمنح باقة «${PLAN}» وتُعتمد.`);

if (DRY) {
  console.log('\n(تجربةٌ جافّة — لم يُكتب شيء)');
  process.exit(0);
}

for (const w of doomed) {
  await rest(`car_washes?id=eq.${w.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  console.log(`حُذفت: ${w.name}`);
}

// والاعتمادُ والباقةُ معاً: `status` و`plan` يحرسهما المُشغّل عن غير الإدارة،
// ومفتاحُ الخدمة يمرّ — `auth.uid()` فارغٌ فيعدّه الحارسُ إدارة.
await rest(`car_washes?id=eq.${keep.id}`, {
  method: 'PATCH',
  headers: { Prefer: 'return=minimal' },
  body: JSON.stringify({ name: KEEP_TO, plan: PLAN, status: 'approved', paid_until: null }),
});
console.log(`عُدّلت: ${KEEP_TO} · ${PLAN} · approved`);

const after = await rest('washes_public?select=id,name,phone,published,listed,plan:id');
console.log('\nالمنظورُ العامّ بعدها:');
for (const w of after) console.log(`  ${w.name} | phone: ${w.phone} | published: ${w.published} | listed: ${w.listed}`);
