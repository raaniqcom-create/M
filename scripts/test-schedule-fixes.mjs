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
import { MATCH_FLOOR, matchLine, readManualLine, readSchedule } from '../lib/schedule.ts';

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
  assert.equal(before.fromFix, undefined);

  // بعده: الاسمُ والمنطقةُ كما أقرّهما.
  const after = matchLine(raw, [], 'gasoline_regular', fixes([
    [raw, { name: 'محطة وقود سيف الأنبار', city: 'حديثة' }],
  ]));
  assert.equal(after.name, 'محطة وقود سيف الأنبار');
  assert.equal(after.city, 'حديثة');
  // `fromFix` تقول ما حمله التصحيحُ المطبَّق، و`fixed` تبقى للتصحيح الجديد
  // وحدَه — فتطبيقُ محفوظٍ لا يُعاد حفظُه محشوّاً بتخمين المطابق.
  assert.deepEqual(after.fromFix, { name: true, city: true });
  assert.equal(after.fixed, undefined);
  // ونصُّ القناة يبقى في `raw`: هو سجلُّ ما وصل، وهو مفتاحُ التصحيح.
  assert.equal(after.raw, raw);
});

ok('وتصحيحُ المنطقة وحدَها لا يفرض اسماً لم يكتبه', () => {
  const raw = 'محطة تعبئة وقود الغوطة المشيدة';
  const plain = matchLine(raw, []);
  const fixed = matchLine(raw, [], 'gasoline_regular', fixes([[raw, { city: 'النخيب' }]]));
  assert.equal(fixed.name, plain.name, 'الاسمُ كما كان');
  assert.equal(fixed.city, 'النخيب', 'والمنطقةُ ما كتبه');
  assert.deepEqual(fixed.fromFix, { name: false, city: true });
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
  assert.deepEqual(fixed.fromFix, { name: true, city: false });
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
    assert.ok(m.fromFix, spelling);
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
  const row = out.lines.find((l) => l.fromFix);
  assert.ok(row, 'لم يُطبَّق التصحيح');
  assert.equal(row.name, 'محطة وقود سيف الأنبار');
  assert.equal(row.city, 'حديثة');
  // وبقيّةُ الأسطر كما كانت — «الامن» عنوانُ الرمادي الجديدة.
  const other = out.lines.find((l) => !l.fromFix);
  assert.equal(other.city, 'الرمادي');
});

console.log('ولا شيءَ يتغيّر بلا تصحيح:');
ok('الجدولُ بلا خريطةٍ يُقرأ حرفاً بحرفٍ كما كان', () => {
  const post = 'غدا ان شاء الله البنزين العادي في المحطات التالية\nالبريشة\nالامن\nالسينما';
  const a = JSON.stringify(readSchedule(post, []));
  const b = JSON.stringify(readSchedule(post, [], new Map()));
  assert.equal(a, b);
  // ولا يحمل سطرٌ منها وسمَ `fixed`
  assert.ok(!readSchedule(post, []).lines.some((l) => l.fromFix));
});

// ── ولا يُتعلَّم من المطابق نفسِه ─────────────────────────────────────────
//
// هذه القاعدةُ مكتوبةٌ في `20261006_schedule_fixes.sql`، وكُسرت في أوّل
// تنفيذ: كان الوسمُ `boolean`، فمن صحّح المنطقةَ وحدَها يُحفظ معها اسمُ
// المطابق كأنّه اسمٌ أملاه. والفحصُ يحرسها بمحاكاة `learnFixes`.
console.log('ولا يُحفظ إلّا ما لمسته اليد:');
const learned = (line) => ({
  station_name: line.fixed === 'name' || line.fixed === 'both' ? line.name : null,
  city: line.fixed === 'city' || line.fixed === 'both' ? line.city : null,
});
ok('تصحيحُ المنطقة وحدَها لا يحفظ اسماً', () => {
  const got = learned({ fixed: 'city', name: 'محطة اخترعها المطابق', city: 'هيت' });
  assert.equal(got.station_name, null, 'حُفظ اسمُ المطابق');
  assert.equal(got.city, 'هيت');
});
ok('وتصحيحُ الاسم وحدَه لا يحفظ منطقةً مستنتَجة', () => {
  const got = learned({ fixed: 'name', name: 'محطة وقود التقى', city: 'الفلوجة' });
  assert.equal(got.station_name, 'محطة وقود التقى');
  assert.equal(got.city, null, 'حُفظت منطقةُ المطابق فتسبق القوائمَ المكتوبةَ بيد');
});
ok('والاثنان معاً حين صُحّحا معاً', () => {
  const got = learned({ fixed: 'both', name: 'محطة س', city: 'حديثة' });
  assert.equal(got.station_name, 'محطة س');
  assert.equal(got.city, 'حديثة');
});
ok('وسطرٌ لم يُلمس لا يُحفظ منه شيء', () => {
  const got = learned({ fixed: undefined, name: 'أيّ اسم', city: 'أيّ منطقة' });
  assert.equal(got.station_name, null);
  assert.equal(got.city, null);
});

// ── ووسمُ الغرض يُقرأ في السطر اليدويّ ───────────────────────────────────
//
// **كان لا يُقرأ فيه إطلاقاً.** فحمولةُ مولّداتٍ تُلصق بيدٍ كانت تُنشر كازاً
// للسيارات، ويُشعَر بها تسعةَ عشرَ ألفاً — وحمولةُ خطّ التصدير عابرةٌ لا تنزل.
console.log('ووسمُ الغرض في السطر اليدويّ:');
for (const [line, name, purpose] of [
  ['طليحة الحكومية - الرطبة - كاز - خط سير التصدير', 'طليحة الحكومية', 'export'],
  ['مركز توزيع الرمادي - الرمادي - كاز - مولدات', 'مركز توزيع الرمادي', 'generators'],
  ['طليحة الحكومية - خط سير التصدير - كاز', 'طليحة الحكومية', 'export'],
  ['مركز توزيع الرمادي مولدات', 'مركز توزيع', 'generators'],
]) {
  ok(`«${line}»`, () => {
    const one = readManualLine(line);
    assert.equal(one.name, name, 'الوسمُ بقي في الاسم');
    assert.equal(one.purpose, purpose);
  });
}
ok('وسطرٌ بلا وسمٍ يبقى بلا وسم', () => {
  const one = readManualLine('محطة وادي حجلان - حديثة - محسن');
  assert.equal(one.name, 'محطة وادي حجلان');
  assert.equal(one.purpose, null);
  assert.equal(one.product, 'gasoline_premium');
});
ok('والمنطقةُ المنزوعةُ من الاسم تصل المطابِقَ تلميحاً', () => {
  // «مركز توزيع الرمادي مولدات»: تُنزع الرمادي من الاسم، ومراكزُ التوزيع
  // اثنان — فكان يُختار مركزُ الفلوجة لسطرٍ يقول الرمادي.
  const one = readManualLine('مركز توزيع الرمادي مولدات');
  assert.equal(matchLine(one.name, [], 'kerosene', undefined, one.city).name, 'مركز توزيع الرمادي');
  const f = readManualLine('مركز توزيع الفلوجة مولدات');
  assert.equal(matchLine(f.name, [], 'kerosene', undefined, f.city).name, 'مركز توزيع الفلوجة');
});

console.log(`\n${n} فحصاً مرّت.`);
