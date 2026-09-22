// إشعارُ الجدول — إلى التطبيقات وحدَها، لا إلى المتصفّح.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const fn = readFileSync(new URL('../supabase/functions/announce/index.ts', import.meta.url), 'utf8');
const alert = readFileSync(new URL('../supabase/functions/_shared/alert.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../components/ScheduleNoticeAdmin.tsx', import.meta.url), 'utf8');

ok('الرايةُ تُقرأ، والافتراضُ كما كان', () => {
  assert.match(fn, /const appsOnly = body\?\.apps === true;/);
  // والافتراضُ false: إعلاناتُ المحطات والمنصّة تصل الويبَ كما تصل دائماً.
  assert.equal(/apps !== false/.test(fn), false, 'الافتراضُ انقلب فقُطع الويبُ عن الكلّ');
});

// **ويُفرَّغ بعد الجمع لا قبله.** الجمعُ في موضعين — فرعُ المدن وفرعُ الكلّ —
// وحارسٌ في كلٍّ منهما يُنسى أحدُهما. وسطرٌ واحدٌ يغلق البابَ كلَّه.
ok('ولا منفذَ ويبٍ يفلت', () => {
  assert.match(fn, /if \(appsOnly\) web\.clear\(\);/);
  assert.ok(
    fn.indexOf('if (appsOnly) web.clear()') < fn.indexOf('if (web.size) {'),
    'التفريغُ بعد الإرسال — فلا أثرَ له'
  );
  const collects = (fn.match(/web\.set\(/g) ?? []).length;
  assert.ok(collects >= 1, 'تبدّل موضعُ الجمع — يُراجَع هذا الفحص');
});

// جدولُ التوزيع الرسميّ: نصُّه «افتح التطبيق لترى القائمة»، فوصولُه متصفّحاً
// وعدٌ بما لا يُعطى — وصار الموقعُ صفحةً تعريفيّةً تدعو إلى التحميل.
ok('وجدولُ التوزيع الرسميُّ يمرّرها', () => {
  assert.match(alert, /apps: true/);
  assert.match(alert, /افتح التطبيق لترى القائمة/, 'تبدّل النصُّ — يُراجَع السبب المكتوب');
});

ok('وإشعارُ الجدول اليدويُّ من اللوحة كذلك', () => {
  const call = panel.slice(panel.indexOf("callFn('announce'"), panel.indexOf("callFn('announce'") + 400);
  assert.match(call, /url: '\/schedule'/);
  assert.match(call, /apps: true/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
