-- ═══ إعداداتُ القسم تصل الزائر، وقارئا الإعدادات يُقيَّدان ════════════════
--
-- علّتان:
--
-- ١ · `app_config` محروسٌ بـRLS بلا سياسةٍ تفتحه، فقراءتُه مباشرةً تردّ
--     للزائر `200 []` — صفوفٌ صفر بلا خطأ. أي أنّ الإدارةَ ترفع العلمَ ولا
--     يتبدّل شيءٌ عند الناس، والسببُ صامتٌ تماماً.
--
-- ٢ · و`wash_cfg(key, default)` ممنوحةٌ لـ`anon` وتقرأ **أيَّ** مفتاحٍ في
--     `app_config`. وفيه `cron_secret`:
--
--         anon ← wash_cfg('cron_secret','')  =  200، ثلاثةٌ وأربعون حرفاً
--
--     ونسختي `fix_cfg` ورثت العيبَ حرفاً بحرف. فتُقيَّد كلتاهما ببادئة
--     قسمِها. وفُحصت نداءاتُ `wash_cfg` الستَّ عشرةَ في المستودع، وكلُّها
--     بمفاتيح `wash_` — فلا يَكسر التقييدُ شيئاً.
--
-- **ويبقى تدويرُ `cron_secret` على الإدارة:** إغلاقُ الباب لا يُلغي ما خرج.
begin;

create or replace function public.fix_cfg(p_key text, p_default text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select value from app_config
                           where key = p_key and p_key ~ '^fix_'), ''), p_default);
$$;

create or replace function public.wash_cfg(p_key text, p_default text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select value from app_config
                           where key = p_key and p_key ~ '^wash_'), ''), p_default);
$$;

comment on function public.wash_cfg(text, text) is
  'إعدادُ المغاسل. مقيَّدٌ ببادئة wash_ — كان يقرأ أيَّ مفتاح، وفيها cron_secret، وهو ممنوحٌ لanon.';

create or replace function public.fix_config()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'enabled',         fix_flag('fix_enabled'),
    'emergency',       fix_flag('fix_emergency_enabled'),
    'workshop',        fix_flag('fix_workshop_enabled'),
    'auto_dispatch',   fix_flag('fix_auto_dispatch'),
    'subscriptions',   fix_flag('fix_subscriptions'),
    'online_payments', fix_flag('fix_online_payments'),
    'live_tracking',   fix_flag('fix_live_tracking'),
    'offer_minutes',   fix_cfg('fix_offer_minutes', '7')::int,
    'support_phone',   fix_cfg('fix_support_phone', ''),
    'cities',          fix_cfg('fix_cities', '')
  );
$$;

create or replace function public.fix_set_config(p_key text, p_value text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not fix_is_admin(auth.uid()) and not fix_is_server() then
    raise exception 'الإعداداتُ من الإدارة' using errcode = '42501';
  end if;
  if p_key !~ '^fix_[a-z_]+$' then
    raise exception 'مفتاحٌ خارج نطاق الصيانة' using errcode = '22023';
  end if;
  insert into app_config (key, value) values (p_key, coalesce(p_value, ''))
    on conflict (key) do update set value = excluded.value;
end $$;

commit;
