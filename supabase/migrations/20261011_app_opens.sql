-- «استخدموا التطبيق اليوم» — عدّادٌ يوميٌّ للتطبيق وحدَه.
--
-- ── لماذا جدولٌ جديد ─────────────────────────────────────────────────────
--
-- «بدل متصل الآن في الموقع: استخدموا التطبيق اليوم» — صاحبُ المنصّة.
--
-- و«المتصلون الآن» عددُ نوافذِ الويب المفتوحةِ هذه اللحظة. وقد صار الموقعُ
-- صفحةً تعريفيّةً لا يجلس فيها أحد، فالرقمُ يقف عند واحدٍ أبداً — ورقمٌ
-- يقول «١» في صفحةٍ تُقنع بأنّ للمنصّة ناساً يعمل ضدّ نفسه.
--
-- ولا مصدرَ للعدد المطلوب: `device_tokens` ليس فيها عمودُ آخرِ ظهور (سُئلت
-- القاعدةُ، وأعمدتُها: token, platform, station_id, created_at, is_admin,
-- keys, user_id)، و`site_stats` مجموعٌ جارٍ بلا تاريخ. فالعدّادُ يُبنى.
--
-- ── وما يُعدّ ────────────────────────────────────────────────────────────
--
-- فتحةٌ واحدةٌ لكلّ جهازٍ في اليوم، لا كلُّ فتحة: الحارسُ في المتصفّح
-- (`useSiteStats`) يكتب يومَ بغداد في التخزين المحلّيّ فلا يعيد العدّ. فالرقمُ
-- يُقرأ «كم جهازاً فتح التطبيقَ اليوم» لا «كم مرّةً فُتح» — وهو ما تقوله
-- الجملةُ للقارئ.
--
-- والتطبيقُ وحدَه: `useNativeApp` تحرس النداء. وزوّارُ الصفحة التعريفيّة لا
-- يدخلون هذا العدّاد، وإلّا عدّت الصفحةُ نفسَها وقالت إنّهم مستعملو تطبيق.
--
-- واليومُ بتوقيت بغداد لا UTC: الرقمُ يُقرأ في الأنبار، ولو حُسب بـUTC
-- لانقلب الساعةَ التاسعةَ مساءً — فيرى الناسُ العدّادَ يعود إلى الصفر وهم
-- في أوّل سهرتهم.

begin;

create table if not exists public.app_opens (
  day date primary key,
  n   integer not null default 0
);
alter table public.app_opens enable row level security;
-- لا سياسةَ ولا منح: الدالّتان أدناه (security definer) وحدَهما تكتبان وتقرآن.
comment on table public.app_opens is 'أجهزةٌ فتحت التطبيقَ في هذا اليوم (بتوقيت بغداد) — واحدةٌ لكلّ جهاز.';

create or replace function public.bump_app_open()
returns integer
language sql
security definer
set search_path = public
as $$
  insert into app_opens (day, n)
       values ((now() at time zone 'Asia/Baghdad')::date, 1)
  on conflict (day) do update set n = app_opens.n + 1
    returning n;
$$;

revoke all on function public.bump_app_open() from public;
grant execute on function public.bump_app_open() to anon, authenticated;

-- ── وتُضاف إلى أرقام الصفحة ──────────────────────────────────────────────
--
-- نسخةُ 20261010 حرفاً ومعها مفتاحٌ واحد. و`create or replace` لا تكفي وحدَها
-- في ملفٍّ منفصل: `apply-migrations` يتخطّى ما سُجّل، فتحريرُ الهجرة القديمة
-- لا يفعل شيئاً — مكتوبٌ في رأس 20260909g.
create or replace function public.platform_stats()
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object(
    'stations', (
      select count(*)::int from stations
       where status = 'approved' and coalesce(is_demo, false) = false
    ),
    'subscribers', (select count(distinct address)::int from alerts),
    'cities', (
      select count(distinct city)::int from stations
       where status = 'approved' and coalesce(is_demo, false) = false and city is not null
    ),
    'washes', (select count(*)::int from car_washes where status = 'approved'),
    -- وصفرٌ لا null حين لا يُفتح بعد: الواجهةُ تُخفي الصفرَ، وnull يُقرأ عطلاً.
    'appsToday', (
      select coalesce((select n from app_opens where day = (now() at time zone 'Asia/Baghdad')::date), 0)
    )
  );
$$;

comment on function public.platform_stats() is
  'أرقامُ المنصّة المجمَّعة للصفحة التعريفيّة: محطاتٌ ومشتركون ومدنٌ ومغاسل، وأجهزةٌ فتحت التطبيقَ اليوم. تُقرأ بلا حساب.';

revoke all on function public.platform_stats() from public;
grant execute on function public.platform_stats() to anon, authenticated;

commit;
