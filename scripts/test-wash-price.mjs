// السعرُ من أوّل شاشة، وحدُّ «المدفوع» رقمٌ واحدٌ مسمّى.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

// ── وتُسوّى نهاياتُ الأسطر قبل المطابقة ──────────────────────
//
// بعضُ المطابقات أدناه تعبر سطراً، وgit يسلّم النسخةَ العاملة على ويندوز
// بنهايةٍ من حرفين. فكان هذا الفحصُ أخضرَ في CI وأحمرَ على حاسبة
// صاحب المنصّة بلا سببٍ في الشيفرة — وفحصٌ يختلف باختلاف الحاسبة
// يُتجاهَل، ثمّ يُتجاهَل ما يمسكه معه.
const read = (f) =>
  readFileSync(new URL(f, import.meta.url), 'utf8').split(String.fromCharCode(13)).join('');

const form = read('../components/WashRegisterForm.tsx');
const dir = read('../components/WashDirectory.tsx');

ok('حدُّ السوق المدفوع مئةٌ لا ألف', () => {
  assert.match(dir, /const PAID_REACH = 100;/);
  assert.match(dir, /\(reach \?\? 0\) >= PAID_REACH/);
  assert.equal(/>= 1000/.test(dir), false, 'ما زال الألفُ مكتوباً');
});

// **رقمٌ واحدٌ مسمّى لا مبعثرٌ في شرط.** يُقرأ في نصّ الإعلان وفي `?promo=`
// التي يحملها الرابطُ إلى النموذج، فافتراقُهما يَعِد بالمجّان ويطلب الاشتراك.
ok('ويُقرأ مرّةً — الوعدُ والرابطُ من مصدرٍ واحد', () => {
  const uses = dir.match(/PAID_REACH/g) ?? [];
  assert.equal(uses.length, 2, 'الحدُّ مستعملٌ في غير موضعِ إعلانه وشرطِه');
  const promoLine = dir.slice(dir.indexOf('const promo:'), dir.indexOf('const slides ='));
  assert.match(promoLine, /promo=\$\{paid \? 'paid' : 'free'\}/, 'الرابطُ لا يتبع `paid`');
});

// «كي لا يسجل و يتفاجئ بالاسعار» — والباقاتُ كانت في الخطوة الرابعة من أربع.
ok('السعرُ فوق الخطوة الأولى لا في الرابعة', () => {
  const bar = form.indexOf('الاشتراك الحالي');
  const stepper = form.indexOf('الخطوة {step + 1} من');
  assert.ok(bar > -1, 'لا شريطَ سعر');
  assert.ok(bar < stepper, 'الشريطُ تحت مؤشّر الخطوات — يُرى متأخّراً');
  // ولا يُحجب بخطوة: خارج كلّ `{step === n && …}`.
  assert.equal(
    /\{step === \d[\s\S]{0,400}الاشتراك الحالي/.test(form),
    false,
    'الشريطُ داخل خطوةٍ بعينها'
  );
});

// **ويُقرأ من القاعدة لا يُكتب في المكوّن.** رقمٌ مكتوبٌ هنا يفترق عمّا
// يُحصَّل يومَ تُعدَّل الباقةُ من اللوحة — وهو التفاجؤُ نفسُه مقلوباً.
ok('والرقمُ حيٌّ من wash_plans', () => {
  assert.match(form, /dueNow!\.toLocaleString\('en-US'\)/, 'الرقمُ المعروضُ ليس محسوباً من الإعداد');
  assert.match(form, /const cheapest = cfg\?\.plans/, 'مصدرُه ليس باقاتِ القاعدة');
  const bar = form.slice(form.indexOf('الاشتراك الحالي') - 900, form.indexOf('الاشتراك الحالي') + 600);
  assert.equal(/2[0٬,]?0{3}/.test(bar.replace(/\s/g, '')), false, 'سعرٌ مكتوبٌ بيده في الشريط');
});

// و`plans[0]` لا تكفي: ترتيبُها `sort` من اللوحة، وقد يُقدَّم عليها الأغلى —
// فشريطٌ يقول «٦٠٬٠٠٠» وفي الصفحة باقةٌ بـ٤٠ يُنفّر بلا سبب.
ok('وأرخصُ باقةٍ لا أوّلُ صفّ', () => {
  assert.match(form, /reduce\(\(a, b\) => \(b\.price_iqd < a\.price_iqd \? b : a\)\)/);
  assert.equal(/cheapest = cfg\?\.plans\[0\]/.test(form), false);
});

// **والرقمُ الكبيرُ ما يُدفع الآن، لا سعرُ القائمة.** «هنا يبين للناس أن
// الدفع 40,000 وهذا سيسيء الفهم» — وكان يكتب سعرَ الباقة كبيراً وعرضَ
// الإطلاق باهتاً تحته، فمن نظر نظرةً واحدةً قرأ ضِعفَ ما سيدفع.
ok('البارزُ ما يُخرجه من جيبه اليوم', () => {
  assert.match(form, /const dueNow =/);
  assert.match(form, /firstMonthPrice\(cheapest, cfg\?\.promo_first_month \?\? 0, false\)/);
  assert.match(form, /\{dueNow!\.toLocaleString\('en-US'\)\}/, 'الكبيرُ ليس ما يُدفع');
  assert.equal(
    /font-black tabular-nums[\s\S]{0,120}cheapest\.price_iqd\.toLocaleString/.test(form),
    false,
    'سعرُ القائمة ما زال هو الكبير'
  );
});

// وإخفاءُ ما بعده تفاجؤٌ مؤجَّلٌ لا وفرُ كلمات — والشريطُ وُضع لمنع التفاجؤ.
ok('وسعرُ ما بعده مذكورٌ صريحاً', () => {
  assert.match(form, /const after = cheapest && dueNow !== null && dueNow !== cheapest\.price_iqd/);
  assert.match(form, /ثمّ \{iqd\(after\)\} شهريّاً/);
  assert.match(form, /const onTrial =/, 'التجربةُ المجّانيّة لا تُميَّز');
  assert.match(form, /ثمّ\{' '\}\n              \{iqd\(cheapest\.price_iqd\)\} شهريّاً/, 'التجربةُ بلا سعرِ ما بعدها');
});

// `promo` تُعلَن بـ`const` فلا تُرفع: قراءتُها فوق إعلانها خطأُ بناء — كشفه tsc.
ok('وترتيبُ الإعلان سليم', () => {
  assert.ok(
    form.indexOf('const [promo, setPromo]') < form.indexOf('const onTrial ='),
    '`onTrial` تسبق `promo` — والقراءةُ قبل الإعلان تُسقط البناء'
  );
  assert.ok(
    form.indexOf('const cheapest =') < form.indexOf('const dueNow ='),
    '`dueNow` تقرأ `cheapest` قبل إعلانها'
  );
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
