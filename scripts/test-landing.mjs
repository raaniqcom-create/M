// صفحةُ الترحيب — ومَن لا يراها.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
const land = readFileSync(new URL('../components/Landing.tsx', import.meta.url), 'utf8');
const cap = readFileSync(new URL('../capacitor.config.json', import.meta.url), 'utf8');

// **`native` شرطُ سلامةٍ لا تحسين.** التطبيقانِ نافذتانِ تفتحان muhta.online
// نفسَه، فصفحةُ ترحيبٍ بلا هذا الشرط تُقابل ٢٢ ألفَ جهازٍ مثبِّتٍ بدعوةٍ
// لتحميل ما في أيديهم. وقد فُحص في متصفّحٍ بـuseNativeApp مثبَّتةً على true.
ok('لا ترحيبَ داخل التطبيق — وهو شرطُ سلامة', () => {
  assert.match(cap, /"url":\s*"https:\/\/muhta\.online"/, 'التطبيقُ لم يعد يفتح الموقع — يُراجَع هذا الفحص');
  assert.match(page, /if \(!native && webFirst && !entered\)/, 'الشرطُ لا يبدأ بـ!native');
  assert.match(page, /const native = useNativeApp\(\)/);
  // ويسبق الشرطَ في الترتيب: قراءةُ `native` بعد الرسم لا تنفع.
  assert.ok(
    page.indexOf('const native = useNativeApp()') < page.indexOf('if (!native && webFirst'),
    '`native` تُقرأ بعد الحارس'
  );
});

// «كلُّ زائرٍ على الويب» — اختيارُ صاحب المنصّة. ولا شرطَ «أوّلُ مرّة».
ok('وكلُّ زائرِ ويبٍ يراها', () => {
  assert.equal(/first-?visit|seen-?landing/.test(page), false, 'أُضيف شرطُ «أوّل مرّة»');
});

// و«كلُّ زائر» لا تعني «لا مدخل»: حجبُه يقطع الخدمةَ عن ٧٠٢ مشتركٍ على الويب.
ok('والبابُ إلى التطبيق يبقى مفتوحاً', () => {
  assert.match(land, /onEnter\}/, 'لا زرَّ دخول');
  assert.match(land, /تصفّح المحطات الآن بلا تحميل/);
  assert.match(page, /searchParams\.set\('app', '1'\)/, 'الدخولُ لا يُكتب في الرابط');
  assert.match(page, /q\.has\('app'\)/, 'الرابطُ لا يُقرأ عند الفتح — فالتحديثُ يُخرجه');
});

// ومخرجُ الإدارة والمالك المعروف (`?view`) لا يُكسر، ومن معه جلسةٌ محفوظةٌ
// يريد لوحتَه لا إعلاناً.
ok('ومَن له لوحةٌ لا يُعترض بإعلان', () => {
  assert.match(page, /q\.has\('view'\)/);
  assert.match(page, /!localStorage\.getItem\('muhta-auth'\)/);
});

// **والأرقامُ حيّةٌ لا مكتوبة.** عددٌ ثابتٌ في مكوّنٍ يشيخ في أسبوعٍ ويصير
// كذبةً لا يعلم بها أحد — والصفحةُ تُقنع صاحبَ محطةٍ أو معلِناً.
ok('والأرقامُ من القاعدة لا من الشِّفرة', () => {
  assert.match(land, /useSiteStats\(\)/, 'الزياراتُ والمتصلون');
  assert.match(land, /usePlatformStats\(\)/, 'محطاتٌ ومشتركون ومدن');
  const mig = readFileSync(
    new URL('../supabase/migrations/20261010_platform_stats.sql', import.meta.url),
    'utf8'
  );
  assert.match(mig, /grant execute on function public\.platform_stats\(\) to anon/);
  assert.match(mig, /count\(distinct address\)/, 'المشتركون اشتراكاتٌ لا رؤوس');
  assert.match(mig, /coalesce\(is_demo, false\) = false/, 'المحطاتُ التجريبيّةُ تُعدّ');
  // ولا اسمَ ولا هاتفَ يخرج — مجمَّعٌ كلُّه.
  assert.equal(/select name|select phone/.test(mig), false, 'يخرج حقلٌ غيرُ مجمَّع');
});

// وصفرٌ يُقرأ خبراً — «لا محطات» — وهو أسوأُ من فراغٍ يملؤه الرقمُ بعد لحظة.
ok('ولا يُعرض صفرٌ قبل وصول الأرقام', () => {
  assert.match(land, /\{stats && \(/, 'الأرقامُ تُرسم قبل وصولها');
});

ok('وفيها ما طُلب: تحميلٌ وبوتانِ وبابُ الملّاك', () => {
  assert.match(land, /PLAY_STORE_URL/);
  assert.match(land, /APP_STORE_URL/);
  assert.match(land, /muhtaonlinebot/);
  assert.match(land, /\$\{WASH\.bot\}/, 'بوتُ المغاسل مكتوبٌ بيده');
  assert.match(land, /href="\/register\/"/);
  assert.match(land, /href="\/wash\/register\/"/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
