-- ═══ الصلاحيّاتُ على الدوالّ — وثغرتان مفتوحتان ═══════════════════════════
--
-- الترحيلُ السابقُ (`20261122g_fix_config.sql`) سقط في CI، ودعواه التي سقطت
-- هي التي كشفت العلّة: كتبتُ
--
--     assert not has_function_privilege('anon', 'public.fix_set_config(text, text)', 'execute')
--
-- فسقطت. أي أنّ الزائرَ **يملك** تنفيذَها رغم `revoke all … from public`.
--
-- ── العلّةُ الأولى: `revoke from public` لا يكفي ────────────────────────
--
-- في مشاريع Supabase امتيازٌ افتراضيٌّ قائم:
--
--     alter default privileges in schema public grant all on functions to anon, …
--
-- فكلُّ دالّةٍ جديدةٍ تولد ومعها منحٌ **صريحٌ لـ`anon`**. و`revoke … from
-- public` ينزع منحَ المجموعة العامّة ولا يمسّ منحاً باسم دور. وكلُّ دوالّ
-- هذا القسم كُتبت على ذلك الوهم.
--
-- ── والعلّةُ الثانية تُضاعفها: `auth.uid() is null` بابٌ خلفيّ ──────────
--
-- كُتب في ثلاث دوالَّ شرطٌ معناه «مرّر الترحيلاتِ وسكربتاتِ الخدمة»:
--
--     if not fix_is_admin(auth.uid()) and auth.uid() is not null then raise …
--
-- و`auth.uid()` فارغةٌ عند الزائر المجهول أيضاً. فاجتمع المنحُ مع البابِ:
--
--     anon → fix_set_provider(…, 'approved')   →   204 No Content
--     anon → fix_offer / fix_advance            →   تمرّ إلى منطق الطلب
--
-- أي أنّ أيّ أحدٍ يعتمد مزوّداً ويُسند طلباً. ولم يُستغلّ: لا مزوّدَ ولا
-- طلبَ في القاعدة بعد، والقسمُ مغلق. لكنّه يُغلق الآن لا بعد أوّل مزوّد.
--
-- ── وثغرةٌ ثالثةٌ أقدمُ من هذا القسم ────────────────────────────────────
--
-- `wash_cfg(key, default)` ممنوحةٌ لـ`anon` وتقرأ **أيَّ** مفتاحٍ في
-- `app_config`. وفيه `cron_secret`:
--
--     anon → wash_cfg('cron_secret','')  →  200، ثلاثةٌ وأربعون حرفاً
--
-- ونسختي `fix_cfg` ورثت العيبَ حرفاً بحرف. فتُقيَّد كلتاهما ببادئة قسمِها.
-- وكلُّ نداءات `wash_cfg` في المستودع بمفاتيح `wash_`، فلا يَكسر التقييدُ
-- شيئاً — فُحصت الستَّ عشرةَ كلَّها.
--
-- **ويبقى على الإدارة تدويرُ `cron_secret`:** السرُّ كان مقروءاً، وإغلاقُ
-- البابِ لا يُلغي ما خرج منه. ولا يُدار من هنا — القراراتُ التي تمسّ
-- المهامّ المجدوَلة لصاحب المنصّة.
begin;

-- ── ١ · مَن هو الخادمُ نفسُه ─────────────────────────────────────────────
--
-- الترحيلاتُ تعمل بدور `postgres`، وسكربتاتُ الخدمة بـ`service_role`، وهما
-- اللذان يُقصدان بـ«بلا مستخدم». والمتصفّحُ `anon` أو `authenticated` دائماً.
create or replace function public.fix_is_server()
returns boolean language sql stable as $$
  select current_user not in ('anon', 'authenticated');
$$;
comment on function public.fix_is_server() is
  'نداءٌ من الخادم نفسِه (ترحيل أو service_role) لا من متصفّح. بديلُ auth.uid() is null — تلك فارغةٌ عند الزائر المجهول أيضاً.';

-- ── ٢ · الإعداداتُ تصل الزائر، بدالّةٍ لا بجدول ──────────────────────────
--
-- `app_config` محروسٌ بـRLS بلا سياسةٍ تفتحه، فالقراءةُ المباشرةُ منه تردّ
-- `200 []` للزائر — صفوفٌ صفر بلا خطأ. أي أنّ رفعَ العلم لا يُحدث شيئاً
-- عند الناس والسببُ صامت. والدالّةُ تُسمّي مفاتيحَها واحداً واحداً.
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
    raise exception 'مفتاحٌ خارج نطاق الصيانة: %', p_key using errcode = '22023';
  end if;
  insert into app_config (key, value) values (p_key, coalesce(p_value, ''))
    on conflict (key) do update set value = excluded.value;
end $$;

-- ── ٣ · قارئا الإعدادات يُقيَّدان ببادئة قسمِهما ────────────────────────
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
  'إعدادُ المغاسل. مقيَّدٌ ببادئة wash_ — كان يقرأ أيَّ مفتاح، وفيها cron_secret، وهو ممنوحٌ لـanon.';

-- ── ٤ · البابُ الخلفيُّ يُغلق في الدوالّ الثلاث ──────────────────────────
create or replace function public.fix_offer(p_request uuid, p_provider uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r      public.fix_requests;
  pv     public.fix_providers;
  v_id   uuid;
  v_min  int := greatest(1, least(coalesce(fix_cfg('fix_offer_minutes', '7')::int, 7), 120));
begin
  if not fix_is_admin(auth.uid()) and not fix_is_server() then
    raise exception 'الإسنادُ من غرفة العمليّات' using errcode = '42501';
  end if;

  select * into r from fix_requests f where f.id = p_request for update;
  if not found then raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002'; end if;

  select * into pv from fix_providers f where f.id = p_provider;
  if not found then raise exception 'المزوّدُ غيرُ موجود' using errcode = 'P0002'; end if;
  if pv.status <> 'approved' then
    raise exception 'المزوّدُ غيرُ معتمد' using errcode = '22023';
  end if;
  if not exists (select 1 from fix_coverage c
                  where c.provider_id = p_provider and c.city = r.city
                    and c.service = r.service and c.enabled) then
    raise exception 'المزوّدُ لا يغطّي % في %', r.service, r.city using errcode = '22023';
  end if;

  if r.status = 'searching' then
    perform fix_advance(p_request, 'offered', 'عرضٌ على ' || pv.name);
  elsif r.status <> 'offered' then
    raise exception 'الطلبُ في حالة % — لا يُعرض الآن', r.status using errcode = '22023';
  end if;

  insert into fix_offers (request_id, provider_id, expires_at)
  values (p_request, p_provider, now() + make_interval(mins => v_min))
  returning fix_offers.id into v_id;

  return v_id;
end $$;

create or replace function public.fix_set_provider(
  p_id uuid, p_status text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not fix_is_admin(auth.uid()) and not fix_is_server() then
    raise exception 'الاعتمادُ من الإدارة' using errcode = '42501';
  end if;
  if p_status is not null and p_status not in ('pending','approved','rejected','suspended') then
    raise exception 'حالةٌ غيرُ معروفة: %', p_status using errcode = '22023';
  end if;
  update fix_providers
     set status      = coalesce(p_status, status),
         admin_note  = coalesce(p_note, admin_note),
         verified_at = case when p_status = 'approved' then coalesce(verified_at, now()) else verified_at end,
         verified_by = case when p_status = 'approved' then coalesce(verified_by, auth.uid()) else verified_by end,
         availability = case when p_status in ('suspended','rejected') then 'offline' else availability end
   where id = p_id;
end $$;

-- و`fix_advance` طويلةٌ بجدول انتقالاتها، فيُرقَّع سطرُها الواحدُ في مكانه
-- بدل إعادة كتابة مئتَي سطرٍ تُستنسخ خطأً (سابقةُ `20260925_wash_sizes.sql`).
do $patch$
declare src text; out text;
begin
  select pg_get_functiondef(p.oid) into src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'fix_advance';
  if src is null then raise exception 'fix_advance غائبة'; end if;

  out := replace(src, 'if v_uid is null then', 'if v_uid is null and fix_is_server() then');
  assert out <> src, 'سطرُ دور النظام في fix_advance لم يُطابَق — تبدّل نصُّه';
  execute out;
end $patch$;

-- ── ٥ · ونزعُ التنفيذِ من الزائر صراحةً ──────────────────────────────────
--
-- حزامٌ فوق الإصلاح: لو عاد بابٌ خلفيٌّ يوماً، لا يجد الزائرُ دالّةً ينادي.
-- و`revoke … from anon` بالاسم لأنّ المنحَ جاء بالاسم.
revoke execute on function
    public.fix_advance(uuid, text, text, text),
    public.fix_create(jsonb),
    public.fix_offer(uuid, uuid),
    public.fix_claim(uuid),
    public.fix_decline(uuid, text),
    public.fix_quote_add(uuid, jsonb, text),
    public.fix_quote_answer(uuid, boolean),
    public.fix_rate(uuid, smallint, text),
    public.fix_candidates(uuid),
    public.fix_ops_stats(),
    public.fix_set_provider(uuid, text, text),
    public.fix_set_availability(text),
    public.fix_set_config(text, text),
    public.fix_my_phone(),
    public.my_fix_provider(),
    public.fix_next_ref()
  from anon;

-- والمعلَنُ يبقى معلَناً: الكتالوجُ والتوفّرُ والإعدادات.
grant execute on function public.fix_config() to anon, authenticated, service_role;
grant execute on function public.fix_is_server() to anon, authenticated, service_role;
grant execute on function public.fix_set_config(text, text) to authenticated, service_role;

-- ── ٦ · يسقط الترحيلُ هنا لا الشاشةُ غداً ────────────────────────────────
do $guard$
declare v json;
begin
  v := fix_config();
  assert (v->>'enabled') is not null, 'fix_config لا تردّ العلم';
  assert has_function_privilege('anon', 'public.fix_config()', 'execute'),
    'الزائرُ لا يقرأ إعدادات القسم — وهي العلّةُ التي بُنيت لها';

  -- الزائرُ لا ينفّذ شيئاً يكتب.
  assert not has_function_privilege('anon', 'public.fix_set_config(text, text)', 'execute'),
    'anon ما زال ينفّذ fix_set_config';
  assert not has_function_privilege('anon', 'public.fix_set_provider(uuid, text, text)', 'execute'),
    'anon ما زال ينفّذ fix_set_provider';
  assert not has_function_privilege('anon', 'public.fix_offer(uuid, uuid)', 'execute'),
    'anon ما زال ينفّذ fix_offer';
  assert not has_function_privilege('anon', 'public.fix_advance(uuid, text, text, text)', 'execute'),
    'anon ما زال ينفّذ fix_advance';
  assert not has_function_privilege('anon', 'public.fix_create(jsonb)', 'execute'),
    'anon ما زال ينفّذ fix_create';

  -- والمستخدمُ المسجَّلُ يبقى قادراً على ما يخصّه.
  assert has_function_privilege('authenticated', 'public.fix_create(jsonb)', 'execute'),
    'المستخدمُ المسجَّلُ فقد إنشاءَ الطلب';
  assert has_function_privilege('authenticated', 'public.fix_claim(uuid)', 'execute'),
    'المزوّدُ فقد قبولَ الطلب';

  -- والسرُّ لا يُقرأ بقارئ إعداداتٍ أيّاً كان.
  assert fix_cfg('cron_secret', 'محجوب') = 'محجوب', 'fix_cfg ما زالت تقرأ خارج نطاقها';
  assert wash_cfg('cron_secret', 'محجوب') = 'محجوب', 'wash_cfg ما زالت تقرأ خارج نطاقها';
  -- ولا ينكسر ما تقرؤه المغاسلُ فعلاً.
  assert wash_cfg('wash_grace_days', 'x') <> 'x', 'wash_cfg فقدت مفاتيحَها الصحيحة';

  -- والبابُ الخلفيُّ أُغلق في نصّ الدالّة نفسِه.
  assert (select pg_get_functiondef(p.oid) from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'fix_advance')
         like '%v_uid is null and fix_is_server()%',
    'fix_advance ما زالت تمنح دورَ النظام لمن لا مستخدمَ له';
end $guard$;

commit;
