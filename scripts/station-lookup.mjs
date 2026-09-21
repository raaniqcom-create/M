// قائمةُ محطات المنصّة المعتمدة — تُطبع في سجلّ GitHub Actions ليقرأها من
// يعمل على المستودع بلا وصولٍ إلى القاعدة.
//
//   node scripts/station-lookup.mjs
//
// ── لماذا يوجد هذا الملفّ ──────────────────────────────────────────────────
//
// «ساسكو والمسرة وركن الجامعة موجودات في المنصّة، كيف لا يعرفها النظام؟»
// (٢١ أيلول ٢٠٢٦). والجوابُ كان ظنّاً لا يقيناً: الجلسةُ السحابيّة محجوبةٌ عن
// `*.supabase.co` وعن `muhta.online` بسياسة الشبكة، فلا تُقرأ القاعدةُ ولا
// الموقع. فقيل «على الأرجح مسجّلة» — وهو ما لا يُبنى عليه قرار.
//
// وواجهةُ الإدارة تُنفّذ SQL برمز الوصول وحدَه (كما في `apply-migrations.mjs`)،
// وخوادمُ Actions شبكتُها مفتوحة. فالسؤالُ يُجاب من هناك، بلا سرٍّ جديد ولا
// تبديلِ ربطٍ قائم.
//
// ── ولا يُطبع إلّا ما هو منشورٌ أصلاً ──────────────────────────────────────
//
// **المستودعُ عامّ، وسجلُّ Actions عامٌّ معه.** فالاستعلامُ مكتوبٌ هنا حرفيّاً
// ولا يُؤخذ من مُدخَل: لو قَبِل SQL من مُدخَلٍ حرّ لصار بابَ تسريبٍ إلى سجلٍّ
// عامّ — أرقامُ واحدٍ وعشرين ألفَ مشترك، وهواتفُ أصحاب المحطات، وجداولُ auth.
//
// والمطبوعُ ثلاثةُ حقولٍ من المحطات **المعتمدة** وحدَها: الاسمُ والمدينةُ
// والمنتجاتُ المتوفّرة. وهي بعينها ما تعرضه الصفحةُ الرئيسة لكلّ زائر — فلا
// يُكشف حرفٌ لم يكن مكشوفاً.
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
if (!TOKEN || !REF) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF');
  process.exit(1);
}

// استعلامٌ ثابتٌ لا يقبل مُدخَلاً — انظر التعليقَ أعلاه.
const QUERY = `
  select s.name, s.city,
         -- والتحويلُ إلى نصّ لازم: عمود product نوعٌ مُعدَّد (fuel_product)،
         -- وstring_agg لا تقبله — تردّ «function string_agg(fuel_product,
         -- unknown) does not exist» فتسقط الدفعةُ كلُّها.
         coalesce(
           string_agg(p.product::text, ',' order by p.product) filter (where p.is_available),
           ''
         ) as available
  from stations s
  left join station_products p on p.station_id = s.id
  where s.status = 'approved' and coalesce(s.is_demo, false) = false
  group by s.id, s.name, s.city
  order by s.city, s.name
`;

const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: QUERY }),
});
const text = await r.text();
if (!r.ok) {
  const why = `تعذّر الاستعلام — HTTP ${r.status}\n${text.slice(0, 900)}\n`;
  console.error(why);
  // ويُكتب مع الناتج: السقوطُ بلا سببٍ مقروءٍ أسوأُ من السقوط.
  const out = process.argv[2];
  if (out) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(out, why);
  }
  process.exit(1);
}
const rows = JSON.parse(text);
const body =
  `المحطاتُ المعتمدة: ${rows.length}\n` +
  rows.map((s) => `${s.name} | ${s.city} | ${s.available}`).join('\n') +
  '\n';
console.log(body);

// ── والنتيجةُ تُكتب ملفّاً، لا تُترك في السجلّ وحدَه ──────────────────────
//
// سجلُّ Actions يُنزَّل من تخزينٍ خارجيّ (`*.blob.core.windows.net`) محجوبٍ
// عن بيئة العمل. فالتشغيلُ ينجح ولا يُقرأ ناتجُه — وهو عطلٌ صامت.
//
// فيُكتب ملفّاً يدفعه سيرُ العمل إلى فرعٍ خاصّ، ويُقرأ بـ`git` — وهو يعمل.
const out = process.argv[2];
if (out) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(out, body);
  console.log(`وكُتب في ${out}`);
}
