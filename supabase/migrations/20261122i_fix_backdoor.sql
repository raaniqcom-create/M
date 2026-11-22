-- ═══ البابُ الخلفيُّ يُغلق في الدوالّ الثلاث ══════════════════════════════
--
-- كُتب فيها شرطٌ معناه «مرّر الترحيلاتِ وسكربتاتِ الخدمة»:
--
--     if not fix_is_admin(auth.uid()) and auth.uid() is not null then raise …
--
-- و`auth.uid()` فارغةٌ عند الزائر المجهول أيضاً. ومع منحِ Supabase
-- الافتراضيِّ لـ`anon` تنفيذَ كلّ دالّةٍ جديدة، صار:
--
--     anon ← fix_set_provider(…, approved)  =  204 نُفِّذت
--     anon ← fix_offer / fix_advance         =  تمرّان إلى منطق الطلب
--
-- فيُستبدل الشرطُ بـ`fix_is_server()` التي تفحص دورَ القاعدة لا المستخدم.
begin;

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
    raise exception 'المزوّدُ لا يغطّي هذه الخدمةَ في هذه المدينة' using errcode = '22023';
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
    raise exception 'حالةٌ غيرُ معروفة' using errcode = '22023';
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
-- بدل إعادة كتابة مئتَي سطرٍ تُستنسخ خطأً (سابقةُ 20260925_wash_sizes.sql).
do $patch$
declare src text; out text;
begin
  select pg_get_functiondef(p.oid) into src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'fix_advance';
  if src is null then raise exception 'fix_advance غائبة'; end if;

  out := replace(src, 'if v_uid is null then', 'if v_uid is null and fix_is_server() then');
  if out = src then raise exception 'سطرُ دور النظام في fix_advance لم يُطابَق'; end if;
  execute out;
end $patch$;

commit;
