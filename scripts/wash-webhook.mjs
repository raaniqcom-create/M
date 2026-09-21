// يربط بوتَ «محطة الغسل» بموقعه — من Actions، لا من متصفّح.
//
// ── لماذا من هنا ──────────────────────────────────────────────────────────
//
// بيئةُ العمل محجوبةٌ عن `api.telegram.org` وعن `*.supabase.co` بسياسة
// الشبكة، وخوادمُ Actions مفتوحة. وصاحبُ المنصّة جرّب الربطَ باليد ثلاثَ
// مرّات: مرّةً بأقواسٍ في الرابط (404)، ومرّةً بسرٍّ لا يطابق ما في القاعدة
// (403 على كلّ رسالة)، وبينهما ليلةٌ من التخمين.
//
// فالربطُ يصير نداءً واحداً: الدالّةُ تُنادي `setWebhook` **بمفتاحها وسرّها
// هي**، فلا يُكتب السرُّ مرّتين ولا يفترق.
//
// ── ولا سرَّ جديدٌ يُضاف ───────────────────────────────────────────────────
//
// مفتاحُ الخدمة يُقرأ من واجهة الإدارة بـ`SUPABASE_ACCESS_TOKEN` الموجود
// أصلاً (كما `apply-migrations`)، ولا يُكتب في ملفٍّ ولا يُطبع.
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
if (!TOKEN || !REF) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF');
  process.exit(1);
}

const out = process.argv[2];
const write = async (text) => {
  console.log(text);
  if (out) (await import('node:fs')).writeFileSync(out, text);
};

// والرمزُ يُمرَّر كما هو: الدالّةُ تفحصه عند مصدره (تسأل به واجهةَ الإدارة
// عن هذا المشروع بعينه). ولا يُقرأ مفتاحُ الخدمة — الرمزُ هنا غيرُ مخوَّلٍ
// لقراءة مفاتيح المشروع، تردّ الواجهةُ 403.
const res = await fetch(`https://${REF}.supabase.co/functions/v1/wash-bot?setup=1`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}` },
});
const body = await res.text();
let pretty = body;
try {
  const j = JSON.parse(body);
  const i = j.info?.result ?? {};
  pretty =
    `الربط: ${j.set?.ok ? 'نجح ✓' : 'فشل ✗'}  ${j.set?.description ?? j.set?.description ?? ''}\n` +
    `${j.set?.ok ? '' : JSON.stringify(j.set)}\n` +
    `العنوان: ${i.url ?? '—'}\n` +
    `السرُّ مضبوط: ${j.secretSet ? "نعم" : "لا ✗"}\n` +
    `محتجزة: ${i.pending_update_count ?? '—'}\n` +
    `آخرُ خطأ: ${i.last_error_message ?? 'لا شيء ✓'}\n`;
} catch {
  /* يُطبع خاماً */
}
await write(`HTTP ${res.status}\n${pretty}`);
if (!res.ok) process.exit(1);
