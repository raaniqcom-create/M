// طلبُ تسجيل المغسلة — يصل بوتَ «محطة الغسل»، ولا يضيع صامتاً.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const fn = readFileSync(new URL('../supabase/functions/admin-alert/index.ts', import.meta.url), 'utf8');
const form = readFileSync(new URL('../components/WashRegisterForm.tsx', import.meta.url), 'utf8');
const cfg = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8');

ok('النموذجُ يُخبر الإدارةَ بعد الحفظ', () => {
  assert.match(form, /event: 'wash-registration', washId: id/, 'لا نداءَ بعد التسجيل');
  // **بلا await.** الصفُّ حُفظ في القاعدة؛ وشبكةٌ تسقط عند الإشعار يجب ألّا
  // تُري صاحبَ المغسلة خطأً على تسجيلٍ نجح.
  assert.equal(
    /await fetch\([^)]*admin-alert/.test(form),
    false,
    'النداءُ يُنتظر — فسقوطُه يُفسد شاشةَ نجاحٍ استحقّها'
  );
  assert.match(form, /admin-alert[\s\S]{0,700}?\}\)\.catch\(\(\) => \{\}\)/, 'بلا catch');
});

ok('والمتصلُ لا يكتب حرفاً — المعرَّفُ وحدَه', () => {
  const call = form.slice(form.indexOf('wash-registration') - 400, form.indexOf('wash-registration') + 120);
  for (const leak of ['name.trim()', 'phone', 'ownerName'])
    assert.equal(call.includes(`${leak},`), false, `${leak} يُمرَّر نصّاً من المتصفّح`);
});

// **قبل قراءة المحطة.** الدالّةُ كانت تقرأ `stations` بـ`stationId` أوّلَ شيء
// وتردّ 404؛ وحدثُ المغسلة لا محطّةَ له، فكان يموت قبل أن يُنظر في نوعه.
ok('والفرعُ يسبق قراءةَ المحطة', () => {
  const branch = fn.indexOf("event === 'wash-registration'");
  const stations = fn.indexOf(".from('stations')");
  assert.ok(branch > 0, 'لا فرعَ للمغسلة');
  assert.ok(stations > 0);
  assert.ok(branch < stations, 'قراءةُ المحطة تسبق الفرعَ — فيردّ 404 قبل أن يقرأ الحدث');
});

ok('بوتُ الغسل أوّلاً، وبوتُ الوقود شبكةُ أمان', () => {
  const body = fn.slice(fn.indexOf('async function washAdmins'));
  const wash = body.indexOf('WASH_TELEGRAM_BOT_TOKEN');
  const fuel = body.indexOf('telegramAdmins(');
  assert.ok(wash > -1, 'لا يُستعمل مفتاحُ بوت الغسل');
  assert.ok(fuel > wash, 'بوتُ الوقود يسبق بوتَ الغسل — والطلبُ طُلب هناك');
});

// **ورقمُ الحالة وحدَه لا يكفي.** تيليجرام يردّ ٢٠٠ ومعها `ok:false`؛ ومن لم
// يضغط «ابدأ» في البوت يردّ عليه ٤٠٣. فلولا قراءةُ `ok` لعُدّ الفشلُ نجاحاً
// ولم تعمل شبكةُ الأمان أصلاً.
ok('والنجاحُ يُقرأ من جسم الرد لا من وصوله', () => {
  assert.match(fn, /body\.ok === true/, 'لا يُقرأ ok من الجسم');
  assert.equal(/return r\.ok;/.test(fn), false, 'يُقرأ نجاحُ HTTP وحدَه');
});

ok('و«لم يصل أحداً» ليست 200 صامتة', () => {
  assert.match(fn, /ok: r\.via !== 'none'/, 'يردّ نجاحاً وإن لم يصل أحداً');
  assert.match(fn, /console\.error\('wash-registration/, 'لا أثرَ في السجلّ');
});

ok('والنصُّ مُهرَّبٌ — لا وسمَ من القاعدة يصير رابطاً', () => {
  const block = fn.slice(fn.indexOf("event === 'wash-registration'"), fn.indexOf('const { data: station }'));
  // الاسمُ والعنوانُ وصاحبُها يكتبها صاحبُ المغسلة في نموذجٍ عامّ، وتُرسل
  // بـparse_mode: HTML. وبلا تهريبٍ يصل «<a href>اضغط</a>» رابطاً عاملاً
  // تبدو المنصّةُ هي من أرسله.
  for (const f of ['wash.name', 'wash.owner_name', 'wash.phone'])
    assert.ok(
      new RegExp(`escapeHtml\\(String\\(${f.replace('.', '\\.')}`).test(block),
      `${f} يُرسل بلا تهريب`
    );
});

ok('والبابُ مفتوحٌ لمفتاح anon كما هو لتسجيل المحطات', () => {
  assert.match(cfg, /\[functions\.admin-alert\]\s*\nverify_jwt = false/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
