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

// «فقط صفحة التسجيل» — والدليلُ والحجزُ يبقيان مغلقين حتى تُجمع المغاسل.
ok('القسمُ ما زال مغلقاً — التسجيلُ وحدَه فُتح', () => {
  assert.equal(WASH.active, false, 'القسمُ كلُّه فُتح — وقد طُلب التسجيلُ وحدَه');
  assert.match(reg, /<WashGate open="all">/);
  for (const [name, src] of [
    ['الدليل', readFileSync(new URL('../app/wash/page.tsx', import.meta.url), 'utf8')],
    ['الحجز', readFileSync(new URL('../app/wash/book/page.tsx', import.meta.url), 'utf8')],
    ['الصفحة', readFileSync(new URL('../app/wash/detail/page.tsx', import.meta.url), 'utf8')],
    ['حجوزاتي', readFileSync(new URL('../app/wash/mine/page.tsx', import.meta.url), 'utf8')],
  ]) {
    assert.match(src, /<WashGate>/, `${name} فُتحت وهي ليست من الطلب`);
  }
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
