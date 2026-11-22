-- ═══ إعداداتُ الصيانة تصل الزائر ══════════════════════════════════════════
--
-- **علمٌ لا يُقرأ ليس علماً.** الواجهةُ كانت تقرأ `app_config` مباشرةً:
--
--     anon → /rest/v1/app_config?key=like.fix_*   →   200 []
--
-- مئتان وصفٌّ فارغ. فالجدولُ محروسٌ بـRLS ولا سياسةَ تفتحه للزائر — والنتيجةُ
-- أنّ الإدارةَ ترفع `fix_enabled` ولا يتبدّل شيءٌ عند الناس: القسمُ يبقى
-- مخفيّاً، وبندُ القائمة لا يظهر، والسببُ صامتٌ تماماً (لا خطأ، صفوفٌ صفر).
--
-- والقسمُ الآخرُ حلَّها قبلنا: `wash_config()` دالّةٌ `security definer` تردّ
-- الإعداداتِ المعلنةَ json، ولا تفتح الجدولَ نفسَه. فتُتَّبع.
--
-- ── وما يُعلَن هنا معلَنٌ بطبعه ─────────────────────────────────────────
--
-- أعلامُ الميزات ورقمُ الدعم والمدنُ المفتوحة — كلُّها تظهر في الشاشة لمن
-- يفتحها. فكشفُها ليس تسريباً. والدالّةُ تُسمّي مفاتيحَها واحداً واحداً
-- فلا يتسرّب مفتاحٌ آخر بـ`fix_` لو أُضيف لاحقاً لغرضٍ داخليّ.
begin;

create or replace function public.fix_config()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'enabled',        fix_flag('fix_enabled'),
    'emergency',      fix_flag('fix_emergency_enabled'),
    'workshop',       fix_flag('fix_workshop_enabled'),
    'auto_dispatch',  fix_flag('fix_auto_dispatch'),
    'subscriptions',  fix_flag('fix_subscriptions'),
    'online_payments',fix_flag('fix_online_payments'),
    'live_tracking',  fix_flag('fix_live_tracking'),
    'offer_minutes',  fix_cfg('fix_offer_minutes', '7')::int,
    'support_phone',  fix_cfg('fix_support_phone', ''),
    'cities',         fix_cfg('fix_cities', '')
  );
$$;
revoke all on function public.fix_config() from public;
grant execute on function public.fix_config() to anon, authenticated, service_role;
comment on function public.fix_config() is
  'إعداداتُ قسم الصيانة المعلنة. دالّةٌ لا قراءةٌ مباشرة: app_config محروسٌ بـRLS، والقراءةُ المباشرةُ منه ترجع صفراً للزائر.';

/** ضبطُ إعدادٍ من لوحة العمليّات. الإدارةُ وحدَها، ومفاتيحُ `fix_` وحدَها. */
create or replace function public.fix_set_config(p_key text, p_value text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not fix_is_admin(auth.uid()) and auth.uid() is not null then
    raise exception 'الإعداداتُ من الإدارة' using errcode = '42501';
  end if;
  -- ولا يُكتب خارجَ نطاق القسم: مفتاحٌ بلا بادئةٍ قد يكون إعدادَ الوقود.
  if p_key !~ '^fix_[a-z_]+$' then
    raise exception 'مفتاحٌ خارج نطاق الصيانة: %', p_key using errcode = '22023';
  end if;
  insert into app_config (key, value) values (p_key, coalesce(p_value, ''))
    on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.fix_set_config(text, text) from public;
grant execute on function public.fix_set_config(text, text) to authenticated, service_role;

do $guard$
declare v json;
begin
  v := fix_config();
  assert (v->>'enabled') is not null, 'fix_config لا تردّ العلم';
  assert has_function_privilege('anon', 'public.fix_config()', 'execute'),
    'الزائرُ لا يستطيع قراءةَ إعدادات القسم — وهي العلّةُ التي بُنيت هذه الدالّةُ لها';
  assert not has_function_privilege('anon', 'public.fix_set_config(text, text)', 'execute'),
    'الزائرُ يستطيع كتابةَ الإعدادات';
end $guard$;

commit;
