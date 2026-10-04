// فتحُ صفحة التسجيل والإعلان للعامّة — والبابُ الذي يليهما.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WASH } from '../lib/wash.ts';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const gate = readFileSync(new URL('../components/WashGate.tsx', import.meta.url), 'utf8');
const strip = readFileSync(new URL('../components/PromoStrip.tsx', import.meta.url), 'utf8');
const home = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
const reg = readFileSync(new URL('../app/wash/register/page.tsx', import.meta.url), 'utf8');
const owner = readFileSync(new URL('../app/wash/owner/page.tsx', import.meta.url), 'utf8');
const sub = readFileSync(new URL('../app/wash/owner/subscription/page.tsx', import.meta.url), 'utf8');

// وكان هذا الفحصُ يحرس «فقط صفحة التسجيل» — ونُقض الطلبُ في ٥ تشرين
// الأوّل ٢٠٢٦: «يفتح لكن احذف المغاسل الموجودة كتجربة». والسببُ مقيس:
// تسعةَ عشرَ يوماً والتسجيلُ مفتوحٌ والقسمُ مغلقٌ — فسجّلت مغسلتان
// حقيقيّتان ونالتا صفرَ مشاهدةٍ وصفرَ حجز. فالفحصُ يحرس العقدَ الجديد:
// القسمُ مفتوحٌ، **ولوحةُ صاحب المغسلة تبقى خلف ملكيّةٍ فعليّة**.
ok('القسمُ مفتوحٌ للجمهور، واللوحةُ وحدَها خلف باب', () => {
  assert.equal(WASH.active, true, 'القسمُ مغلقٌ — والعرضُ المجّانيّ بلا بابٍ ليس عرضاً');
  assert.match(reg, /<WashGate open="all">/);
  // والحارسُ يبقى مركّباً على الصفحات كلّها: إغلاقُ القسم مرّةً
  // أخرى سطرٌ واحدٌ في lib/wash.ts — ولو نُزع الحارسُ لصار عشرةً.
  for (const [name, src] of [
    ['الدليل', readFileSync(new URL('../app/wash/page.tsx', import.meta.url), 'utf8')],
    ['الحجز', readFileSync(new URL('../app/wash/book/page.tsx', import.meta.url), 'utf8')],
    ['الصفحة', readFileSync(new URL('../app/wash/detail/page.tsx', import.meta.url), 'utf8')],
    ['صفحةُ المغسلة بعنوانها', readFileSync(new URL('../app/wash/[id]/page.tsx', import.meta.url), 'utf8')],
    ['حجوزاتي', readFileSync(new URL('../app/wash/mine/page.tsx', import.meta.url), 'utf8')],
  ]) {
    assert.match(src, /<WashGate>/, `${name} بلا حارس — فلا تُغلَق بسطرٍ واحد`);
  }
});

// ولا رقمَ هاتفٍ في سطحٍ عامّ: «على ان لا تعلن المحطة رقم هاتف فقط حجز
// خدمة». والقاعدةُ تردّ `phone: null` أبداً (20261005)، وهذا يحرس الواجهة:
// زرٌّ يقرأ رقماً لن يأتيَ أبداً يظهر رماديّاً للأبد — وهو أسوأُ من لا زرّ.
ok('ولا زرَّ اتّصالٍ في سطحٍ عامّ', () => {
  const detail = readFileSync(new URL('../components/WashDetail.tsx', import.meta.url), 'utf8');
  const card = readFileSync(new URL('../components/WashCard.tsx', import.meta.url), 'utf8');
  const booking = readFileSync(new URL('../components/WashBookingScreen.tsx', import.meta.url), 'utf8');
  for (const [name, src] of [['صفحةُ المغسلة', detail], ['بطاقةُ الدليل', card], ['بطاقةُ الحجز', booking]]) {
    assert.equal(/href={`tel:/.test(src), false, `${name} فيها زرُّ اتّصال`);
    assert.equal(/whatsappBooking\(/.test(src), false, `${name} فيها واتسابٌ إلى المغسلة`);
  }
});

// والدليلُ يسأل `listed`: المنظورُ صار يشمل المعتمَدةَ كلّها لتبقى
// صفحاتُها مفتوحةً، فمن لم يُصفِّ عرض منتهيةً ثمّ رُفض حجزُها في آخر خطوة.
ok('والدليلُ والبوتُ يعرضان المدرَجةَ وحدَها', () => {
  const dir = readFileSync(new URL('../components/WashDirectory.tsx', import.meta.url), 'utf8');
  const bot = readFileSync(new URL('../supabase/functions/wash-bot/index.ts', import.meta.url), 'utf8');
  assert.match(dir, /washes_public'\)\.select\('\*'\)\.eq\('listed', true\)/);
  assert.ok((bot.match(/\.eq\('listed', true\)/g) ?? []).length >= 4, 'البوتُ يعرض غيرَ المدرَجة');
});

// **إتمامٌ لا توسيع.** من يسجّل يُساق فورَ نجاحه إلى `/wash/owner`؛ فلو بقيت
// مغلقةً لقرأ «هذه الصفحة ليست متاحة بعد» بعد أن أعطى بياناته كلَّها.
ok('ولوحةُ من سجّل تُفتح له — وإلّا فالتسجيلُ بابٌ مسدود', () => {
  assert.match(owner, /<WashGate open="owner">/);
  assert.match(sub, /<WashGate open="owner">/, 'الاشتراكُ مغلقٌ فلا يستطيع الدفع');
  assert.match(gate, /rpc\('my_wash'\)/, 'البابُ يُفتح بغير ملكيّةٍ فعليّة');
  const form = readFileSync(new URL('../components/WashRegisterForm.tsx', import.meta.url), 'utf8');
  assert.match(form, /\/wash\/owner/, 'النموذجُ لا يقود إلى اللوحة — يُراجَع هذا الفحص');
});

ok('ومن لا مغسلةَ له يبقى على حارس الإدارة', () => {
  assert.match(gate, /mine === 'yes' \? <>\{children\}<\/> : <AdminOnly>/);
  assert.match(gate, /if \(!sess\.session\) return setMine\('no'\)/, 'يُنادى my_wash بلا جلسة');
});

ok('والإعلانُ شريحةٌ ثابتةٌ للجميع', () => {
  assert.match(strip, /const count = SLIDES\.length \+ 1;/);
  assert.match(strip, /const isWash = at === 0;/);
  assert.equal(/admin/.test(strip), false, 'ما زال فيه شرطُ إدارة');
  assert.match(home, /<PromoStrip inHeader cities=/);
  assert.equal(/admin=\{/.test(home), false, 'الصفحةُ ما زالت تمرّر شرطَ الإدارة');
});

// الرقمُ معروضٌ لكلّ زائر، وأكثرُ الزوّار بلا حساب — فمنعُه يُسقط الإعلانَ
// إلى نصّه العامّ عند من دُعي به.
ok('والرقمُ يُقرأ بلا حساب', () => {
  const mig = readFileSync(
    new URL('../supabase/migrations/20261009_watchers_public.sql', import.meta.url),
    'utf8'
  );
  assert.match(mig, /grant execute on function public\.watchers_in_cities\(text\[\]\) to anon;/);
  // ولا تُفتح أختُها: دليلُ المغاسل الذي يناديها ما زال خلف الحارس.
  assert.equal(/watchers_by_city.*to anon/.test(mig), false, 'فُتحت أختُها بلا داعٍ');
});

// وتسجيلٌ ناجحٌ ينتهي بزرٍّ يقود إلى دليلٍ مغلقٍ هو «ليست متاحة بعد» جائزةً
// على إتمام النموذج.
ok('ولا زرَّ في شاشة النجاح يقود إلى بابٍ مغلق', () => {
  const form = readFileSync(new URL('../components/WashRegisterForm.tsx', import.meta.url), 'utf8');
  const done = form.slice(form.indexOf('تم استلام طلب تسجيل المغسلة'));
  assert.match(done, /WASH\.active \? '\/wash\/' : '\/'/, 'الزرُّ يقود إلى الدليل المغلق');
  // ولوحتُه واشتراكُه مفتوحان له، فرابطاهما يبقيان كما هما.
  assert.match(done, /href="\/wash\/owner\/"/);
  assert.match(done, /href="\/wash\/owner\/subscription\/"/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
