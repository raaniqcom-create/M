// نشرُ تحذيرٍ عاجلٍ من Actions — حين لا يكون صاحبُ المنصّة أمام لوحته.
//
//   node scripts/publish-urgent.mjs notices/<اسم>.json
//
// ── لماذا يوجد ────────────────────────────────────────────────────────────
//
// «انشر عاجل تحذير عاصفة ترابيّة والرؤية منخفضة خاصّة على الطرق السريعة».
// وبيئةُ العمل محجوبةٌ عن القاعدة، وخوادمُ Actions مفتوحة — وهو الطريقُ الذي
// تُقرأ به قائمةُ المحطات أصلاً.
//
// ── والنصُّ من ملفٍّ في المستودع، لا من مُدخَلٍ حرّ ────────────────────────
//
// هذا يُرسل إلى تسعةَ عشرَ ألفَ هاتف، ولا يُسترجع. فالنصُّ يُراجَع ويُدفع
// ويُقرأ من ملفّه — ولا يُقبل من خانةِ إدخالٍ في سير العمل، كيلا يصير بابَ
// بثٍّ لمن يملك دفعَ زرّ.
//
// ── ولا يُرسَل مرّتين ─────────────────────────────────────────────────────
//
// `client_key` مشتقٌّ من اسم الملفّ، والعمودُ فريد. فتشغيلٌ ثانٍ يردّ 23505
// ويقول «أُرسل سابقاً» بدل أن يوقظ الناسَ مرّتين بالخبر نفسِه.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
const file = process.argv[2];
if (!TOKEN || !REF || !file) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF ومسارُ الملفّ');
  process.exit(1);
}

const n = JSON.parse(readFileSync(file, 'utf8'));
for (const k of ['title', 'body', 'storyTitle', 'storyLines', 'hours']) {
  if (!n[k]) { console.error(`حقلٌ ناقص: ${k}`); process.exit(1); }
}
// الحدودُ تُفحص هنا لا على الخادم: `announce` تقصّ بلا أن تقول، فيخرج نصٌّ
// مبتورٌ إلى الناس ولا شاشةَ تُنبّه.
if ([...n.title].length > 64) { console.error('العنوانُ يتجاوز ٦٤ حرفاً'); process.exit(1); }
if ([...n.body].length > 178) { console.error('المتنُ يتجاوز ١٧٨ حرفاً'); process.exit(1); }

// اقتباسٌ آمنٌ لنصّ SQL: تضعيفُ الفاصلة العليا، ولا شيءَ غيرَه يُمرَّر.
const q = (s) => "'" + String(s).split("'").join("''") + "'";
const arr = (xs) => 'array[' + xs.map(q).join(', ') + ']';

// مفتاحٌ ثابتٌ من اسم الملفّ — uuid من sha1 ليطابق نوعَ العمود.
const h = createHash('sha1').update(basename(file)).digest('hex');
const key = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;

// والحارسُ `not exists` لا `on conflict`: الأخيرُ يشترط قيداً فريداً على
// العمود، وغيابُه يُسقط النداء كلَّه برسالةٍ لا تُقرأ من هنا (سجلُّ Actions
// يُخدَم من تخزينٍ محجوبٍ عن هذه البيئة). فالحارسُ صريحٌ ويعمل في الحالين.
const sql = `
do $$
begin
  if exists (select 1 from public.announcements where client_key = ${q(key)}) then
    raise notice 'أُرسل سابقاً — لا تكرار';
    return;
  end if;

  insert into public.announcements
    (title, body, source, cities, product, station_name, kind, urgency,
     send_at, expires_at, active, client_key)
  values (${q(n.title)}, ${q(n.body)}, 'إدارة المحطة التقنية',
          null, null, null, 'alert', 'urgent',
          now(), now() + interval '${Number(n.hours)} hours', true, ${q(key)});

  insert into public.platform_stories (title, lines, published_at, active, pinned)
  values (${q(n.storyTitle)}, ${arr(n.storyLines)}, now(), true, true);

  raise notice 'أُدرج الخبرُ والحالة';
end $$;

select a.title,
       to_char(a.send_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at,
       a.urgency,
       case when a.sent_at is null then 'ينتظر المِكنسة (دقيقتان)' else 'أُرسل' end as state
  from public.announcements a
 where a.client_key = ${q(key)};
`;

// ── والناتجُ يُكتب في ملخّص الوظيفة ──────────────────────────────────────
//
// سجلُّ Actions يُخدَم من `*.blob.core.windows.net` وهو محجوبٌ عن بيئة العمل،
// فسقوطٌ هنا كان يُقرأ «exit code 1» ولا شيءَ غيره. والملخّصُ يُقرأ من واجهة
// GitHub نفسِها، فيُكتب فيه الخطأُ كاملاً — ومن يُشخّص يرى السبب لا الرقم.
const say = async (text) => {
  console.log(text);
  const f = process.env.GITHUB_STEP_SUMMARY;
  if (f) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(f, text + '\n\n');
  }
};

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: sql }),
});
const out = await res.text();
if (!res.ok) {
  await say(`❌ HTTP ${res.status}\n\n\`\`\`\n${out.slice(0, 1200)}\n\`\`\``);
  process.exit(1);
}
await say(`✅ **${n.title}**\n\n${n.body}\n\n\`\`\`\n${out.slice(0, 800)}\n\`\`\``);
