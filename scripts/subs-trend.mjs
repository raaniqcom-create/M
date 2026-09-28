// حركةُ المشتركين — من Actions، لأنّ بيئةَ العمل محجوبةٌ عن القاعدة.
//
// السؤال: «خلال العشرة أيّام الأخيرة، أو بعد خبر انتهاء الأزمة — كم عددُ
// المشتركين، وهل هنالك مدنٌ انخفض بها؟»
//
// ── وما الذي يُقاس فعلاً ──────────────────────────────────────────────────
//
// الاشتراكُ صفٌّ في `alerts` (عنوانٌ + مدينة + منتج)، والعددُ عناوينُ مميّزة.
// و**لا تاريخَ للحذف**: من ألغى مدينةً يُحذف صفُّه فلا يبقى أثر. فالانخفاضُ
// لا يُقرأ من الجدول نفسِه — يُقرأ بمقارنة قياسين.
//
// فيُطبع هنا ما يُقاس اليوم: الحاضرُ لكلّ مدينة، وعمرُ الأجهزة (متى سُجّلت)،
// والتسجيلاتُ الجديدةُ يوماً بيوم. والمقارنةُ بالأمس تأتي من `subs_daily`
// الذي يلتقط صورةً كلَّ ليلة (هجرة 20261013).
//
// ولا يُطبع عنوانٌ ولا رمزُ دفعٍ ولا رقم: أعدادٌ مجمَّعةٌ فقط.
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
if (!TOKEN || !REF) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF');
  process.exit(1);
}

async function ask(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} :: ${body.slice(0, 400)}`);
  return JSON.parse(body);
}

const lines = [];
const say = (t) => {
  console.log(t);
  lines.push(t);
};
const n = (v) => String(v ?? 0).padStart(7);

const safe = async (label, q, render) => {
  try {
    render(await ask(q));
  } catch (e) {
    say(`${label}: تعذّر — ${e instanceof Error ? e.message : String(e)}`);
  }
};

// ── ١ · أعمدةُ alerts: هل فيها تاريخُ إنشاء أصلاً؟ ────────────────────────
let alertCols = [];
await safe(
  'أعمدة alerts',
  "select column_name c from information_schema.columns where table_schema='public' and table_name='alerts' order by ordinal_position",
  (r) => {
    alertCols = r.map((x) => x.c);
    say('— أعمدة alerts —');
    say('  ' + alertCols.join(', '));
  }
);

// ── ٢ · متى نُشر خبرُ انتهاء الأزمة ───────────────────────────────────────
say('');
say('— أخبارُ المنصّة الأخيرة (لتحديد يوم الخبر) —');
await safe(
  'الأخبار',
  `select to_char(sent_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at,
          left(title, 60) as title,
          case when cities is null then 'الكلّ' else array_to_string(cities, '+') end as who
     from announcements
    where sent_at is not null and sent_at > now() - interval '21 days'
    order by sent_at desc limit 25`,
  (r) => r.forEach((a) => say(`  ${a.at} | ${a.who} | ${a.title}`))
);

// ── ٣ · الحاضر: كم مشتركاً، ولكلّ مدينة ───────────────────────────────────
say('');
await safe(
  'الإجمالي',
  'select count(distinct address)::int people, count(*)::int rows from alerts',
  (r) => say(`— المشتركون الآن: ${r[0].people} شخصاً · ${r[0].rows} صفَّ اشتراك —`)
);

await safe(
  'المدن',
  `select city,
          count(distinct address)::int as people,
          count(distinct address) filter (where channel = 'android')::int as android,
          count(distinct address) filter (where channel = 'ios')::int     as ios,
          count(distinct address) filter (where channel = 'web')::int     as web
     from alerts where city is not null group by city order by people desc`,
  (r) => {
    say('  المدينة                 الكلّ  أندرويد  آيفون  ويب');
    r.forEach((c) =>
      say(`  ${String(c.city).padEnd(20)}${n(c.people)}${n(c.android)}${n(c.ios)}${n(c.web)}`)
    );
  }
);

// ── ٤ · وهل في alerts تاريخٌ يُقرأ منه النموّ؟ ────────────────────────────
if (alertCols.includes('created_at')) {
  say('');
  say('— اشتراكاتٌ جديدة لكلّ مدينة (١٤ يوماً) —');
  await safe(
    'الجديد',
    `select city, count(distinct address)::int as people
       from alerts
      where city is not null and created_at > now() - interval '14 days'
      group by city order by people desc`,
    (r) => (r.length ? r.forEach((c) => say(`  ${String(c.city).padEnd(20)}${n(c.people)}`)) : say('  لا شيء'))
  );
} else {
  say('');
  say('— لا عمودَ تاريخٍ في alerts: النموّ يُقرأ من الأجهزة لا من الاشتراكات —');
}

// ── ٥ · الأجهزة: متى سُجّلت ───────────────────────────────────────────────
say('');
say('— تسجيلُ الأجهزة يوماً بيوم (١٤ يوماً، بتوقيت بغداد) —');
await safe(
  'الأيام',
  `select to_char(created_at at time zone 'Asia/Baghdad', 'MM-DD') as d,
          count(*) filter (where platform = 'android')::int as android,
          count(*) filter (where platform = 'ios')::int     as ios,
          count(*) filter (where platform = 'web')::int     as web,
          count(*)::int as total
     from device_tokens
    where created_at > now() - interval '14 days'
    group by 1 order by 1`,
  (r) => {
    say('  اليوم     أندرويد  آيفون  ويب   المجموع');
    r.forEach((d) => say(`  ${d.d}   ${n(d.android)}${n(d.ios)}${n(d.web)}${n(d.total)}`));
  }
);

say('');
await safe(
  'الأعمار',
  `select case
            when created_at > now() - interval '10 days' then '1 · سُجّل في آخر ١٠ أيام'
            when created_at > now() - interval '30 days' then '2 · بين ١٠ و٣٠ يوماً'
            else                                              '3 · أقدم من شهر'
          end as age, count(*)::int as n
     from device_tokens group by 1 order by 1`,
  (r) => {
    say('— أعمارُ الأجهزة المسجَّلة الآن —');
    r.forEach((a) => say(`  ${n(a.n)} · ${a.age}`));
  }
);

// ── ٦ · والصورُ الليليّة، إن بدأت ─────────────────────────────────────────
say('');
await safe(
  'الصور',
  `select to_char(day, 'MM-DD') as d, sum(people)::int as people, count(*)::int as cities
     from subs_daily group by day order by day desc limit 14`,
  (r) => {
    say('— صورُ subs_daily (المقارنةُ الحقيقيّة تبدأ من هنا) —');
    if (!r.length) return say('  لم تُلتقط صورةٌ بعد.');
    r.forEach((s) => say(`  ${s.d} · ${s.people} مشتركاً في ${s.cities} مدينة`));
  }
);

await safe(
  'الفروق',
  `with d as (select distinct day from subs_daily order by day desc limit 2)
   select a.city,
          a.people as now_people,
          b.people as was_people,
          (a.people - b.people) as diff
     from subs_daily a
     join subs_daily b on b.city = a.city
    where a.day = (select max(day) from d) and b.day = (select min(day) from d)
      and a.day <> b.day
    order by diff asc limit 40`,
  (r) => {
    if (!r.length) return;
    say('');
    say('— الفرقُ بين آخر صورتين (السالبُ انخفاض) —');
    r.forEach((c) => say(`  ${String(c.city).padEnd(20)}${n(c.was_people)} → ${n(c.now_people)}   ${c.diff > 0 ? '+' : ''}${c.diff}`));
  }
);

const out = process.argv[2];
if (out) (await import('node:fs')).writeFileSync(out, lines.join('\n') + '\n');
