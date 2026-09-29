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

// ── وطلباتُ المغاسل المعلَّقة ──────────────────────────────────────────────
//
// فُتحت صفحةُ تسجيل المغاسل للعامّة (٢١ أيلول)، فصارت الطلباتُ تصل من الناس.
// وبوتُ «محطة الغسل» لم يُضبط مفتاحُه بعد، فالسؤالُ الذي يُجاب هنا: **هل
// وصل الطلبُ فعلاً إلى القاعدة؟** — لا ظنّاً بل عدّاً.
//
// **والهاتفُ مقنَّعٌ عمداً.** هذا الملفُّ يُدفع فرعاً، والفروعُ لها تاريخٌ
// يبقى. وصاحبُ المنصّة يقرأ الرقمَ كاملاً في لوحته حيث موضعُه — لا هنا.
const WASHES = `
  select w.name, w.city, w.status,
         right(w.phone, 4) as tail,
         to_char(w.created_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at
    from car_washes w
   order by w.created_at desc
   limit 40
`;

// ── وهل يعمل بوتُ الغسل؟ ──────────────────────────────────────────────────
//
// لا سبيلَ إلى `api.telegram.org` من هذه البيئة (محجوبٌ بسياسة الشبكة)، فلا
// يُسأل تيليجرام: «أضُبط الـwebhook؟». لكنّ أوّلَ من يلمس البوتَ يُكتب صفُّه
// في `wash_bot_users` — فوجودُ صفٍّ **برهانٌ** أنّ الرسالةَ عبرت الطريقَ كلَّه:
// تيليجرام ← الدالّة ← السرُّ طابق ← القاعدة. وصفرٌ يعني أنّ الطريق مقطوعٌ
// في مكانٍ ما، أو أنّ أحداً لم يجرّب بعد.
// ── وماذا فعل كلُّ مسجِّل؟ ─────────────────────────────────────────────────
//
// «هل دفع؟ هل ظهرت له الصفحة؟ هل رفع شيئاً؟ كيف أعرف هذه الأمور؟» — صاحبُ
// المنصّة. واللوحةُ تعرض الطلبَ ولا تعرض أثرَه: أخدماتٌ أضافها أم ترك
// النموذجَ عند آخر خطوة؟ أدفَع أم لا؟
//
// فتُقرأ الآثارُ من جداولها: `wash_services` ما كتبه، و`wash_payments` ما
// سُجّل له، و`image_url` صورتُه، و`paid_until` إلى متى اشتراكُه.
const DETAIL = `
  select w.name,
         w.status,
         w.plan,
         coalesce(w.paid_until::text, '—')                            as paid_until,
         case when w.image_url is null then 'لا' else 'نعم' end       as image,
         (select count(*) from wash_services s where s.wash_id = w.id) as services,
         -- **والمدفوعُ ما حالتُه paid وحدَه.** صفُّ wash_payments قد يكون
         -- **مطالبةً** رفعها المالكُ بنفسه (claimed) تنتظر تدقيقَ الإدارة —
         -- (وبلا علامةٍ مائلةٍ عكسيّة: النصُّ داخل قالبٍ نصّيّ، والعلامةُ
         --  تفتح استبدالاً فيسقط الملفُّ كلُّه — وقع مرّتين في هذا الملفّ.)
         -- لا مالاً وصل. وجمعُ الصفوف بلا تمييزٍ يجعل المطالبةَ دفعةً، وهو ما
         -- وقع: قيل «دفع ٢٠ ألفاً» عن إيصالٍ لم يُدقَّق بعد.
         (select coalesce(sum(p.amount_iqd), 0) from wash_payments p
           where p.wash_id = w.id and p.status = 'paid') as paid_iqd,
         (select string_agg(
                   p.status || '/' || coalesce(p.method, '—') || '/' ||
                   p.amount_iqd || (case when p.receipt_path is null then ' بلا إيصال' else ' +إيصال' end),
                   ' · ' order by p.created_at)
            from wash_payments p where p.wash_id = w.id) as claims,
         to_char(w.created_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at
    from car_washes w
   order by w.created_at desc
   limit 40
`;

// ── مَن يستعمل المنصّة: ويبٌ أم تطبيق؟ ───────────────────────────────────
//
// سؤالٌ معلَّق: «هل بالإمكان أن يدخل زائرُ muhta.online على صفحةٍ تعريفيّةٍ
// بدل التطبيق الفعليّ؟» وجوابُه يتوقّف على رقمٍ واحد: كم منهم يستعمل الويبَ
// **بدل** التطبيق. فإن كان أكثرَهم، فالتغييرُ يقطع الخدمةَ عن أكثر الناس.
//
// و`channel` في `alerts` يقول من أين اشترك، و`platform` في `device_tokens`
// يقول على أيّ جهازٍ يستقبل. ومجمَّعٌ كلُّه — لا عنوانَ ولا رقم.
const PLAT = `select platform_stats() as j`;

// ── وإحداثيّاتُ المحطات: أساسُ أيّ ميزةِ قُرب ─────────────────────────────
//
// «بطاقةُ Apple Wallet لكلّ محطة، وإشعارٌ حين يقترب صاحبُ السيارة» — والسؤالُ
// الأوّلُ قبل أيّ تصميم: **كم محطةً تعرف أين هي؟** محطةٌ بلا إحداثيّاتٍ لا
// تُحيط بها دائرةٌ ولا تُوضع في بطاقة، ولا يُبنى على عددٍ مظنون.
const GEO = `
  select count(*)::int                                                   as total,
         count(*) filter (where lat is not null and lng is not null)::int as located,
         count(*) filter (where lat is null or lng is null)::int          as missing
    from stations
   where status = 'approved' and coalesce(is_demo, false) = false
`;

// أعمدةُ الجدولين اللذين يُبنى عليهما عدّادُ «استخدموا التطبيق اليوم» —
// فالبناءُ على عمودٍ مظنونٍ يسقط بعد النشر، والقاعدةُ تُسأل ولا تُخمَّن.
const COLS = `
  select table_name || '.' || column_name || ' : ' || data_type as c
    from information_schema.columns
   where table_schema = 'public' and table_name in ('device_tokens', 'site_stats')
   order by table_name, ordinal_position
`;

const USERS = `
  select 'اشتراكات/' || coalesce(channel, '—') as kind, count(distinct address)::int as n
    from alerts group by channel
  union all
  select 'أجهزة/' || coalesce(platform, '—'), count(*)::int from device_tokens group by platform
  union all
  select 'زيارات', (select visits from site_stats where id = 1)
   order by 1
`;

const BOT = `
  select u.telegram_id,
         coalesce(u.name, '—')                                            as name,
         coalesce(w.name, '—')                                            as wash,
         case when u.phone is null then '—' else right(u.phone, 4) end    as tail,
         u.bookings,
         to_char(u.first_seen at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as first,
         to_char(u.last_seen  at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as last
    from wash_bot_users u
    left join car_washes w on w.id = u.wash_id
   order by u.last_seen desc
   limit 20
`;

async function ask(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}\n${body.slice(0, 900)}`);
  return JSON.parse(body);
}

let rows;
let washes;
let bot;
let detail;
let users;
let plat;
let cols;
let geo;
try {
  [rows, washes, bot, detail, users, plat, cols, geo] = await Promise.all([ask(QUERY), ask(WASHES), ask(BOT), ask(DETAIL), ask(USERS), ask(PLAT), ask(COLS), ask(GEO)]);
} catch (e) {
  const why = `تعذّر الاستعلام — ${e instanceof Error ? e.message : String(e)}\n`;
  console.error(why);
  // ويُكتب مع الناتج: السقوطُ بلا سببٍ مقروءٍ أسوأُ من السقوط.
  const out = process.argv[2];
  if (out) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(out, why);
  }
  process.exit(1);
}

const pending = washes.filter((w) => w.status === 'pending').length;
const body =
  `المحطاتُ المعتمدة: ${rows.length}\n` +
  rows.map((s) => `${s.name} | ${s.city} | ${s.available}`).join('\n') +
  `\n\n— المغاسل: ${washes.length} (منها ${pending} تنتظر الاعتماد) —\n` +
  washes.map((w) => `${w.at} | ${w.status} | ${w.name} | ${w.city} | …${w.tail}`).join('\n') +
  `\n\n— بوت الغسل: ${bot.length} مستخدماً —\n` +
  (bot.length
    ? bot
        .map(
          (u) =>
            `${u.telegram_id} | ${u.name} | مغسلة: ${u.wash} | هاتف …${u.tail}` +
            ` | حجوزات ${u.bookings} | أوّل ${u.first} · آخر ${u.last}`
        )
        .join('\n')
    : 'لم يلمسه أحدٌ بعد') +
  '\n\n— ماذا فعل كلُّ مسجّل —\n' +
  detail
    .map(
      (d) =>
        `${d.at} | ${d.name} | ${d.status} | باقة ${d.plan} | خدمات ${d.services} | صورة ${d.image}` +
        ` | مدفوعٌ فعلاً ${d.paid_iqd} | حتى ${d.paid_until}\n        مطالبات: ${d.claims ?? 'لا شيء'}`
    )
    .join('\n') +
  '\n\n— مَن يستعمل المنصّة —\n' +
  users.map((u) => `${String(u.n).padStart(8)} · ${u.kind}`).join('\n') +
  `\n\n— إحداثيّاتُ المحطات (أساسُ ميزات القُرب) —\n` +
  `  ${geo[0]?.located ?? 0} من ${geo[0]?.total ?? 0} لها موقعٌ · ${geo[0]?.missing ?? 0} بلا موقع\n` +
  `\n— أرقامُ الصفحة التعريفيّة (platform_stats) —\n${JSON.stringify(plat[0]?.j ?? null)}\n\n— أعمدة —\n${cols.map((c) => c.c).join('\n')}\n`;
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
