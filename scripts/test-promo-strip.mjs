// شريطُ الرئيسة — وشريحةُ إعلان المغاسل المضافةُ للإدارة وحدَها.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const src = readFileSync(new URL('../components/PromoStrip.tsx', import.meta.url), 'utf8');
const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

ok('الإعلانُ للإدارة وحدَها — والافتراضُ إطفاء', () => {
  assert.match(src, /admin = false/, 'الافتراضُ ليس إطفاءً — فيراه كلُّ زائر');
  assert.match(src, /const isWash = admin && at === SLIDES\.length/);
  assert.match(
    page,
    /admin=\{ready && role === 'admin'\}/,
    'الصفحةُ لا تشترط الإدارة — أو لا تنتظر حسمَ الدور'
  );
});

// **والانتظارُ شرطٌ لا زينة.** `ready` كاذبةٌ حتى يردّ `profiles`، ولولاها
// لَومض الإعلانُ لكلّ من يحمل جلسةً ثمّ انصرف حين يتبيّن أنّه ليس إدارة.
ok('ولا يُرسم قبل أن يُحسم الدور', () => {
  assert.equal(/admin=\{role === 'admin'\}/.test(page), false, 'بلا ready');
});

// **والمؤشّرُ يُقصّ في الرسم.** جرّبه البناءُ فسقط: `admin` تصير false
// والمؤشّرُ على الشريحة الرابعة، فـ`SLIDES[3]` غيرُ معرَّفة — وأثرٌ يُصحّح
// بعد الرسم لا يمنع سقوطَ الرسم نفسِه.
ok('المؤشّرُ مقصوصٌ في الرسم لا في أثرٍ بعده', () => {
  assert.match(src, /const at = index % count/);
  assert.match(src, /const slide = SLIDES\[at\]/);
  assert.equal(/const slide = SLIDES\[index\]/.test(src), false);
  assert.equal(
    /if \(index >= count\) setIndex\(0\)/.test(src),
    false,
    'القصُّ عاد إلى أثرٍ يجري بعد الرسم'
  );
});

ok('الرقمُ من watchers_by_city — لا وعدٌ مكتوب', () => {
  assert.match(src, /watchers_by_city/, 'لا مصدرَ للرقم');
  // وهي تعدّ مشتركي المدينة ومن اختار كلَّ المدن معهم — الرقمُ نفسُه الذي
  // يراه صاحبُ المغسلة في دليل المغاسل.
  const dir = readFileSync(new URL('../components/WashDirectory.tsx', import.meta.url), 'utf8');
  assert.match(dir, /watchers_by_city/, 'الدليلُ يحسب المدى من مصدرٍ آخر — فالرقمان يفترقان');
});

ok('وأكبرُ مدينةٍ لا مجموعُها — فلا رقمَ منفوخ', () => {
  assert.match(src, /sort\(\(a, b\) => b\.watchers - a\.watchers\)\[0\]/);
  assert.equal(/reduce\(\(\w+, \w+\) => \w+ \+ \w+\.watchers/.test(src), false, 'يجمع المدن');
});

ok('وسقوطُ الرقم لا يُسقط الدعوة', () => {
  assert.match(src, /: 'سجّلها واعرضها لمشتركي مدينتك'/, 'لا نصَّ بديلاً');
});

ok('يقود إلى تسجيل المغسلة بخطٍّ مائلٍ في آخره', () => {
  // `trailingSlash: true` في next.config — ورابطٌ بلا خطٍّ يُعيد التوجيه مرّةً
  // زائدة، وعلى بيانات الهاتف العراقيّة تُحسّ.
  assert.match(src, /href="\/wash\/register\/"/);
});

ok('الحركةُ ثلاثٌ، وكلُّها تحترم من أطفأها', () => {
  for (const k of ['wash-shine', 'wash-rise', 'wash-pulse']) {
    assert.match(css, new RegExp(`@keyframes ${k}`), `${k} غائبة`);
  }
  const reduced = css.slice(css.indexOf('.wash-promo'));
  const block = reduced.slice(reduced.indexOf('prefers-reduced-motion'));
  for (const k of ['.wash-promo::after', '.wash-bubble', '.wash-new']) {
    assert.ok(block.includes(k), `${k} تتحرّك رغم إطفاء الحركة في النظام`);
  }
});

ok('ولا حركةَ تزحزح نصّاً', () => {
  // `transform`/`opacity` وحدَهما **داخل الإطارات**: شريطٌ في رأس الصفحة
  // يُعيد التخطيط كلَّ ثانيةٍ يُقرأ عطلاً لا إعلاناً. والفحصُ على أجسام
  // `@keyframes` وحدَها — لا على القواعد الساكنة حولها، فـ`bottom` ثابتةٌ
  // تُموضع ولا تُحرّك.
  const bodies = [...css.matchAll(/@keyframes\s+wash-[a-z]+\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  assert.equal(bodies.length, 3, 'عددُ إطارات wash-* ليس ثلاثة');
  for (const body of bodies) {
    assert.equal(
      /\b(width|height|margin|padding|top|left|right|bottom|inset)\s*:/.test(
        body.replace(/box-shadow[^;]*;/g, '')
      ),
      false,
      `إطارٌ يحرّك خاصّيةً تُعيد التخطيط: ${body.trim().slice(0, 40)}`
    );
  }
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
