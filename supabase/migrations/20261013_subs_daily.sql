-- ═══ صورةٌ ليليّةٌ للاشتراكات ══════════════════════════════════════════════
--
-- «كم عددُ المشتركين، وهل هنالك مدنٌ انخفض بها؟» — صاحبُ المنصّة، ٢٨ أيلول.
--
-- ── ولماذا لم يكن الجوابُ موجوداً ─────────────────────────────────────────
--
-- الاشتراكُ صفٌّ في `alerts`، وإلغاؤه **حذفُ** الصفّ. وأكثرُ من ذلك: الدالّتان
-- `announce` و`notify` تحذفان الصفَّ والرمزَ معاً حين يردّ المزوّدُ 404/410 —
-- أي حين يُحذف التطبيقُ من الهاتف. فكلُّ نقصٍ في العدد لا أثرَ له في القاعدة:
-- لا صفَّ محذوفٌ يُعدّ، ولا تاريخَ حذفٍ يُقرأ.
--
-- فالسؤالُ «هل انخفضت مدينةٌ؟» **لا يُجاب من الحاضر إطلاقاً**، مهما بلغ ذكاءُ
-- الاستعلام. يُجاب بمقارنة قياسين — ولم يكن يُقاس شيء.
--
-- ── فيُقاس، كلَّ ليلة ─────────────────────────────────────────────────────
--
-- صفٌّ لكلّ (يوم، مدينة): كم شخصاً مشتركٌ فيها، موزّعاً على القنوات. وهو
-- تجميعٌ محضٌ — لا عنوانَ ولا رمزَ دفعٍ ولا هاتف، فلا يُسرَّب بتسرّبه شيء.
--
-- والوقتُ ٠٠:٢٠ بتوقيت بغداد (٢١:٢٠ UTC): بعد أن يهدأ الليلُ وقبل أن يبدأ
-- النهار، فالصورةُ تمثّل يوماً كاملاً لا نصفَه.
--
-- ولا يُبنى على `alerts.created_at` — وقد لا يكون موجوداً أصلاً، وحتى لو كان
-- فهو يقول من دخل ولا يقول من خرج. والصورةُ تقول الاثنين بطرحٍ واحد.
begin;

create table if not exists public.subs_daily (
  day     date not null,
  city    text not null,
  people  integer not null,
  android integer not null default 0,
  ios     integer not null default 0,
  web     integer not null default 0,
  taken_at timestamptz not null default now(),
  primary key (day, city)
);

comment on table public.subs_daily is
  'صورةٌ ليليّةٌ لعدد المشتركين في كلّ مدينة. الحذفُ لا يُؤرَّخ في alerts، فالانخفاضُ لا يُعرف إلّا بمقارنة صورتين.';

-- دورُ الخدمة وحدَه: لا سياسةَ للمتصفّح ولا للمجهول.
alter table public.subs_daily enable row level security;

create or replace function public.snapshot_subs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Asia/Baghdad')::date;
  v_n   integer;
begin
  insert into public.subs_daily (day, city, people, android, ios, web)
  select v_day,
         a.city,
         count(distinct a.address)::int,
         count(distinct a.address) filter (where a.channel = 'android')::int,
         count(distinct a.address) filter (where a.channel = 'ios')::int,
         count(distinct a.address) filter (where a.channel = 'web')::int
    from public.alerts a
   where a.city is not null
   group by a.city
  -- تشغيلٌ ثانٍ في اليوم نفسِه يُحدِّث ولا يسقط: الصورةُ الأحدثُ أصدق.
  on conflict (day, city) do update
     set people = excluded.people,
         android = excluded.android,
         ios = excluded.ios,
         web = excluded.web,
         taken_at = now();
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

comment on function public.snapshot_subs() is
  'تلتقط صورةَ اليوم لكلّ مدينة (بتوقيت بغداد). تُعاد في اليوم نفسِه فتُحدِّث.';

revoke all on function public.snapshot_subs() from public, anon, authenticated;

-- ── الكرون ────────────────────────────────────────────────────────────────
--
-- دالّةُ قاعدةٍ محضة، فلا حاجةَ إلى دالّةِ حافّةٍ ولا إلى سرّ: `cron.schedule`
-- ينادي SQL مباشرةً. (وهذا أبسطُ من نمط 20260912 الذي ينسخ نداءَ HTTP من
-- وظيفةٍ قائمة — ذاك لزمَه لأنّ عملَه كان في دالّةٍ طرفيّة، وهذا عملُه هنا.)
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'snapshot-subs';
  perform cron.schedule('snapshot-subs', '20 21 * * *', 'select public.snapshot_subs()');
-- و`others` لا تكاسلاً: الشيءُ الوحيدُ الذي يسقط هنا هو غيابُ pg_cron،
-- وشكلُ سقوطه يختلف (اسمُ مخطَّطٍ مجهول، أو جدولٌ مجهول، أو دالّة). والقاعدةُ
-- الحيّةُ فيها pg_cron أصلاً — وظائفُ `notify-favorites` و`publish-scheduled`
-- تعمل به. فهذا مِقبضٌ للفحص المحلّيّ لا لإخفاء عطلٍ في الإنتاج.
exception when others then
  raise notice 'snapshot-subs: تعذّرت الجدولة (%) — تُلتقط الصورةُ يدويّاً', sqlerrm;
end $$;

-- وصورةُ اليوم تُلتقط الآن، فلا يُنتظر الليلُ ليبدأ القياس. ومن الغد يصير
-- الفرقُ مقروءاً.
select public.snapshot_subs();

commit;
