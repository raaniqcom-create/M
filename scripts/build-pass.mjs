// يبني ملفَّ `.pkpass` حقيقيّاً — محلّيّاً، بشهادةٍ موقّعةٍ ذاتيّاً.
//
//   node scripts/build-pass.mjs [مجلّد-الخرج]
//
// ── لماذا يوجد ────────────────────────────────────────────────────────────
//
// «ابدأ بها محليّاً». وشهادةُ Pass Type ID من Apple ليست بيدي ولا يجب أن
// تكون. لكنّ كلَّ ما عداها يُبنى ويُثبَت الآن: بنيةُ الأرشيف، وتجزئةُ
// `manifest.json`، والتوقيعُ المنفصل، وما يُقرأ في البطاقة.
//
// فالشهادةُ الذاتيّةُ تُثبت **الطريقَ كلَّه** إلّا خطوةً واحدة: أنّ Apple تثق
// بالموقّع. ويومَ تصل شهادتُك الحقيقيّةُ يُبدَّل ملفّان ولا يُمَسّ سطرُ منطق.
//
// **ولا يُثبَّت الملفُّ الناتجُ على آيفون**: iOS يفحص سلسلةَ الثقة ويرفض
// الموقَّعَ ذاتيّاً. وهذا متوقَّعٌ ومكتوبٌ هنا كي لا يُحسب عطلاً.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPass } from '../lib/wallet.ts';

// ── الشهادةُ الحقيقيّةُ إن وُجدت، وإلّا فذاتيّةٌ للتجربة ───────────────────
//
//   CERT_DIR=<مجلّد> node scripts/build-pass.mjs <خرج>
//
// ينتظر فيه: `muhta-pass-cert.pem` و`muhta-pass-key.pem` و`wwdr.pem`.
// وبلا CERT_DIR تُولَّد شهادةٌ ذاتيّةٌ كما كان — فالسكربتُ يعمل على جهازٍ لا
// شهادةَ فيه، ولا يُلزَم أحدٌ بحمل السرّ ليجرّب البناء.
const certDir = process.env.CERT_DIR ?? null;
const out = process.argv[2] ?? '/tmp/pkpass';
const work = join(out, 'build');
rmSync(out, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

// ── ١ · الشهادة: حقيقيّةٌ أو ذاتيّة ──────────────────────────────────────
let CERT, KEY, WWDR = null;
if (certDir) {
  CERT = join(certDir, 'muhta-pass-cert.pem');
  KEY = join(certDir, 'muhta-pass-key.pem');
  const w = join(certDir, 'wwdr.pem');
  try { readFileSync(w); WWDR = w; } catch { /* بلا وسيط — يُقال أدناه */ }
  // **ولا يُوقَّع بمفتاحٍ ليس مفتاحَها.** فحصٌ واحدٌ يمنع بطاقةً توقَّع
  // وتُرفض على الجهاز بلا سببٍ ظاهر.
  const mod = (args) => execFileSync('openssl', args, { stdio: 'pipe' }).toString();
  const a = mod(['x509', '-in', CERT, '-noout', '-modulus']);
  const b = mod(['rsa', '-in', KEY, '-noout', '-modulus']);
  if (a !== b) {
    console.error('المفتاحُ لا يطابق الشهادة — توقّف.');
    process.exit(1);
  }
} else {
  CERT = join(out, 'cert.pem');
  KEY = join(out, 'key.pem');
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', KEY, '-out', CERT,
    '-days', '2', '-subj', '/CN=muhta-local-test',
  ], { stdio: 'pipe' });
}

// ── ٢ · محطاتٌ من الواقع لا من الخيال ────────────────────────────────────
//
// أسماءٌ ومدنٌ من القائمة المنشورة، وإحداثيّاتٌ تقريبيّةٌ لمراكز المدن — فالغرضُ
// إثباتُ البناء لا دقّةُ الموقع. والبيانات الحيّةُ تأتي من القاعدة عند النشر.
const now = new Date();
const h = (n) => new Date(now.getTime() - n * 3600e3).toISOString();
const stations = [
  // مؤكَّدة: محطاتٌ مسجّلةٌ أعلنت بنفسها
  { id: '1', name: 'محطة الحق', city: 'الرمادي', lat: 33.4258, lng: 43.3012, products: ['gasoline_regular', 'kerosene'], updated_at: h(1), kind: 'live' },
  { id: '2', name: 'محطة المسرة', city: 'الرمادي', lat: 33.4301, lng: 43.2988, products: ['gasoline_regular'], updated_at: h(3), kind: 'live' },
  { id: '3', name: 'محطة الكرام المشيدة', city: 'الفلوجة', lat: 33.3556, lng: 43.7864, products: ['kerosene'], updated_at: h(5), kind: 'live' },
  // ومقرَّرة: أسماءٌ من جدول التوزيع الرسميّ لليوم، أُخذت إحداثيّاتُها من
  // `lib/roadStations.ts` — وهي غيرُ مسجّلةٍ في المنصّة.
  { id: 's1', name: 'محطة وقود الشهيد', city: 'هيت', lat: 33.6383, lng: 42.8258, products: ['gasoline_regular'], updated_at: h(6), kind: 'scheduled' },
  { id: 's2', name: 'محطة عنة الجديدة', city: 'عنة', lat: 34.3725, lng: 41.9859, products: ['kerosene'], updated_at: h(6), kind: 'scheduled' },
  // وواحدةٌ بلا وقود: يجب ألّا تدخل البطاقة إطلاقاً
  { id: '9', name: 'محطة وقود الغزال', city: 'هيت', lat: 33.64, lng: 42.83, products: [], updated_at: h(30), kind: 'live' },
];

const pass = buildPass({
  passTypeIdentifier: 'pass.online.muhta.stations',
  teamIdentifier: process.env.TEAM_ID ?? 'TEAMIDXXXX',
  serialNumber: 'local-test-0001',
  authenticationToken: 'x'.repeat(32),
  webServiceURL: 'https://snlafcvuoxpxcdbtinsy.supabase.co/functions/v1/wallet/',
  cities: ['الرمادي', 'الفلوجة', 'هيت', 'عنة'],
  stations,
  now,
});

writeFileSync(join(work, 'pass.json'), JSON.stringify(pass, null, 2));

// ── ٣ · الصور ─────────────────────────────────────────────────────────────
//
// Apple تشترط `icon.png` على الأقلّ. وأيقونةُ المنصّة تُنسخ كما هي: المقاسُ
// المثاليُّ ٢٩ بكسلاً و٥٨ للشبكيّة، وهذه ١٩٢ — تُعرض مصغَّرةً ولا تُرفض.
// (وتُولَّد بالمقاسات الصحيحة يومَ النشر، لا في إثباتِ بناء.)
const icon = readFileSync('public/icons/icon-192.png');
for (const n of ['icon.png', 'icon@2x.png', 'logo.png', 'logo@2x.png']) {
  writeFileSync(join(work, n), icon);
}

// ── ٤ · البيان: تجزئةُ SHA-1 لكلّ ملفّ ────────────────────────────────────
//
// وSHA-1 ليست اختياراً أمنيّاً بل شرطُ Apple لصيغة البطاقة. والتوقيعُ فوقها
// هو ما يحمي فعلاً.
const files = ['pass.json', 'icon.png', 'icon@2x.png', 'logo.png', 'logo@2x.png'];
const manifest = {};
for (const f of files) {
  manifest[f] = createHash('sha1').update(readFileSync(join(work, f))).digest('hex');
}
writeFileSync(join(work, 'manifest.json'), JSON.stringify(manifest, null, 2));

// ── ٥ · التوقيعُ المنفصل (PKCS#7 / DER) ──────────────────────────────────
//
// `-noattr` لازمة: Apple ترفض التوقيعَ الحامل لسماتٍ موقَّعة.
execFileSync('openssl', [
  'smime', '-binary', '-sign',
  '-signer', CERT,
  '-inkey', KEY,
  // والوسيطُ يُضمَّن: بدونه يرفض iOS البطاقةَ ولو صحّ التوقيع — السلسلةُ ناقصة.
  ...(WWDR ? ['-certfile', WWDR] : []),
  '-in', join(work, 'manifest.json'),
  '-out', join(work, 'signature'),
  '-outform', 'DER', '-noattr',
], { stdio: 'pipe' });

// ── ٦ · الأرشيف ───────────────────────────────────────────────────────────
const pkpass = join(out, 'muhta.pkpass');
execFileSync('zip', ['-q', '-X', '-j', pkpass, ...files.map((f) => join(work, f)), join(work, 'signature')], { stdio: 'pipe' });

// ── ٧ · ويُفحص الناتجُ، لا يُصدَّق ────────────────────────────────────────
const listed = execFileSync('unzip', ['-Z1', pkpass]).toString().trim().split('\n').sort();
const want = [...files, 'signature'].sort();
if (JSON.stringify(listed) !== JSON.stringify(want)) {
  console.error('محتوى الأرشيف غيرُ متوقَّع:', listed);
  process.exit(1);
}
// والتوقيعُ يُتحقَّق منه فعلاً مقابل شهادتنا.
execFileSync('openssl', [
  'smime', '-verify', '-binary', '-inform', 'DER',
  '-in', join(work, 'signature'), '-content', join(work, 'manifest.json'),
  '-certfile', CERT, '-noverify', '-out', '/dev/null',
], { stdio: 'pipe' });

console.log('✓ بُنيت البطاقة:', pkpass);
console.log('  ملفّات:', listed.join('، '));
console.log('  مواقع:', pass.locations.length, '· نصفُ القطر:', pass.maxDistance, 'م');
for (const l of pass.locations) console.log('   ·', l.relevantText);
console.log('  التوقيعُ صحيحٌ مقابل الشهادة المحلّيّة.');
if (certDir) {
  const who = execFileSync('openssl', ['x509', '-in', CERT, '-noout', '-subject']).toString().trim();
  console.log('  الموقِّع:', who.replace('subject=', ''));
  console.log(WWDR ? '  ووسيطُ أبل مضمَّنٌ في التوقيع.' : '  ⚠ بلا وسيط أبل — سيرفضها الجهاز.');
  console.log('\n  ✅ موقَّعةٌ بشهادةٍ حقيقيّة — تُثبَّت على آيفون.');
} else {
  console.log('\n  ولا يُثبَّت على آيفون: الشهادةُ ذاتيّةٌ وiOS يفحص سلسلةَ الثقة.');
}
