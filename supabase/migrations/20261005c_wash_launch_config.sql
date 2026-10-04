-- ═══ الموعدُ النهائيُّ يبلغ الواجهة، وعرضُ «أوّلِ شهر» يُطفأ ═══════════════
--
-- باقةُ `launch` مجّانيّةٌ تماماً، وبجانبها في شاشة التسجيل شريطٌ قديم:
-- «عرض الإطلاق: أوّل شهر ٢٠٬٠٠٠ لأيّ باقة». فصار في الصفحة عرضان باسمٍ واحد،
-- أحدُهما يطلب عشرين ألفاً والآخرُ لا يطلب شيئاً. والقديمُ نُسخ منه الجديدُ
-- وزاد عليه، فيُطفأ — ومفتاحُه يبقى في الإعدادات ليُعاد يومَ يُراد.
begin;

update public.app_config set value = '0' where key = 'wash_promo_first_month';

-- والموعدُ النهائيُّ يُقرأ في الواجهة ليُكتب للناس صراحةً: «سجّل قبل …».
-- والحارسُ في `car_washes_guard` يقرؤه من المفتاح نفسِه، فلا رقمان.
create or replace function public.wash_config()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'plans', (select coalesce(json_agg(json_build_object('code', code, 'name', name, 'price_iqd', price_iqd, 'features', features) order by sort), '[]'::json)
                from wash_plans where public and active),
    'promo_first_month', wash_cfg('wash_promo_first_month', '0')::int,
    'trial_days',        wash_cfg('wash_trial_days', '0')::int,
    'grace_days',        wash_cfg('wash_grace_days', '3')::int,
    'cancel_free_min',   wash_cfg('wash_cancel_free_min', '30')::int,
    'horizon_guest',     wash_cfg('wash_horizon_guest', '1')::int,
    'horizon_sub',       wash_cfg('wash_horizon_sub', '3')::int,
    'max_cars_order',    wash_cfg('wash_max_cars_order', '5')::int,
    'launch_until',      wash_cfg('wash_launch_until', '2026-11-11')
  );
$$;
revoke all on function public.wash_config() from public;
grant execute on function public.wash_config() to anon, authenticated;

do $guard$
begin
  assert (wash_config()->>'launch_until') = '2026-11-11', 'الموعدُ النهائيُّ لا يصل الواجهة';
  assert (wash_config()->>'promo_first_month')::int = 0, 'عرضُ أوّلِ شهرٍ ما زال مشتعلاً بجانب المجّانيّة';
  assert (wash_config()->'plans'->0->>'code') = 'launch', 'باقةُ الإطلاق ليست أوّلَ الخيارات';
  assert (select count(*) from pg_proc where proname = 'wash_config') = 1, 'wash_config مكرّرة أو غائبة';
end $guard$;

commit;
