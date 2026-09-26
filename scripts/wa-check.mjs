// حالةُ بوت واتساب — من Actions، لا من متصفّح.
//
// ── لماذا يوجد ────────────────────────────────────────────────────────────
//
// «أريد تفعيل واتساب بوت للمحطة، اشتريتُ رقماً جديداً». والتفعيلُ ستُّ خطواتٍ
// في لوحة Meta وأربعةُ أسرارٍ في Supabase — وكلُّ واحدةٍ منها تُخطئ صامتةً:
// البوتُ لا يردّ، ولا شاشةَ تقول لماذا. وقد ضاعت ليلةٌ على بوت «محطة الغسل»
// لهذا بعينه (بُودلا حقلا الاسم والقيمة، فصار سرٌّ اسمُه `AAA`).
//
// فيُسأل سؤالان اثنان ويُطبع الجواب:
//   ١) أيُّ أسرار واتساب مضبوطةٌ في المشروع؟ (الأسماءُ وحدَها من واجهة الإدارة)
//   ٢) وهل يعمل التوكنُ فعلاً؟ — تُسأل الدالّةُ نفسُها بـ`?check`، فتُنادي
//      Meta بمفتاحها هي وتردّ بحالة الرقم.
//
// ولا يُطبع سرٌّ ولا جزءٌ منه: رايات، ورقمٌ مقنَّعٌ إلّا أربعةَ أرقامٍ أخيرة.
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
if (!TOKEN || !REF) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF');
  process.exit(1);
}

const out = process.argv[2];
const lines = [];
const say = (t) => {
  console.log(t);
  lines.push(t);
};

const WANT = [
  ['WHATSAPP_TOKEN', 'رمزُ الوصول الدائم (System User)'],
  ['WHATSAPP_PHONE_ID', 'معرّفُ الرقم — Phone number ID'],
  ['WHATSAPP_VERIFY_TOKEN', 'كلمةٌ تخترعها أنت — ولا تُكتب في Meta: يرسلها ?setup'],
  ['WHATSAPP_APP_SECRET', 'سرُّ التطبيق — App secret'],
  ['WHATSAPP_APP_ID', 'معرّفُ التطبيق — ليس سرّاً، وبه يُربط الخطّاف من هنا'],
  ['WHATSAPP_WABA_ID', 'اختياريّ: حسابُ الأعمال، ليُشترك التطبيقُ عليه من هنا'],
  ['GROQ_API_KEY', 'اختياريّ: تفريغُ الرسائل الصوتيّة'],
];

// ── ١ · الأسرار: أسماؤها لا قيمُها ────────────────────────────────────────
const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/secrets`, {
  headers: { Authorization: `Bearer ${TOKEN}` },
});
if (!res.ok) {
  say(`تعذّر تعدادُ الأسرار — HTTP ${res.status}`);
} else {
  const all = (await res.json()).map((k) => k.name);
  say(`— أسرارُ واتساب في المشروع (من أصل ${all.length} سرّاً) —`);
  for (const [name, why] of WANT) {
    say(`  ${all.includes(name) ? '✓ مضبوط ' : '✗ غائب  '} ${name}  ·  ${why}`);
  }
  const near = all.filter((n) => /^(AAA|TOKEN|SECRET|VERIFY|PHONE)/i.test(n));
  if (near.length) say(`  ⚠ أسماءٌ مريبة (قد تكون قيمةً كُتبت في خانة الاسم): ${near.join(', ')}`);
}

// ── ٢ · وهل يعمل التوكن؟ ──────────────────────────────────────────────────
say('');
say('— جوابُ الدالّة نفسِها (whatsapp?check) —');
try {
  const r = await fetch(`https://${REF}.supabase.co/functions/v1/whatsapp?check=1`);
  const body = await r.text();
  try {
    say(JSON.stringify(JSON.parse(body), null, 1));
  } catch {
    say(`HTTP ${r.status}: ${body.slice(0, 500)}`);
  }
} catch (e) {
  say(`تعذّر نداءُ الدالّة: ${String(e).slice(0, 200)}`);
}

// ── ٣ · والربطُ نفسُه، إن أُمر به ──────────────────────────────────────────
//
// `node scripts/wa-check.mjs out.txt --link` يربط الخطّافَ بسرّ الدالّة نفسِها،
// فلا يُكتب سرُّ التحقّق مرّتين ولا يفترق. وبلا `--link` يُقرأ ولا يُغيَّر شيء.
if (process.argv.includes('--link')) {
  say('');
  say('— ربطُ الخطّاف (whatsapp?setup) —');
  try {
    const r = await fetch(`https://${REF}.supabase.co/functions/v1/whatsapp?setup=1`, {
      method: 'POST',
    });
    const body = await r.text();
    try {
      say(JSON.stringify(JSON.parse(body), null, 1));
    } catch {
      say(`HTTP ${r.status}: ${body.slice(0, 500)}`);
    }
  } catch (e) {
    say(`تعذّر: ${String(e).slice(0, 200)}`);
  }
}

say('');
say(`— الرابطُ الذي تُرسله الدالّةُ إلى Meta —`);
say(`   https://${REF}.supabase.co/functions/v1/whatsapp`);

if (out) (await import('node:fs')).writeFileSync(out, lines.join('\n') + '\n');
