// مفتاحُ الفرديّ والزوجيّ — قراءتُه، ودمجُه مع مفاتيح الصيانة في ملفٍّ واحد.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rationOn } from '../lib/status.ts';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

// ── القراءة ───────────────────────────────────────────────────────────────

ok('الغيابُ إطفاء — ولا يُشغَّل بعطل', () => {
  assert.equal(rationOn(null), false, 'ملفٌّ لم يُجلب');
  assert.equal(rationOn({}), false, 'ملفٌّ قديمٌ بلا الحقل');
  assert.equal(rationOn({ ration: undefined }), false);
  // وهذا عكسُ `isDown` قصداً: العطبُ في مفتاح الصيانة يُبقي الموقعَ يعمل،
  // والعطبُ هنا يُخفي قراراً قد يكون انتهى — كلاهما في الجهة التي لا تكذب.
  assert.equal(rationOn({ ration: 'true' }), false, 'نصٌّ ليس رايةً');
  assert.equal(rationOn({ ration: 1 }), false);
});

ok('التشغيلُ بقصدٍ صريحٍ وحدَه', () => {
  assert.equal(rationOn({ ration: true }), true);
  assert.equal(rationOn({ ration: false }), false);
});

// ── الملفُّ المشحون ───────────────────────────────────────────────────────

ok('public/status.json يحمل الحقلَ وهو موقوف', () => {
  const s = JSON.parse(readFileSync(new URL('../public/status.json', import.meta.url), 'utf8'));
  assert.equal(
    Object.hasOwn(s, 'ration'),
    true,
    'الحقلُ غائبٌ عن الملفّ المشحون — فأوّلُ قلبٍ للمفتاح يقرأ `prev.ration` فارغاً'
  );
  assert.equal(rationOn(s), false, 'أُوقف العملُ بالقرار، فالمشحونُ إطفاء');
});

// ── الدمج ─────────────────────────────────────────────────────────────────
//
// مرآةُ ما يفعله `supabase/functions/rebuild/index.ts` حين يكتب الملفَّ.
// والمحاكاةُ هنا تُثبّت المعنى: الملفُّ يحمل أربعةَ مفاتيحَ مستقلّة، وكتابةُ
// أحدِها من الصفر تمحو الباقيَ صامتةً — وهو العطبُ المكتوبُ تحذيرُه في الدالّة.

function merge(prev, body) {
  const setsMaintenance = typeof body.maintenance === 'boolean';
  const setsNotice = body.notice !== undefined;
  const setsRation = typeof body.ration === 'boolean';
  return {
    maintenance: setsMaintenance ? body.maintenance : prev.maintenance === true,
    until: setsMaintenance ? (body.maintenance ? 'ISO' : '') : (prev.until ?? ''),
    message: setsMaintenance ? (body.message ?? '') : (prev.message ?? ''),
    notice: setsNotice ? (body.notice?.title ? body.notice : null) : (prev.notice ?? null),
    ration: setsRation ? body.ration === true : prev.ration === true,
  };
}

ok('إعلانُ صيانةٍ لا يُطفئ القرار', () => {
  const prev = { maintenance: false, until: '', message: '', notice: null, ration: true };
  const next = merge(prev, { maintenance: true, hours: 2 });
  assert.equal(next.maintenance, true);
  assert.equal(next.ration, true, 'القرارُ سقط مع إعلان الصيانة');
});

ok('إنذارٌ لا يُطفئ القرار', () => {
  const prev = { maintenance: false, until: '', message: '', notice: null, ration: true };
  const next = merge(prev, { notice: { title: 'تحديثٌ قادم' } });
  assert.equal(next.notice.title, 'تحديثٌ قادم');
  assert.equal(next.ration, true);
});

ok('وقلبُ القرارِ لا يرفع صيانةً قائمة', () => {
  const prev = { maintenance: true, until: 'ISO', message: 'رسالة', notice: null, ration: false };
  const next = merge(prev, { ration: true });
  assert.equal(next.ration, true);
  assert.equal(next.maintenance, true, 'الصيانةُ رُفعت بقلب القرار');
  assert.equal(next.until, 'ISO');
  assert.equal(next.message, 'رسالة');
});

ok('ولا يمحو إنذاراً قائماً', () => {
  const notice = { title: 'تحديثٌ قادم', body: '...', until: 'ISO', seconds: 5 };
  const next = merge({ notice, ration: true }, { ration: false });
  assert.deepEqual(next.notice, notice);
  assert.equal(next.ration, false);
});

ok('ملفٌّ قديمٌ بلا الحقل — أوّلُ صيانةٍ تكتبه إطفاءً لا تُشغّله', () => {
  const next = merge({ maintenance: false, until: '', message: '', notice: null }, { maintenance: true });
  assert.equal(next.ration, false);
});

// ── وما يُخفى في الواجهة ──────────────────────────────────────────────────
//
// كلُّ موضعٍ يُظهر القرارَ يُنادي `=== true` لا `!== false`: «لم يُعرف بعد»
// (`null`, قبل وصول الملفّ) يجب أن يُخفي كالإطفاء، وإلّا ومض السطرُ ثمّ
// انصرف — وأسوأُ منه أن يظهر لمن فتح الصفحةَ ثمّ اختفى.

ok('لا موضعَ يقرأ RATION.active بعد نقل المفتاح', () => {
  const files = [
    'app/page.tsx',
    'components/SideMenu.tsx',
    'components/DoriScreen.tsx',
    'components/PlateTurnBadge.tsx',
    'components/PlateTurnStrip.tsx',
    'components/CansScreen.tsx',
  ];
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.equal(
      /RATION\.active/.test(src),
      false,
      `${f} ما زال يقرأ RATION.active — وهي لم تعد موجودة`
    );
  }
});

ok('وكلُّ موضعٍ يُخفي عند الجهل لا يُظهر', () => {
  const files = [
    'components/SideMenu.tsx',
    'components/PlateTurnBadge.tsx',
    'components/PlateTurnStrip.tsx',
    'components/CansScreen.tsx',
  ];
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.equal(/ration !== false/.test(src), false, `${f} يُظهر عند الجهل`);
    assert.equal(
      /ration (===|!==) true/.test(src),
      true,
      `${f} لا يقارن الرايةَ بـtrue صراحةً`
    );
  }
});

// ── وبابُ الإرسال ─────────────────────────────────────────────────────────

ok('قالبُ إشعار «دوري» معلَّقٌ بالقرار', () => {
  const src = readFileSync(new URL('../lib/announceTemplates.ts', import.meta.url), 'utf8');
  const dori = src.slice(src.indexOf("id: 'dori'"), src.indexOf("id: 'dori'") + 200);
  assert.match(dori, /needsRation:\s*true/, 'القالبُ بلا شرطٍ — يُرسَل بعد الإلغاء');

  const panel = readFileSync(new URL('../components/AdminHealth.tsx', import.meta.url), 'utf8');
  assert.match(
    panel,
    /PLATFORM_NOTICES\.filter\(\(n\) => !n\.needsRation \|\| ration === true\)/,
    'اللوحةُ تعرض القوالبَ كلَّها بلا ترشيح'
  );
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
