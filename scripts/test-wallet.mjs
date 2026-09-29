// بطاقةُ Wallet — قواعدُها تُثبَّت قبل أن تُوقَّع.
//
// البطاقةُ تُقرأ **وصاحبُها واقفٌ أمام المضخّة**. فخطأٌ فيها أغلى من خطأٍ في
// إشعار: الإشعارُ يُقرأ في الطريق، والبطاقةُ بعد أن قُطع الطريق. وأغلى ما
// فيها ثلاثةٌ لا يُكشف واحدٌ منها إلّا على جهازٍ حقيقيّ بعد أيّامٍ من العمل:
// تجاوزُ حدّ العشرة (فترفض Apple البطاقةَ كلَّها)، وموقعٌ يُنبّه عن محطةٍ بلا
// وقود، وترتيبٌ يقدّم خبرَ أمسِ على خبر الساعة.
import assert from 'node:assert/strict';
import {
  MAX_LOCATIONS,
  NEAR_METRES,
  buildPass,
  pickLocations,
  relevantText,
} from '../lib/wallet.ts';

const H = 3600e3;
const ago = (h) => new Date(Date.now() - h * H).toISOString();

const st = (id, city, products, hours, lat = 33.4, lng = 43.3) => ({
  id,
  name: `محطة ${id}`,
  city,
  lat,
  lng,
  products,
  updated_at: ago(hours),
});

// ── ١ · حدُّ العشرة لا يُتجاوز، ولو كانت عشرون مؤهَّلة ────────────────────
{
  const many = Array.from({ length: 20 }, (_, i) =>
    st(`م${i}`, 'الرمادي', ['gasoline_regular'], i)
  );
  const locs = pickLocations(many);
  assert.equal(locs.length, MAX_LOCATIONS, 'تُجووز حدُّ Apple');
  // والأحدثُ أوّلاً: صاحبُ الساعة صفر قبل صاحب التاسعة عشرة.
  assert.equal(locs[0].relevantText.startsWith('محطة م0'), true, 'الأحدثُ لم يتصدّر');
}

// ── ٢ · محطةٌ بلا وقودٍ لا تدخل — الموقعُ الذي لا يفيد إزعاج ─────────────
{
  const locs = pickLocations([
    st('فارغة', 'هيت', [], 0),
    st('فيها', 'هيت', ['kerosene'], 1),
  ]);
  assert.equal(locs.length, 1, 'دخلت محطةٌ بلا وقود');
  assert.match(locs[0].relevantText, /فيها/);
}

// ── ٣ · ولا محطةٌ بلا إحداثيّات ──────────────────────────────────────────
{
  const bad = { ...st('بلا', 'عنة', ['gas'], 0), lat: null, lng: undefined };
  assert.equal(pickLocations([bad]).length, 0, 'دخلت محطةٌ بلا موقع');
}

// ── ٤ · الجملةُ تحمل الاسمَ والوقودَ بالعربيّة ────────────────────────────
{
  const line = relevantText(st('الحق', 'الرمادي', ['gasoline_regular', 'kerosene'], 0));
  assert.equal(line, 'محطة الحق — بانزين عادي وكاز', `نصٌّ غيرُ متوقّع: ${line}`);
}

// ── ٥ · البطاقةُ كاملةٌ بالحقول التي تشترطها Apple ────────────────────────
{
  const pass = buildPass({
    passTypeIdentifier: 'pass.online.muhta.stations',
    teamIdentifier: 'TEAMID1234',
    serialNumber: 'srl-1',
    authenticationToken: 'a'.repeat(32),
    webServiceURL: 'https://x.supabase.co/functions/v1/wallet/',
    cities: ['الرمادي', 'الفلوجة'],
    stations: [
      st('الحق', 'الرمادي', ['gasoline_regular'], 1),
      st('المسرة', 'الرمادي', [], 2),
    ],
    now: new Date('2026-09-29T09:00:00+03:00'),
  });

  for (const k of [
    'formatVersion',
    'passTypeIdentifier',
    'teamIdentifier',
    'serialNumber',
    'organizationName',
    'description',
    'webServiceURL',
    'authenticationToken',
  ]) {
    assert.ok(pass[k], `حقلٌ ناقص: ${k}`);
  }
  assert.equal(pass.formatVersion, 1);
  assert.equal(pass.maxDistance, NEAR_METRES);
  // رمزُ التحقّق لا يقلّ عن ستّةَ عشرَ حرفاً (شرطُ Apple).
  assert.ok(pass.authenticationToken.length >= 16, 'رمزُ التحقّق قصير');
  // webServiceURL تنتهي بشرطةٍ مائلة — وإلّا ركّبت Apple مساراً خاطئاً.
  assert.ok(pass.webServiceURL.endsWith('/'), 'العنوانُ بلا شرطةٍ في آخره');
  // العدّادُ يعدّ من فيه وقودٌ فقط.
  assert.equal(pass.generic.primaryFields[0].value, '1', 'عُدّت محطةٌ فارغة');
  // والرقمُ لاتينيٌّ دائماً — قاعدةُ الواجهة في هذه المنصّة.
  assert.match(pass.generic.primaryFields[0].value, /^[0-9]+$/, 'رقمٌ غيرُ لاتينيّ');
  assert.equal(pass.locations.length, 1);
  // اللونُ أخضرُ المنصّة نفسُه.
  assert.equal(pass.backgroundColor, 'rgb(22,163,74)');
}

// ── ٦ · ولا مدنَ مختارة: تُقرأ «كلّ المدن» لا فراغاً ─────────────────────
{
  const pass = buildPass({
    passTypeIdentifier: 'p',
    teamIdentifier: 't',
    serialNumber: 's',
    authenticationToken: 'b'.repeat(20),
    webServiceURL: 'https://x/wallet/',
    cities: [],
    stations: [],
  });
  assert.equal(pass.generic.secondaryFields[0].value, 'كلّ المدن');
  assert.match(pass.generic.backFields[2].value, /لا توجد محطةٌ فيها وقودٌ الآن/);
}

console.log('✓ بطاقةُ Wallet — ستُّ حالاتٍ كلُّها تمرّ.');
