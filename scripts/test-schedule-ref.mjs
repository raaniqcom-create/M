// مفتاحُ مصدر الجدول: يمنع لصقاً مكرّراً، ولا يمنع سطراً تكرّر بحقّ.
//
//   node scripts/test-schedule-ref.mjs
//
// ── وما وقع ──────────────────────────────────────────────────────────────
//
// `fuel_schedule_source_uniq` فهرسٌ فريدٌ على `(source_ref, raw_name)`، بُني
// كي لا تُدرَج وثيقةُ يومٍ مرّتين إن لُصقت مرّتين. وكان المفتاحُ يُبنى من
// اليوم والمنتج والمصفى والغرض — فإذا ذكرت الوثيقةُ المكانَ نفسَه **مرّتين
// تحت الكتلة نفسِها** تساوى المفتاحان، فسقط الإدراجُ كلُّه بـ`duplicate key`.
//
// **ووقع مرّتين صامتتين**: جدولُ ١٥ تشرين الأوّل (ثلاثُ تكرارات) وجدولُ ١٨
// (واحد) — والنشرُ المجدوَلُ يسجّل `failed` ولا يُعيد المحاولة، فبقي الناسُ
// بلا جدولٍ يومَها ولم يُقل لأحدٍ لماذا.
//
// وحمولتان إلى المكان نفسِه خبران صحيحان لا خطأٌ يُنقّى. فالمفتاحُ يحمل عدّادَ
// التكرار. وهذا الفحصُ يحرس الطرفين: التكرارُ يمرّ، واللصقُ الثاني لا يُدرج.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

/** مرآةُ `refFor` في `publishDraft` — الدالّةُ هناك داخل دالّةٍ كبيرةٍ لا
 *  تُستورد، فتُنسخ هنا بسطرها. وفحصٌ ينسخ سطراً يبقى صادقاً ما دام السطران
 *  متطابقين — ولذلك يُقارن النصُّ نفسُه في آخر فحصٍ أدناه. */
function refsFor(base, lines) {
  const seen = new Map();
  return lines.map((l) => {
    const key = `${l.product}:${l.refinery ?? '-'}:${l.purpose ?? '-'}:${l.raw}`;
    const i = seen.get(key) ?? 0;
    seen.set(key, i + 1);
    return `${base}:${l.product}:${l.refinery ?? '-'}:${l.purpose ?? '-'}${i ? `:${i}` : ''}`;
  });
}

/** مفتاحُ الفهرس الفعليُّ: `(source_ref, raw_name)` لا `source_ref` وحدَه. */
const uniq = (base, lines) => refsFor(base, lines).map((r, i) => `${r}|${lines[i].raw}`);

const BASE = 'refinery:2026-10-18';

// السطرُ الواقعيُّ من جدول ١٨ تشرين الأوّل، مكرّراً كما ورد فيه.
const DOC = [
  { product: 'white_oil', refinery: 'مصفى الصمود', purpose: null, raw: 'مركز توزيع الرمادي' },
  { product: 'white_oil', refinery: 'مصفى الصمود', purpose: null, raw: 'مركز توزيع هيت' },
  { product: 'white_oil', refinery: 'مصفى الصمود', purpose: null, raw: 'مركز توزيع الرمادي' },
];

ok('سطرٌ تكرّر في الوثيقة يُدرَج مرّتين لا مرّة', () => {
  const keys = uniq(BASE, DOC);
  assert.equal(new Set(keys).size, DOC.length, `تصادمٌ في المفاتيح: ${keys.join(' · ')}`);
});

ok('والأوّلُ بلا لاحقة — فما نُشر قبل اليوم لا تتبدّل مفاتيحُه', () => {
  assert.equal(refsFor(BASE, DOC)[0], `${BASE}:white_oil:مصفى الصمود:-`);
  assert.equal(refsFor(BASE, DOC)[2], `${BASE}:white_oil:مصفى الصمود:-:1`);
});

ok('ولصقُ الوثيقة نفسِها ثانيةً يعطي المفاتيحَ نفسَها — فلا إدراجَ ثانٍ', () => {
  assert.deepEqual(uniq(BASE, DOC), uniq(BASE, DOC.map((l) => ({ ...l }))));
});

// ولا يُبتلع تكرارٌ حقيقيٌّ بالعدّاد: المنتجُ والمصفى والغرضُ تبقى في المفتاح،
// فسطران متشابهان في الاسم ومختلفان في أحدها يبقيان مفتاحين لا واحداً.
ok('واختلافُ المنتج أو المصفى أو الغرض يبقى فارقاً', () => {
  const lines = [
    { product: 'kerosene', refinery: 'مصفى الصينية', purpose: null, raw: 'مركز توزيع الفلوجة' },
    { product: 'kerosene', refinery: 'مستودع الأنبار', purpose: null, raw: 'مركز توزيع الفلوجة' },
    { product: 'kerosene', refinery: 'مصفى الصينية', purpose: 'generators', raw: 'مركز توزيع الفلوجة' },
    { product: 'gasoline_regular', refinery: 'مصفى الصينية', purpose: null, raw: 'مركز توزيع الفلوجة' },
  ];
  const r = refsFor(BASE, lines);
  assert.equal(new Set(r).size, 4, r.join(' · '));
  assert.ok(!r.some((x) => x.endsWith(':1')), 'عدّادٌ اشتعل على سطورٍ مختلفة');
});

// واليومُ في المفتاح: جدولُ الغد لا يصطدم بجدول اليوم ولو تطابقت سطورُه.
ok('ويومان مختلفان لا يتصادمان', () => {
  const a = uniq('refinery:2026-10-18', DOC);
  const b = uniq('refinery:2026-10-19', DOC);
  assert.equal(new Set([...a, ...b]).size, a.length + b.length);
});

// ــ والنسخةُ هنا والأصلُ هناك سطرٌ واحد ــــــــــــــــــــــــــــــــــــ
//
// فحصٌ ينسخ منطقاً يموت يومَ يتبدّل الأصلُ ولا يُنبّه. فيُقرأ الأصلُ ويُطابَق.
ok('ومنطقُ المفتاح في الدالّة هو هذا بعينه', () => {
  const src = readFileSync(
    new URL('../supabase/functions/telegram/index.ts', import.meta.url),
    'utf8'
  ).split(String.fromCharCode(13)).join('');
  assert.match(src, /const seenRef = new Map<string, number>\(\);/, 'عدّادُ التكرار غاب عن publishDraft');
  assert.match(
    src,
    /\$\{base\}:\$\{l\.product\}:\$\{l\.refinery \?\? '-'\}:\$\{l\.purpose \?\? '-'\}\$\{n \? `:\$\{n\}` : ''\}/,
    'صيغةُ المفتاح في الدالّة فارقت هذا الفحص'
  );
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
