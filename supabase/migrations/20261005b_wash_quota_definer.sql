-- ═══ دالّتا السقف تُنفَّذان بصلاحيّة مالكهما ═══════════════════════════════
--
-- **عطبٌ أدخلتُه قبل دقائق.** `washes_public` صارت تردّ:
--
--   401 · 42501 · permission denied for table wash_bookings
--
-- أي أنّ الدليلَ كلَّه سقط لكلّ زائر — ولولا أنّ القسمَ ما زال مغلقاً عن
-- الجمهور لَكان عطلاً أمام الناس.
--
-- ── ولماذا وقع والمنظورُ يعمل بصلاحيّة مالكه ────────────────────────────
--
-- `washes_public` معرَّفٌ `security_invoker = false`، فيُتوقَّع أن يمرّ كلُّ ما
-- بداخله بصلاحيّة المالك. وذلك صحيحٌ للجداول، **وغيرُ صحيحٍ لدالّة SQL بسيطة**:
-- المخطِّطُ يُدمجها (inline) في الاستعلام الخارجيّ، فيذوب جسمُها في نصّ المنظور
-- ويُفحص `wash_bookings` بصلاحيّة **الطالب** — وهو `anon` ولا حقَّ له عليه.
--
-- والدالّةُ `security definer` لا تُدمج أبداً (قاعدةُ المخطِّط صريحة)، فتبقى
-- حدّاً تنفيذيّاً يحمل صلاحيّةَ مالكه. وهذا هو الإصلاح.
--
-- ── ولا تُفتح للعامّة ───────────────────────────────────────────────────
--
-- و`security definer` بلا سحبِ صلاحيّة تفتح `anon` باباً يسأل: «كم حجزاً عند
-- هذه المغسلة هذا الشهر؟» — وهو خبرُ تجارةٍ لا يخصّ أحداً. والمنظورُ يناديها
-- بصلاحيّة مالكه فلا يحتاج منحاً، فتُسحب من الجميع.
begin;

create or replace function public.wash_month_bookings(p_wash uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from wash_bookings x
   where x.wash_id = p_wash
     and x.status not in ('cancelled', 'cancelled_by_business', 'expired')
     and x.created_at >= date_trunc('month', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad';
$$;

create or replace function public.wash_over_quota(w public.car_washes)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((wash_features(w)->>'booking_monthly_limit')::int, 0) > 0
     and wash_month_bookings(w.id) >= coalesce((wash_features(w)->>'booking_monthly_limit')::int, 0);
$$;

revoke all on function public.wash_month_bookings(uuid) from public, anon, authenticated;
revoke all on function public.wash_over_quota(public.car_washes) from public, anon, authenticated;

comment on function public.wash_month_bookings(uuid) is
  'حجوزاتُ الشهر الجاري لمغسلة. security definer كي لا تُدمج في washes_public فتُفحص wash_bookings بصلاحيّة anon — ومسحوبةٌ من الجميع: المنظورُ يناديها بصلاحيّة مالكه.';

do $guard$
declare v_n int;
begin
  -- ١ · الدالّتان بصلاحيّة مالكهما.
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('wash_month_bookings', 'wash_over_quota') and p.prosecdef;
  assert v_n = 2, 'دالّتا السقف ليستا security definer — والمنظورُ يسقط على anon';

  -- ٢ · ولا تُنادى من المتصفّح.
  assert not has_function_privilege('anon', 'public.wash_month_bookings(uuid)', 'execute'),
    'anon يستطيع عدَّ حجوزات أيّ مغسلة';

  -- ٣ · والمنظورُ يُقرأ — وهو ما سقط.
  perform count(*) from washes_public;
end $guard$;

commit;
