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

// كان مشروطاً بالإدارة يوماً واحداً ثمّ فُتح («اجعله عام»)، وفُتح بابُه معه.
// وشرطُه زال بالكامل: شريحةٌ ثابتةٌ لا يتبدّل عددُها تحت المؤشّر.
ok('الإعلانُ شريحةٌ ثابتةٌ للجميع', () => {
  assert.equal(/\badmin\b/.test(src), false, 'بقي شرطُ إدارةٍ في الشريط');
  assert.match(src, /const isWash = at === 0/);
  assert.match(page, /<PromoStrip inHeader cities=/);
});

// وإعلانٌ عامٌّ يقود إلى حارسِ إدارةٍ دعوةٌ إلى باب مغلق.
ok('وبابُه مفتوحٌ لمن يُدعى إليه', () => {
  const reg = readFileSync(new URL('../app/wash/register/page.tsx', import.meta.url), 'utf8');
  assert.match(reg, /<WashGate open="all">/, 'الإعلانُ عامٌّ وصفحتُه مغلقة');
  const href = src.match(/href="(\/wash\/[^"]*)"/)?.[1];
  assert.equal(href, '/wash/register/', `الإعلانُ يقود إلى ${href} لا إلى صفحة التسجيل`);
});

// **والمؤشّرُ يُقصّ في الرسم.** جرّبه البناءُ فسقط: `admin` تصير false
// والمؤشّرُ على الشريحة الرابعة، فـ`SLIDES[3]` غيرُ معرَّفة — وأثرٌ يُصحّح
// بعد الرسم لا يمنع سقوطَ الرسم نفسِه.
ok('المؤشّرُ مقصوصٌ في الرسم لا في أثرٍ بعده', () => {
  assert.match(src, /const at = index % count/);
  assert.equal(/SLIDES\[index\]/.test(src), false, 'يقرأ الشرائحَ بالمؤشّر غير المقصوص');
  assert.equal(
    /if \(index >= count\) setIndex\(0\)/.test(src),
    false,
    'القصُّ عاد إلى أثرٍ يجري بعد الرسم'
  );
});

ok('الإعلانُ أوّلُ ما يُرى', () => {
  assert.match(src, /const slideAt = at - 1/, 'الشرائحُ القديمةُ لا تُزاح');
  assert.match(src, /const slide = SLIDES\[slideAt\]/);
  assert.equal(/SLIDES\[at\]/.test(src), false, 'يقرأ SLIDES بالمؤشّر الخام — فتنزاح الشرائح');
});

ok('الرقمُ رأسٌ واحدٌ لكلّ مدنه — لا مجموعَ أعمدة', () => {
  assert.match(src, /watchers_in_cities/, 'لا مصدرَ للرقم');
  // **وجمعُ المدن يكذب.** من اشترك بمدينتين يُعدّ مرّتين، ومن اختار «كلَّ
  // المدن» يُعدّ في كلّ عمود. فالعدُّ في القاعدة على الشرط كلِّه دفعةً واحدة.
  // والفحصُ على النداء لا على ذِكرِ الاسم: التعليقُ يذكر أختَها عمداً.
  assert.equal(/rpc\('watchers_by_city'/.test(src), false, 'ما زال ينادي أعمدةَ المدن');
  assert.match(src, /rpc\('watchers_in_cities'/);
  assert.equal(/reduce\(/.test(src), false, 'يجمع شيئاً');
  const mig = readFileSync(
    new URL('../supabase/migrations/20261008_watchers_in_cities.sql', import.meta.url),
    'utf8'
  );
  assert.match(mig, /count\(distinct a\.address\)/, 'الدالّةُ تعدّ صفوفاً لا رؤوساً');
  assert.match(mig, /a\.city is null or a\.city = any\(p_cities\)/, 'شرطُ المدن ناقص');
  assert.equal(/to anon/.test(mig), false, 'مدى المنصّة مفتوحٌ لمن لم يدخل');
});

// وهو الوعدُ نفسُه الذي يقوله دليلُ المغاسل بالشرط نفسِه — رقمانِ مختلفان
// لوعدٍ واحدٍ كذبةٌ لا تُكتشف إلّا بعد التسجيل.
ok('ويطابق ما يَعِد به دليلُ المغاسل', () => {
  const dir = readFileSync(new URL('../components/WashDirectory.tsx', import.meta.url), 'utf8');
  assert.match(dir, /watchers_by_city/);
  const mig = readFileSync(
    new URL('../supabase/migrations/20260819f_watchers_by_city.sql', import.meta.url),
    'utf8'
  );
  assert.match(mig, /a\.city is null or a\.city = c\.city/, 'الشرطانِ افترقا');
});

// «يظهر العدد بشكل بارز ومميز» — لوحٌ أبيضُ صلبٌ (النقيضُ الوحيدُ في
// البطاقة) ورقمٌ يعدّ إلى قيمته: العينُ تلتقط ما يتحرّك قبل ما يَثبت.
ok('والرقمُ بارزٌ — لوحٌ قائمٌ بذاته ورقمٌ يعدّ', () => {
  assert.match(src, /className=\{`wash-count/, 'لا لوحَ للعدد');
  assert.match(src, /font-black tabular-nums/, 'الرقمُ ليس أكبرَ ولا مستقرَّ العرض');
  assert.match(src, /useCountUp/, 'لا عدَّ تصاعديّ');
  assert.match(css, /@keyframes wash-count-in/);
  assert.match(css, /\.wash-count \{ animation: none; \}/, 'العدّادُ لا يحترم إطفاءَ الحركة');
  // ولا يُرسم لوحٌ فارغٌ ثمّ يمتلئ: قفزةٌ في رأس الصفحة.
  assert.match(src, /\{reach !== null && \(/, 'اللوحُ يُرسم قبل وصول الرقم');
});

ok('والعدُّ يبدأ بالقيمة لمن أطفأ الحركة', () => {
  assert.match(src, /prefers-reduced-motion: reduce.*\n?.*\.matches/, 'العدّادُ لا يسأل عن الإطفاء');
  assert.match(src, /if \(still\) return setV\(target\)/);
});

ok('وسقوطُ الرقم لا يُسقط الدعوة', () => {
  assert.match(src, /'سجّلها واعرضها لمشتركي مدينتك'/, 'لا نصَّ بديلاً');
});

ok('يقود إلى تسجيل المغسلة بخطٍّ مائلٍ في آخره', () => {
  // `trailingSlash: true` في next.config — ورابطٌ بلا خطٍّ يُعيد التوجيه مرّةً
  // زائدة، وعلى بيانات الهاتف العراقيّة تُحسّ.
  assert.match(src, /href="\/wash\/register\/"/);
});

ok('الحركةُ ثلاثٌ، وكلُّها تحترم من أطفأها', () => {
  for (const k of ['wash-shine', 'wash-rise', 'wash-count-in']) {
    assert.match(css, new RegExp(`@keyframes ${k}`), `${k} غائبة`);
  }
  const reduced = css.slice(css.indexOf('.wash-promo'));
  const block = reduced.slice(reduced.indexOf('prefers-reduced-motion'));
  for (const k of ['.wash-promo::after', '.wash-bubble', '.wash-count']) {
    assert.ok(block.includes(k), `${k} تتحرّك رغم إطفاء الحركة في النظام`);
  }
});

ok('ولا حركةَ تزحزح نصّاً', () => {
  // `transform`/`opacity` وحدَهما **داخل الإطارات**: شريطٌ في رأس الصفحة
  // يُعيد التخطيط كلَّ ثانيةٍ يُقرأ عطلاً لا إعلاناً. والفحصُ على أجسام
  // `@keyframes` وحدَها — لا على القواعد الساكنة حولها، فـ`bottom` ثابتةٌ
  // تُموضع ولا تُحرّك.
  const bodies = [...css.matchAll(/@keyframes\s+wash-[a-z-]+\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1]);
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
