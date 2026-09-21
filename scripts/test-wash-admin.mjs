// لوحةُ المغاسل — بطاقةٌ لكلّ مغسلة، وعلى رأسها ما تنتظره.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

const src = readFileSync(new URL('../components/WashAdmin.tsx', import.meta.url), 'utf8');

// «جميع المحطات في مكان واحد والإيصالات بهذه الصيغة، الفكرة خطأ. أريد كلَّ
// محطة يكون وضعها مستقلّاً وعليها تنبيهٌ ماذا تنتظر» — صاحبُ المنصّة.
ok('لا أقسامَ بالعمل — بطاقةٌ لكلّ مغسلة', () => {
  for (const gone of ['طلبات جديدة (', 'إيصالات بانتظار التدقيق (', 'كلّ المغاسل (']) {
    assert.equal(src.includes(gone), false, `ما زال قسمُ «${gone}» قائماً`);
  }
  assert.match(src, /const cards = rows/, 'لا قائمةَ بطاقات');
  assert.match(src, /cards\.map\(\(\{ w, claim, wait \}\)/, 'البطاقةُ لا تحمل الثلاثةَ معاً');
});

ok('وعلى رأس كلّ بطاقةٍ ما تنتظره', () => {
  assert.match(src, /function waitingFor\(/);
  assert.match(src, /\{wait\.label\}/, 'السطرُ لا يُرسم');
  assert.match(src, /\{wait\.hint && /, 'لا سطرَ ثانٍ يقول ماذا يُفعل');
});

// **والترتيبُ هو الرسالة.** أوّلُ ما تقع عليه العينُ أوّلُ ما يجب فعلُه.
ok('والأعلى أوجبُ فعلاً — لا أبجديّاً ولا بالحالة', () => {
  assert.match(src, /\.sort\(\(a, b\) => a\.wait\.rank - b\.wait\.rank/);
  assert.equal(/ORDER\[/.test(src), false, 'ما زال يرتّب بالحالة');
});

// إيصالٌ لم يُدقَّق أوجبُ من طلبٍ جديد: مالٌ حُوّل وصاحبُه ينتظر جواباً.
ok('والإيصالُ قبل كلّ شيء', () => {
  const fn = src.slice(src.indexOf('function waitingFor('), src.indexOf('function paidBadge('));
  const claim = fn.indexOf('if (claim)');
  const pend = fn.indexOf("w.status === 'pending'");
  assert.ok(claim > -1 && pend > claim, 'الطلبُ الجديد يسبق الإيصال');
  assert.match(fn, /rank: 0/);
});

// والإيصالُ يُعرض داخل بطاقة صاحبه، لا في قائمةٍ يُبحث فيها عن اسمه.
ok('والإيصالُ حيث المغسلة', () => {
  const card = src.slice(src.indexOf('cards.map(('));
  assert.match(card, /\{claim && \(/, 'الإيصالُ خارج البطاقة');
  assert.match(card, /receipts\[claim\.receipt_path\]/);
  assert.equal(/rows\.find\(\(x\) => x\.id === c\.wash_id\)/.test(src), false, 'ما زال يبحث عن المغسلة بالإيصال');
});

// **رُفعت صورةُ سيّارةٍ مكانَ الإيصال** — ولا يُكشف ذلك إلّا بالنظر، فيُقال.
ok('ويُطلب النظرُ في الصورة قبل التفعيل', () => {
  assert.match(src, /تأكّد أنّها إيصالُ تحويلٍ فعلاً قبل التفعيل/);
});

ok('وعدّادُ ما ينتظرك في الرأس', () => {
  assert.match(src, /const acting = cards\.filter\(\(c\) => c\.wait\.rank <= 5\)\.length/);
  assert.match(src, /تنتظر منك/);
  assert.match(src, /لا شيءَ ينتظرك/);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
