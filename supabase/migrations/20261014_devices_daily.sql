-- ═══ والأجهزةُ تُصوَّر معها ════════════════════════════════════════════════
--
-- «أريد التطبيقَ باقياً في أجهزة الناس» — صاحبُ المنصّة، ٢٨ أيلول.
--
-- وهذا **رقمٌ آخر** غيرُ الذي كان يُصوَّر أمس. `subs_daily` تعدّ من اشترك
-- بتنبيهٍ في مدينة؛ ومن حذف مدنَه كلَّها يخرج منها **وتطبيقُه باقٍ على
-- هاتفه**. فالسؤالُ المطروحُ لا يُجيبه ذلك الجدول.
--
-- والرقمُ الذي يُجيبه `device_tokens`: صفٌّ لكلّ جهازٍ فُتح فيه التطبيقُ
-- وسجّل رمزَ إشعاراته. ويُحذف الصفُّ في موضعٍ واحدٍ فقط: حين يردّ مزوّدُ
-- الإشعارات 404/410 عند إرسالٍ فعليّ — أي حين يُحذف التطبيقُ من الجهاز
-- (announce/index.ts:362، notify/index.ts:399).
--
-- **وهذا يعني أنّ العددَ متأخّرٌ لا لحظيّ:** من حذف التطبيقَ اليوم يبقى صفُّه
-- حتى أوّلِ إشعارٍ يُرسَل إليه. فالنزولُ يظهر دفعةً بعد كلّ بثٍّ واسع، لا
-- يوماً بيوم. ومن يقرأ الصورةَ يجب أن يعرف هذا وإلّا قرأ موجةَ التنظيف
-- هجرةَ ناس.
--
-- ولا يُحذف الصفُّ عند إلغاء الاشتراك بمدينة، ولا عند إطفاء الإشعارات من
-- إعدادات الهاتف بلا حذفِ التطبيق.
begin;

create table if not exists public.devices_daily (
  day      date not null,
  platform text not null,
  n        integer not null,
  taken_at timestamptz not null default now(),
  primary key (day, platform)
);

comment on table public.devices_daily is
  'صورةٌ ليليّةٌ لعدد الأجهزة التي عليها التطبيق. يُحذف الصفُّ عند 404/410 من المزوّد — أي عند حذف التطبيق، ومتأخّراً إلى أوّل إشعار.';

alter table public.devices_daily enable row level security;

-- والدالّةُ تُعاد كتابتُها كاملةً لا تُحرَّر هجرتُها القديمة: `apply-migrations`
-- يتخطّى ما سُجّل، فتحريرُ هجرةٍ مسجَّلةٍ لا يفعل شيئاً.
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
  on conflict (day, city) do update
     set people = excluded.people,
         android = excluded.android,
         ios = excluded.ios,
         web = excluded.web,
         taken_at = now();
  get diagnostics v_n = row_count;

  -- والأجهزةُ معها، في اللحظة نفسِها — فالرقمان يُقارنان بلا فجوةِ وقت.
  -- و'__people__' ليست منصّةً بل العددُ الكلّيُّ للأشخاص المشتركين: يُخزَّن
  -- هنا ليُقرأ في صفٍّ واحدٍ مع الأجهزة، فلا يُجمع مجموعُ المدن ويُظنَّ ناساً
  -- (الشخصُ يتابع مدينتين في المتوسّط، فمجموعُ المدن ضِعفُ الحقيقة تقريباً).
  insert into public.devices_daily (day, platform, n)
  select v_day, coalesce(d.platform, '—'), count(*)::int
    from public.device_tokens d
   group by coalesce(d.platform, '—')
  union all
  select v_day, '__people__', (select count(distinct address)::int from public.alerts)
  on conflict (day, platform) do update
     set n = excluded.n, taken_at = now();

  return v_n;
end;
$$;

comment on function public.snapshot_subs() is
  'صورةُ اليوم: المشتركون لكلّ مدينة (subs_daily)، والأجهزةُ لكلّ منصّة مع العدد الكلّيّ للأشخاص (devices_daily).';

revoke all on function public.snapshot_subs() from public, anon, authenticated;

-- وصورةُ اليوم تُلتقط الآن بالشكل الجديد.
select public.snapshot_subs();

do $$
begin
  assert (select count(*) from public.devices_daily
           where day = (now() at time zone 'Asia/Baghdad')::date) > 0,
    'لم تُلتقط صورةُ الأجهزة';
end $$;

commit;
