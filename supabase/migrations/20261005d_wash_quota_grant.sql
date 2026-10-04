-- ═══ وصلاحيّةُ النداء تُعاد لـ`wash_over_quota` ════════════════════════════
--
-- **تصحيحٌ لتصحيحي.** في 20261005b كتبتُ أنّ المنظورَ «يناديها بصلاحيّة مالكه
-- فلا يحتاج منحاً»، وسحبتُ النداءَ من `anon`. وذلك **خطأ**، وقد سقط الدليلُ
-- مرّةً ثانية:
--
--   401 · 42501 · permission denied for function wash_over_quota
--
-- ── والقاعدةُ التي أخطأتُ فيها ──────────────────────────────────────────
--
-- `security_invoker = false` يُبدِّل المالكَ بالطالب **في فحص صلاحيّات
-- الجداول التي يشير إليها المنظور** — لا في فحص صلاحيّة تنفيذ الدوالّ.
-- فـ`EXECUTE` يُفحص على المستخدم الحاليّ وقتَ التنفيذ، وهو `anon` ولو كان
-- النداءُ من داخل منظورٍ يملكه غيرُه.
--
-- فيُعاد المنحُ لها وحدَها:
--
--   `wash_over_quota`   تردّ **منطقيّةً** — «أبلغت سقفَها؟» — وهو بعينه ما
--                        يُعلنه عمودُ `listed` في المنظور لكلّ قارئ. فلا جديد.
--   `wash_month_bookings` تبقى مسحوبة: تردّ **عدداً** — «كم حجزاً هذا الشهر؟»
--                        — وهو خبرُ تجارةٍ لا يخصّ زائراً. وتُنادى من داخل
--                        `wash_over_quota` وهي `security definer`، فالفحصُ
--                        هناك على مالكها لا على الطالب.
begin;

grant execute on function public.wash_over_quota(public.car_washes) to anon, authenticated;

comment on function public.wash_over_quota(public.car_washes) is
  'أبلغت المغسلةُ سقفَ باقتها الشهريّ؟ ممنوحةٌ لـanon: المنظورُ يناديها، وEXECUTE يُفحص على الطالب لا على مالك المنظور. ولا تكشف عدداً — العددُ في wash_month_bookings وهي مسحوبة.';

do $guard$
declare v_n int;
begin
  assert has_function_privilege('anon', 'public.wash_over_quota(public.car_washes)', 'execute'),
    'anon لا يملك نداءَ wash_over_quota — والمنظورُ يسقط عليه';
  assert not has_function_privilege('anon', 'public.wash_month_bookings(uuid)', 'execute'),
    'عددُ الحجوزات مفتوحٌ لـanon';

  -- والدليلُ يُقرأ فعلاً — وهو ما سقط مرّتين، فيُجرَّب هنا لا يُفترض.
  set local role anon;
  select count(*) into v_n from washes_public;
  reset role;
  assert v_n >= 0, 'washes_public لا تُقرأ بدور anon';
end $guard$;

commit;
