-- أرقامُ المنصّة للصفحة التعريفيّة — مجمَّعةٌ، وتُقرأ بلا حساب.
--
-- ── لماذا ────────────────────────────────────────────────────────────────
--
-- «يدخل على صفحةٍ تعريفيّةٍ بالمنصّة وعددِ الزائرين والمستخدمين الحاليّين»
-- — صاحبُ المنصّة. وعدّادا الزيارات والمتصلين موجودان (`site_stats`
-- والحضورُ الحيّ)، وينقص ما يُقنع: كم محطةً، وكم مشتركاً، وكم مدينة.
--
-- والرقمُ الذي يُقنع صاحبَ محطةٍ أو معلِناً هو الحقيقيُّ لا المكتوبُ في
-- الشِّفرة: عددٌ ثابتٌ في مكوّنٍ يشيخ في أسبوعٍ ويصير كذبةً لا يعلم بها أحد.
--
-- ── وما يخرج ─────────────────────────────────────────────────────────────
--
-- أربعةُ أعدادٍ مجمَّعة. لا اسمَ، ولا هاتفَ، ولا صفّاً — كما `watchers_*`.
-- والمحطاتُ المعتمدةُ وحدَها، وهي معروضةٌ في الصفحة الرئيسة لكلّ زائرٍ أصلاً.
--
-- و`security definer` لأنّ `alerts` لا تمنح `select` لأحد. والمنحُ لـ`anon`
-- لأنّ الصفحةَ التعريفيّةَ للزائر قبل كلّ شيء — وهي أوّلُ ما يُفتح.

begin;

create or replace function public.platform_stats()
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object(
    -- المحطاتُ المعتمدةُ غيرُ التجريبيّة — ما يراه الزائرُ في القائمة.
    'stations', (
      select count(*)::int from stations
       where status = 'approved' and coalesce(is_demo, false) = false
    ),
    -- رؤوسٌ لا اشتراكات: الشخصُ الواحد له صفٌّ لكلّ (مدينة، منتج).
    'subscribers', (select count(distinct address)::int from alerts),
    -- المدنُ التي فيها محطةٌ معتمدةٌ فعلاً — لا قائمةُ المدن المكتوبة.
    'cities', (
      select count(distinct city)::int from stations
       where status = 'approved' and coalesce(is_demo, false) = false and city is not null
    ),
    'washes', (select count(*)::int from car_washes where status = 'approved')
  );
$$;

comment on function public.platform_stats() is
  'أرقامُ المنصّة المجمَّعة للصفحة التعريفيّة: محطاتٌ معتمدة، ومشتركون (رؤوس)، ومدنٌ مخدومة، ومغاسل. تُقرأ بلا حساب.';

revoke all on function public.platform_stats() from public;
grant execute on function public.platform_stats() to anon, authenticated;

commit;
