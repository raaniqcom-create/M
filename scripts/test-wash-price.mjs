// السعرُ من أوّل شاشة، وحدُّ «المدفوع» رقمٌ واحدٌ مسمّى.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const form = readFileSync(new URL('../components/WashRegisterForm.tsx', import.meta.url), 'utf8');
const dir = readFileSync(new URL('../components/WashDirectory.tsx', import.meta.url), 'utf8');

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
  assert.match(form, /cheapest\.price_iqd\.toLocaleString\('en-US'\)/);
  const bar = form.slice(form.indexOf('الاشتراك الحالي') - 900, form.indexOf('الاشتراك الحالي') + 600);
  assert.equal(/2[0٬,]?0{3}/.test(bar.replace(/\s/g, '')), false, 'سعرٌ مكتوبٌ بيده في الشريط');
});

// و`plans[0]` لا تكفي: ترتيبُها `sort` من اللوحة، وقد يُقدَّم عليها الأغلى —
// فشريطٌ يقول «٦٠٬٠٠٠» وفي الصفحة باقةٌ بـ٤٠ يُنفّر بلا سبب.
ok('وأرخصُ باقةٍ لا أوّلُ صفّ', () => {
  assert.match(form, /reduce\(\(a, b\) => \(b\.price_iqd < a\.price_iqd \? b : a\)\)/);
  assert.equal(/cheapest = cfg\?\.plans\[0\]/.test(form), false);
});

// وشريطٌ يقول «٢٠٬٠٠٠» وأوّلُ شهرٍ مجّانيٌّ يبخس المنصّةَ حقَّها.
ok('والعرضُ إن وُجد يُقال مع السعر', () => {
  assert.match(form, /const firstMonth =/);
  assert.match(form, /trial_days/);
  assert.match(form, /promo_first_month/);
  assert.match(form, /\{cheapest && firstMonth && \(/, 'العرضُ يُرسم بلا سعرٍ فوقه');
});

// `promo` تُعلَن بـ`const` فلا تُرفع: قراءتُها فوق إعلانها خطأُ بناء — كشفه tsc.
ok('وترتيبُ الإعلان سليم', () => {
  assert.ok(
    form.indexOf('const [promo, setPromo]') < form.indexOf('const firstMonth ='),
    '`firstMonth` تسبق `promo` — والقراءةُ قبل الإعلان تُسقط البناء'
  );
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
