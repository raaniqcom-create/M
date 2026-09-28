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
//
// وخبرُ المنصّة وحدَه (`cities is null`): أخبارُ المحطات مئاتٌ في اليوم
// وتُغرق القائمة، وهي ليست ما يُسأل عنه.
say('');
say('— أخبارُ المنصّة كلِّها (بلا مدن) خلال ٣٠ يوماً —');
await safe(
  'أخبار المنصّة',
  `select to_char(sent_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at,
          left(title, 70) as title
     from announcements
    where sent_at is not null and cities is null and sent_at > now() - interval '30 days'
    order by sent_at desc limit 30`,
  (r) => (r.length ? r.forEach((a) => say(`  ${a.at} | ${a.title}`)) : say('  لا شيء'))
);

say('');
say('— وما ذُكرت فيه الأزمةُ أو الانفراج —');
await safe(
  'خبر الأزمة',
  `select to_char(sent_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at,
          left(title, 70) as title, left(body, 120) as body
     from announcements
    where sent_at is not null
      and (title ilike '%أزم%' or body ilike '%أزم%'
           or title ilike '%انفراج%' or body ilike '%انفراج%'
           or title ilike '%انتهاء%' or body ilike '%انتهت%')
    order by sent_at desc limit 10`,
  (r) => (r.length ? r.forEach((a) => say(`  ${a.at} | ${a.title}\n      ${a.body}`)) : say('  لم يُعثر على خبرٍ بهذه الألفاظ'))
);

say('');
say('— والحالاتُ (الستوري) خلال ٣٠ يوماً —');
await safe(
  'الحالات',
  `select to_char(published_at at time zone 'Asia/Baghdad', 'MM-DD HH24:MI') as at, left(title, 70) as title
     from platform_stories where published_at > now() - interval '30 days'
    order by published_at desc limit 15`,
  (r) => (r.length ? r.forEach((a) => say(`  ${a.at} | ${a.title}`)) : say('  لا شيء'))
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

// ── ٤ب · مشتركون جُدد فعلاً (أشخاصٌ لا صفوف) في نوافذَ مختلفة ─────────────
//
// وهذا هو الرقمُ الذي يُطرح منه: صافي التغيّر = الجُدد − المغادرون. فمعرفةُ
// الجُددِ بدقّةٍ تجعل المغادرين قابلين للحساب حين يُعرف الصافي.
say('');
say('— أشخاصٌ اشتركوا لأوّل مرّة (بتاريخ أوّل صفٍّ لهم) —');
await safe(
  'الجدد',
  `with first_seen as (
     select address, min(created_at) as at from alerts group by address
   )
   select '١ · آخر ٣ أيّام'  as w, count(*)::int as n from first_seen where at > now() - interval '3 days'
   union all
   select '٢ · آخر ٦ أيّام',       count(*)::int from first_seen where at > now() - interval '6 days'
   union all
   select '٣ · آخر ١٠ أيّام',      count(*)::int from first_seen where at > now() - interval '10 days'
   union all
   select '٤ · آخر ١٤ يوماً',      count(*)::int from first_seen where at > now() - interval '14 days'
   order by 1`,
  (r) => r.forEach((x) => say(`  ${n(x.n)} · ${x.w}`))
);

// ── ٤ج · أيُّ المدن بردت؟ ─────────────────────────────────────────────────
//
// الانخفاضُ الحقيقيُّ لكلّ مدينة لا يُقرأ قبل صورتين (انظر رأسَ الملفّ).
// وأقربُ ما يُقاس اليوم: **الزخم** — كم اشترك فيها هذا الأسبوعَ مقابل الذي
// قبله. وهو يقول أين يخفت الإقبالُ وأين يثبت، وهو ما يُسأل عنه حقيقةً.
say('');
say('— الزخم: مشتركون جُدد، الأسبوعُ الماضي مقابل الذي قبله —');
await safe(
  'الزخم',
  `with f as (select address, city, min(created_at) as at from alerts where city is not null group by address, city)
   select city,
          count(*) filter (where at > now() - interval '7 days')::int as this_week,
          count(*) filter (where at <= now() - interval '7 days'
                             and at >  now() - interval '14 days')::int as last_week
     from f group by city order by last_week desc`,
  (r) => {
    say('  المدينة              الأسبوعُ الماضي  الذي قبله   التغيّر');
    r.forEach((c) => {
      const d = c.last_week ? Math.round(((c.this_week - c.last_week) / c.last_week) * 100) : null;
      say(
        `  ${String(c.city).padEnd(18)}${n(c.this_week)}${n(c.last_week)}   ` +
          (d === null ? '—' : `${d > 0 ? '+' : ''}${d}٪`)
      );
    });
  }
);

// ── ٤د · تدقيقٌ: أيُّ رقمٍ يعني ماذا، وهل يتّفقان ───────────────────────
//
// «انتهاءُ الأزمة يعني انخفاضَ المشتركين؟ أريد التطبيقَ باقياً في أجهزة
// الناس. وتأكّد هل يوجد خللٌ في الحساب؟»
//
// والرقمان مختلفان وقد يُخلط بينهما:
//   • `device_tokens` = **التطبيقُ على الجهاز**. هذا ما يعنيه السؤال.
//   • `alerts`        = **اشتراكُ تنبيهٍ بمدينة**. من حذف مدنَه كلَّها يخرج
//                        من هذا العدّ وتطبيقُه باقٍ على هاتفه.
//
// فيُقاسان معاً في اللحظة نفسِها، ويُقاس الفرقُ بينهما: كم جهازاً فيه
// التطبيقُ بلا اشتراك، وكم اشتراكاً بلا جهاز (وهذا الثاني يجب أن يكون صفراً
// أو قريباً منه — وإلّا ففي الحذف تسريب).
say('');
say('— تدقيق: التطبيقُ على الجهاز ≠ الاشتراكُ بالتنبيهات —');
await safe(
  'التدقيق',
  `select
     (select count(*)::int from device_tokens)                                as devices,
     (select count(*)::int from device_tokens where platform = 'android')     as d_android,
     (select count(*)::int from device_tokens where platform = 'ios')         as d_ios,
     (select count(*)::int from device_tokens where platform = 'web')         as d_web,
     (select count(distinct address)::int from alerts)                        as subs,
     (select count(distinct address)::int from alerts where city is not null) as subs_city,
     (select count(*)::int from device_tokens d
       where not exists (select 1 from alerts a where a.address = d.token))   as app_no_sub,
     (select count(distinct a.address)::int from alerts a
       where not exists (select 1 from device_tokens d where d.token = a.address)) as sub_no_app`,
  (r) => {
    const x = r[0];
    say(`  التطبيقُ على الجهاز (device_tokens): ${x.devices}`);
    say(`      أندرويد ${x.d_android} · آيفون ${x.d_ios} · ويب ${x.d_web}`);
    say(`  المشتركون بالتنبيهات (alerts):       ${x.subs}`);
    say(`      منهم مشتركٌ بمدينةٍ على الأقل:    ${x.subs_city}`);
    say(`  أجهزةٌ فيها التطبيقُ بلا أيّ اشتراك:  ${x.app_no_sub}`);
    say(`  اشتراكاتٌ بلا جهازٍ مسجَّل (يجب ≈٠):  ${x.sub_no_app}`);
  }
);

// والشذوذان يُفسَّران لا يُتركان: رقمٌ لا يُفهم في تقريرٍ يُبنى عليه قرارٌ
// أسوأُ من لا رقم.
say('');
say('— تفصيلُ «اشتراكٌ بلا جهاز» حسب القناة —');
await safe(
  'بلا جهاز',
  `select coalesce(a.channel, '—') as ch, count(distinct a.address)::int as n
     from alerts a
    where not exists (select 1 from device_tokens d where d.token = a.address)
    group by 1 order by n desc`,
  (r) => (r.length ? r.forEach((c) => say(`  ${n(c.n)} · ${c.ch}`)) : say('  لا شيء'))
);

say('');
say('— وتفصيلُ «تطبيقٌ بلا اشتراك» حسب المنصّة والعمر —');
await safe(
  'بلا اشتراك',
  `select coalesce(d.platform, '—') as p,
          count(*) filter (where d.created_at > now() - interval '10 days')::int as fresh,
          count(*) filter (where d.created_at <= now() - interval '10 days')::int as older,
          count(*)::int as total
     from device_tokens d
    where not exists (select 1 from alerts a where a.address = d.token)
    group by 1 order by total desc`,
  (r) => {
    say('  المنصّة        آخر ١٠ أيّام   أقدم   المجموع');
    r.forEach((x) => say(`  ${String(x.p).padEnd(12)}${n(x.fresh)}${n(x.older)}${n(x.total)}`));
  }
);

say('');
say('— وقنواتٌ أخرى لا تدخل العددين أعلاه —');
await safe(
  'القنوات',
  `select 'بوت تيليجرام' as ch, count(*)::int as n from telegram_users
   union all select 'بوت واتساب', count(*)::int from whatsapp_users
   union all select 'رسائل SMS', count(*)::int from subscribers where unsubscribed_at is null`,
  (r) => r.forEach((c) => say(`  ${n(c.n)} · ${c.ch}`))
);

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
    // ومجموعُ المدن ليس عددَ الأشخاص: الشخصُ الواحدُ يتابع مدينتين في
    // المتوسّط، فيُعدّ في كلٍّ منهما. والعددُ الحقيقيُّ مطبوعٌ أعلاه.
    r.forEach((s) => say(`  ${s.d} · مجموعُ الحضور في المدن ${s.people} · ${s.cities} مدينة`));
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
