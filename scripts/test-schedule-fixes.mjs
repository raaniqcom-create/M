// تصحيحاتُ صاحب المنصّة تُحفظ فتُطبَّق وحدَها في الجداول التالية.
//
//   node scripts/test-schedule-fixes.mjs
//
// «أضفتُ في جدول أمس وصحّحتُ ١٨ اسمَ محطةٍ وعنوانَها — أريد عند إضافتها مرّةً
// أخرى يتعرّف عليها البوت مباشرة» (٢١ أيلول ٢٠٢٦).
//
// والمقيسُ هنا هو المطابِق وحدَه: القراءةُ من القاعدة والكتابةُ فيها في
// `supabase/functions/telegram/index.ts`، وما بينهما خريطةٌ تُمرَّر.
import assert from 'node:assert/strict';
import { normalizeName } from '../lib/nearbyFuel.ts';
import { MATCH_FLOOR, matchLine, readSchedule } from '../lib/schedule.ts';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

/** كما تبنيها `scheduleFixes()` في البوت: بمفتاح التطبيع. */
const fixes = (pairs) => new Map(pairs.map(([raw, fix]) => [normalizeName(raw), fix]));

console.log('الاسمُ المصحَّح يُعرف في الجدول التالي:');
ok('اسمٌ لا يعرفه المسحُ ولا القوائم — كان يبقى خاماً، فصار يُعرف', () => {
  const raw = 'محطة ابو سيف الجديدة';
  // قبل التصحيح: لا مرشَّحَ فوق الحدّ، ولا منطقة.
  const before = matchLine(raw, []);
  assert.ok(before.score < MATCH_FLOOR, `درجةُ «${raw}» ${before.score}`);
  assert.equal(before.city, null);
  assert.equal(before.fixed, undefined);

  // بعده: الاسمُ والمنطقةُ كما أقرّهما.
  const after = matchLine(raw, [], 'gasoline_regular', fixes([
    [raw, { name: 'محطة وقود سيف الأنبار', city: 'حديثة' }],
  ]));
  assert.equal(after.name, 'محطة وقود سيف الأنبار');
  assert.equal(after.city, 'حديثة');
  assert.equal(after.fixed, true);
  // ونصُّ القناة يبقى في `raw`: هو سجلُّ ما وصل، وهو مفتاحُ التصحيح.
  assert.equal(after.raw, raw);
});

ok('وتصحيحُ المنطقة وحدَها لا يفرض اسماً لم يكتبه', () => {
  const raw = 'محطة تعبئة وقود الغوطة المشيدة';
  const plain = matchLine(raw, []);
  const fixed = matchLine(raw, [], 'gasoline_regular', fixes([[raw, { city: 'النخيب' }]]));
  assert.equal(fixed.name, plain.name, 'الاسمُ كما كان');
  assert.equal(fixed.city, 'النخيب', 'والمنطقةُ ما كتبه');
  assert.equal(fixed.fixed, true);
});

ok('والتصحيحُ يسبق المدينةَ الرسميّة — هو نظر إلى هذا السطر بعينه', () => {
  // «طليحة» رسميّاً في الرطبة (`officialStations.ts`). فإن صحّحها بيده غلب.
  assert.equal(matchLine('طليحة الحكومية', []).city, 'الرطبة');
  const fixed = matchLine('طليحة الحكومية', [], 'gasoline_regular', fixes([
    ['طليحة الحكومية', { city: 'كبيسة' }],
  ]));
  assert.equal(fixed.city, 'كبيسة');
});

ok('ويسبق جدولَ المرادفات المكتوبَ سلفاً', () => {
  // «البوريشة» مرادفٌ ثابتٌ في `ALIAS_PAIRS` لمحطة الرمادي السريع.
  assert.ok(matchLine('البوريشة', []).name.includes('السريع'));
  // فإن صحّحه بيده إلى غيرها غلب تصحيحُه: المرادفُ مكتوبٌ لكلّ الأيّام، وهذا
  // كتبه عن هذا السطر ورآه منشوراً.
  const fixed = matchLine('البوريشة', [], 'gasoline_regular', fixes([
    ['البوريشة', { name: 'محطة تعبئة وقود الفردوس' }],
  ]));
  assert.equal(fixed.city, 'الفلوجة');
  assert.equal(fixed.fixed, true);
});

console.log('وما يُربط بالمنصّة يبقى باسم المنصّة:');
ok('محطةٌ مسجّلةٌ تحتفظ باسمها الذي يعرفه صاحبُها', () => {
  const platform = [{ id: 'P', name: 'محطة الدوحة', lat: null, lng: null, city: 'الفلوجة' }];
  const fixed = matchLine('الدوحه', platform, 'gasoline_regular', fixes([
    ['الدوحه', { name: 'محطة الدوحة', city: 'الفلوجة' }],
  ]));
  assert.equal(fixed.stationId, 'P');
  assert.equal(fixed.name, 'محطة الدوحة');
});

console.log('والتطبيعُ يوحّد الإملاءات:');
ok('«محطة الجهدي» و«الجهدي المشيدة» مفتاحٌ واحد', () => {
  const f = fixes([['الجهدي المشيدة', { name: 'محطة وقود المحمدي', city: 'المحمدي' }]]);
  for (const spelling of ['الجهدي', 'محطة الجهدي', 'الجهدي المشيدة', 'محطة تعبئة وقود الجهدي']) {
    const m = matchLine(spelling, [], 'gasoline_regular', f);
    assert.equal(m.city, 'المحمدي', spelling);
    assert.equal(m.fixed, true, spelling);
  }
});

console.log('ومنشورُ القناة كلُّه يمرّ بها:');
ok('readSchedule تطبّق التصحيحَ على أسطرها', () => {
  const post = [
    'غدا ان شاء الله البنزين العادي في المحطات التالية',
    'محطة ابو سيف الجديدة',
    'الامن',
  ].join('\n');
  const f = fixes([['محطة ابو سيف الجديدة', { name: 'محطة وقود سيف الأنبار', city: 'حديثة' }]]);
  const out = readSchedule(post, [], f);
  const row = out.lines.find((l) => l.fixed);
  assert.ok(row, 'لم يُطبَّق التصحيح');
  assert.equal(row.name, 'محطة وقود سيف الأنبار');
  assert.equal(row.city, 'حديثة');
  // وبقيّةُ الأسطر كما كانت — «الامن» عنوانُ الرمادي الجديدة.
  const other = out.lines.find((l) => !l.fixed);
  assert.equal(other.city, 'الرمادي');
});

console.log('ولا شيءَ يتغيّر بلا تصحيح:');
ok('الجدولُ بلا خريطةٍ يُقرأ حرفاً بحرفٍ كما كان', () => {
  const post = 'غدا ان شاء الله البنزين العادي في المحطات التالية\nالبريشة\nالامن\nالسينما';
  const a = JSON.stringify(readSchedule(post, []));
  const b = JSON.stringify(readSchedule(post, [], new Map()));
  assert.equal(a, b);
  // ولا يحمل سطرٌ منها وسمَ `fixed`
  assert.ok(!readSchedule(post, []).lines.some((l) => l.fixed));
});

console.log(`\n${n} فحصاً مرّت.`);
