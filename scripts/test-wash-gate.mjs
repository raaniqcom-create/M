// بوّابةُ «غسيل» — ولا حسابَ يُستبدل بصمت.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const gate = readFileSync(new URL('../components/AdminOnly.tsx', import.meta.url), 'utf8');
const form = readFileSync(new URL('../components/WashRegisterForm.tsx', import.meta.url), 'utf8');
const bar = readFileSync(new URL('../components/WashAdminBar.tsx', import.meta.url), 'utf8');

// **وقعت.** المشرفُ أتمّ معالجَ التسجيل من شريط الإدارة، فاستبدلت `signUp`
// جلستَه — ثمّ قرأ «ليست متاحة بعد» ولا سبيلَ منها. الصفحةُ متاحةٌ له،
// وحسابُه هو الذي تبدّل.
ok('«داخلٌ بحسابٍ آخر» حالةٌ ثالثةٌ لها باب', () => {
  assert.match(gate, /'checking' \| 'yes' \| 'no' \| 'other'/, 'لا حالةَ ثالثة');
  assert.match(gate, /setState\(profile\?\.role === 'admin' \? 'yes' : 'other'\)/);
  assert.match(gate, /supabase\.auth\.signOut\(\)/, 'لا زرَّ خروج');
  assert.match(gate, /location\.href = '\/login\/'/, 'الخروجُ لا يقود إلى الدخول');
});

// ومن لا جلسةَ له يبقى على الرسالة وحدَها: لا يُعرَّف بقسمٍ لم يُعلن، ولا
// يُعرض له زرُّ خروجٍ من لا شيء.
ok('ومن لا جلسةَ له لا يُكشف له شيء', () => {
  const noBlock = gate.slice(gate.indexOf("if (state === 'no')"));
  assert.equal(/signOut/.test(noBlock), false, 'زرُّ خروجٍ لمن ليس داخلاً');
  assert.equal(/حساب الإدارة/.test(noBlock), false, 'يُذكر له وجودُ حسابِ إدارة');
});

// شريطُ الإدارة مكتوبٌ في رأسه «بلا تبديلِ حساب» — وكان الإرسالُ يخلفه.
ok('ووعدُ الشريط صار مصوناً', () => {
  assert.match(bar, /بلا تبديلِ حساب/, 'الوعدُ زال من الشريط');
  assert.match(bar, /\/wash\/register\/\?as=admin/, 'الشريطُ لا يمرّر as=admin');
  const sub = form.slice(form.indexOf('async function submit'));
  const guard = sub.indexOf("get('as') === 'admin'");
  const signUp = sub.indexOf('auth.signUp');
  assert.ok(guard > -1, 'لا تحذيرَ قبل استبدال الجلسة');
  assert.ok(signUp > -1);
  assert.ok(guard < signUp, 'التحذيرُ بعد `signUp` — والجلسةُ تكون قد ذهبت');
});

ok('ولا يُمنع الإتمامُ — يُقال ثمنُه', () => {
  assert.match(form, /أتريد المتابعة؟/, 'صار منعاً لا تحذيراً');
  // ومن دخل بحسابٍ قائم (`existing`) لا signUp له، فلا تحذيرَ بلا سبب.
  assert.match(form, /if \(!existing && new URLSearchParams/);
});

// `confirm` في هذا المكوّن حالةٌ نصّيّة (تأكيدُ كلمة المرور) تحجب الدالّةَ
// العامّة — ونداءٌ عارٍ يسقط وقتَ التشغيل. كشفه `tsc`.
ok('والنداءُ بـwindow.confirm لأنّ الاسمَ محجوب', () => {
  assert.match(form, /window\.confirm\(/);
  assert.match(form, /const \[confirm, setConfirm\]/, 'زال الحجبُ — يُراجَع التعليق');
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
