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
  assert.match(page, /if \(!native && webFirst\)/, 'الشرطُ لا يبدأ بـ!native');
  assert.match(page, /const native = useNativeApp\(\)/);
  // ويسبق الشرطَ في الترتيب: قراءةُ `native` بعد الرسم لا تنفع.
  assert.ok(
    page.indexOf('const native = useNativeApp()') < page.indexOf('if (!native && webFirst)'),
    '`native` تُقرأ بعد الحارس'
  );
});

// «كلُّ زائرٍ على الويب» — اختيارُ صاحب المنصّة. ولا شرطَ «أوّلُ مرّة».
ok('وكلُّ زائرِ ويبٍ يراها', () => {
  assert.equal(/first-?visit|seen-?landing/.test(page), false, 'أُضيف شرطُ «أوّل مرّة»');
});

// «هذه الميزة ألغِها، أريد أوجّه الناسَ على تحميل التطبيق» — وثمنُه معلومٌ
// وقيل: سبعمئةٌ وشتّة مشتركين على الويب يفقدون مدخلَهم من الصفحة.
ok('ولا زرَّ تصفّحٍ في الصفحة', () => {
  // والفحصُ على الوسم لا على الملفّ: التعليقُ يذكر الزرَّ عمداً ليُعرف لماذا
  // أُلغي — ومن حذف التعليقَ حذف السببَ معه.
  const markup = land.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  assert.equal(/تصفّح المحطات/.test(markup), false, 'الزرُّ عاد');
  assert.equal(/onEnter/.test(markup), false, 'بقيت بقيّةُ الزرّ');
  assert.match(page, /return <Landing \/>;/);
});

// ولا يُغلق البابُ كلُّه: مدخلٌ يدويٌّ يبقى، والروابطُ العميقةُ تعمل.
ok('والمدخلُ اليدويُّ باقٍ', () => {
  assert.match(page, /q\.has\('app'\)/, '`?app` لا يُقرأ — فلا مدخلَ إطلاقاً');
  assert.match(page, /q\.has\('view'\)/);
});

// «ضع شعاراً حقيقيّاً لجوجل بلاي وآيفون» — والأيقونةُ العامّةُ تقول «أندرويد»
// ولا تقول «هذا تطبيقٌ منشورٌ في المتجر»، وتلك هي الرسالةُ كلُّها هنا.
ok('وشعارا المتجرين حقيقيّان', () => {
  const badges = readFileSync(new URL('../components/StoreBadges.tsx', import.meta.url), 'utf8');
  assert.match(land, /<PlayBadge \/>/);
  assert.match(land, /<AppStoreBadge \/>/);
  assert.equal(/AndroidIcon|AppleIcon/.test(land), false, 'ما زالت الأيقونةُ العامّة');
  // مثلّثُ Play بألوانه الأربعة — لا شكلٌ أحاديُّ اللون.
  for (const c of ['#00c3ff', '#00d365', '#ff3a44', '#ffd500'])
    assert.ok(badges.includes(c), `لونٌ ناقصٌ من شعار Play: ${c}`);
  assert.match(badges, /Google Play/);
  assert.match(badges, /App&nbsp;Store/);
  // ولا صورةٌ تُجلب من خادمٍ آخر: الموقعُ تصديرٌ ساكن، والربطُ الساخنُ يسقط.
  assert.equal(/<img|https?:\/\/[^"']*\.(png|svg)/.test(badges), false, 'أصلٌ يُجلب من الخارج');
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
  // والرابطانِ في `StoreBadges` بعد نقل الشارتين — مصدرُهما `lib/stores` وحدَه.
  const badges = readFileSync(new URL('../components/StoreBadges.tsx', import.meta.url), 'utf8');
  assert.match(badges, /PLAY_STORE_URL/);
  assert.match(badges, /APP_STORE_URL/);
  assert.match(badges, /from '@\/lib\/stores'/, 'الرابطانِ مكتوبانِ بيدهما');
  assert.match(land, /muhtaonlinebot/);
  assert.match(land, /\$\{WASH\.bot\}/, 'بوتُ المغاسل مكتوبٌ بيده');
  assert.match(land, /href="\/register\/"/);
  assert.match(land, /href="\/wash\/register\/"/);
});

// «هنا ضع شعار المحطة التقنية الأصلي» — والأيقونةُ العامّةُ تقول «وقود»،
// والشعارُ يقول «هذه هي»: وهو ما يعرفه الناسُ من أيقونة التطبيق على هواتفهم.
ok('وفي الرأس الشعارُ الأصليُّ لا أيقونةُ مضخّة', () => {
  // بلا تعليقات: التعليقُ يذكر `icon-512` ليُعرف لماذا لم تُستعمل.
  const head = land
    .slice(land.indexOf('<header'), land.indexOf('</header>'))
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  assert.match(head, /src="\/icons\/icon-192\.png"/, 'الشعارُ ليس في الرأس');
  assert.equal(/<FuelIcon/.test(head), false, 'أيقونةُ المضخّة ما زالت في الرأس');
  // وأبعادٌ مصرَّحةٌ: صورةٌ بلا أبعادٍ تُزحزح ما تحتها عند وصولها.
  assert.match(head, /width=\{80\}[\s\S]{0,40}height=\{80\}/);
  // ولا `icon-512`: أربعُ مئةِ كيلوبايت لثمانين بكسلاً، وأوّلُ ما يُفتح.
  assert.equal(/icon-512/.test(head), false, 'نسخةٌ ثقيلةٌ لموضعٍ صغير');
});

// «بدل متصل الآن في الموقع: استخدموا التطبيق اليوم» — و«المتصلون الآن» عددُ
// نوافذِ الويب المفتوحة، وقد صارت الصفحةُ تعريفيّةً لا يجلس فيها أحد فيقف
// الرقمُ عند واحد. ورقمٌ يقول «١» في صفحةٍ تُقنع يعمل ضدّ نفسه.
ok('و«استخدموا التطبيق اليوم» بدل «متصلٌ الآن»', () => {
  // والفحصُ على الوسم: التعليقُ يذكر «متصلٌ الآن» ليُعرف لماذا استُبدل.
  const markup = land.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  assert.match(markup, /استخدموا التطبيق اليوم/);
  assert.equal(/متصل/.test(markup), false, 'عدّادُ المتصلين عاد');
  assert.equal(/\bonline\b/.test(markup), false, 'بقيت قراءةُ `online` بلا استعمال');
  // و«—» لا صفرٌ حتى يصل: صفرٌ يُقرأ «لا أحدَ استعمله اليوم».
  assert.match(land, /num\(stats\?\.appsToday \|\| null\)/, 'يُعرض صفرٌ قبل الوصول');
});

// والتطبيقُ وحدَه يعدّ: لو عدّت الصفحةُ زوّارَها لقالت إنّهم مستعملو تطبيق.
ok('ولا يعدّ إلّا التطبيق، مرّةً في اليوم', () => {
  const hook = readFileSync(new URL('../lib/useSiteStats.ts', import.meta.url), 'utf8');
  assert.match(hook, /if \(!native\) return;/, 'الويبُ يدخل العدّاد');
  assert.match(hook, /rpc\('bump_app_open'\)/);
  assert.match(hook, /localStorage\.getItem\(APP_DAY\) === today/, 'يُعدّ كلَّ فتحة');
  // واليومُ بتوقيت بغداد: `toISOString` تقلبه التاسعةَ مساءً عندنا.
  assert.match(hook, /timeZone: 'Asia\/Baghdad'/);
  assert.equal(/APP_DAY[\s\S]{0,200}toISOString/.test(hook), false, 'اليومُ بـUTC');

  const mig = readFileSync(
    new URL('../supabase/migrations/20261011_app_opens.sql', import.meta.url),
    'utf8'
  );
  assert.match(mig, /now\(\) at time zone 'Asia\/Baghdad'/);
  assert.match(mig, /grant execute on function public\.bump_app_open\(\) to anon/);
  // ولا سياسةَ على الجدول: الدالّتان وحدَهما تكتبان وتقرآن.
  assert.match(mig, /alter table public\.app_opens enable row level security/);
  assert.equal(/create policy.*app_opens/.test(mig), false, 'فُتح الجدولُ للقراءة المباشرة');
  // و`platform_stats` تُعاد كتابتُها هنا: تحريرُ هجرةٍ مسجَّلةٍ لا يفعل شيئاً.
  assert.match(mig, /create or replace function public\.platform_stats/);
  assert.match(mig, /'appsToday'/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
