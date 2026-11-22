-- ═══ «الصيانة التقنية» — المناظيرُ ودوالُّ اللوحات ════════════════════════
--
-- الصلاحيّاتُ في `20261122c_fix_rls.sql`. وهذه ما يُقرأ بها: طابورُ المزوّد،
-- وطلباتُ العميل، وغرفةُ العمليّات.
--
-- **والدرسُ المدفوعُ ثمنُه في المغاسل:** `security_invoker = false` يبدّل
-- المالكَ بالطالب في فحص صلاحيّات **الجداول** لا في `EXECUTE` الدوالّ. فكلُّ
-- دالّةٍ يناديها منظورٌ هنا ممنوحةٌ صراحةً لـ`authenticated`
-- (20261005d_wash_quota_grant.sql — تصحيحٌ بعد سقوطَين).
begin;

-- ── ٢ · منظورُ المزوّد: ما يكفي ليقرّر، ولا شيءَ زيادة ───────────────────
create or replace view public.fix_provider_queue with (security_invoker = false) as
  select
    o.id               as offer_id,
    o.status           as offer_status,
    o.expires_at,
    o.offered_at,
    r.id               as request_id,
    r.human_ref,
    r.status,
    r.service,
    s.title            as service_title,
    s.category,
    r.city,
    r.district,
    r.area_text,
    r.landmark,
    r.road_name,
    r.direction,
    r.injuries,
    r.priority,
    r.vehicle_text,
    r.notes,
    r.answers,
    r.created_at,
    r.total_iqd,
    -- **الإحداثيّاتُ مقرّبةٌ قبل القبول.** منزلتان عشريّتان ≈ ١.١ كم: تكفي
    -- ليعرف المزوّدُ أين الحيُّ ويقدّر الطريق، ولا تدلّ على باب أحد.
    case when o.status = 'accepted' then r.lat else round(r.lat::numeric, 2)::double precision end as lat,
    case when o.status = 'accepted' then r.lng else round(r.lng::numeric, 2)::double precision end as lng,
    case when o.status = 'accepted' then r.instructions end as instructions,
    case when o.status = 'accepted' then r.contact_phone end as contact_phone,
    case when o.status = 'accepted' then r.dropoff_text end as dropoff_text,
    case when o.status = 'accepted' then r.dropoff_lat  end as dropoff_lat,
    case when o.status = 'accepted' then r.dropoff_lng  end as dropoff_lng,
    r.dropoff_city
  from fix_offers o
  join fix_requests r on r.id = o.request_id
  join fix_services s on s.slug = r.service
 where o.provider_id = my_fix_provider();
grant select on public.fix_provider_queue to authenticated;
comment on view public.fix_provider_queue is 'طابورُ المزوّد. الإحداثيّاتُ والهاتفُ والوجهةُ تُكشف بعد القبول لا قبله.';

-- ── ٣ · منظورُ العميل: طلبُه ومعه اسمُ من يخدمه ─────────────────────────
create or replace view public.fix_my_requests with (security_invoker = false) as
  select
    r.id, r.human_ref, r.status, r.service, s.title as service_title, s.category, s.mode,
    r.city, r.district, r.area_text, r.landmark, r.lat, r.lng, r.loc_precision,
    r.dropoff_text, r.dropoff_city, r.vehicle_text, r.vehicle_id, r.notes, r.answers,
    r.injuries, r.total_iqd, r.paid_method, r.rating, r.review, r.cancel_reason,
    r.created_at, r.submitted_at, r.closed_at, r.contact_phone,
    r.provider_id,
    -- اسمُ المزوّدِ ورقمُه بعد قبوله الطلبَ — قبل ذلك لا مزوّدَ أصلاً.
    case when r.status in ('accepted','en_route','arrived','in_progress','awaiting_extra',
                           'awaiting_parts','completed','closed','disputed','resolved')
         then p.name end as provider_name,
    case when r.status in ('accepted','en_route','arrived','in_progress','awaiting_extra',
                           'awaiting_parts','completed','closed','disputed','resolved')
         then p.phone end as provider_phone,
    case when p.rating_n > 0 then round(p.rating_sum::numeric / p.rating_n, 1) end as provider_rating
  from fix_requests r
  join fix_services s on s.slug = r.service
  left join fix_providers p on p.id = r.provider_id
 where r.customer_id = auth.uid();
grant select on public.fix_my_requests to authenticated;

-- ── ٤ · غرفةُ العمليّات ──────────────────────────────────────────────────
--
-- الإدارةُ وحدَها. و`where fix_is_admin()` داخل المنظور لا في السياسة: المنظورُ
-- يتجاوز RLS بتعريفه، فالشرطُ هنا هو البابُ الوحيد.
create or replace view public.fix_ops_queue with (security_invoker = false) as
  select
    r.id, r.human_ref, r.status, r.service, s.title as service_title, s.mode, s.category,
    r.city, r.district, r.area_text, r.landmark, r.road_name, r.direction,
    r.lat, r.lng, r.loc_precision, r.instructions,
    r.dropoff_text, r.dropoff_city, r.dropoff_lat, r.dropoff_lng,
    r.vehicle_text, r.notes, r.answers, r.injuries, r.priority,
    r.contact_phone, r.total_iqd, r.rating, r.cancel_reason,
    r.customer_id, r.provider_id, p.name as provider_name, p.phone as provider_phone,
    r.created_at, r.submitted_at, r.closed_at,
    -- عمرُ الطلب بالدقائق: عليه يقوم تنبيهُ «لم يقبله أحد» (بند ٩.١).
    (extract(epoch from (now() - coalesce(r.submitted_at, r.created_at))) / 60)::int as age_min,
    (select count(*) from fix_offers o where o.request_id = r.id)::int as offers_n,
    (select count(*) from fix_offers o where o.request_id = r.id and o.status = 'declined')::int as declined_n
  from fix_requests r
  join fix_services s on s.slug = r.service
  left join fix_providers p on p.id = r.provider_id
 where fix_is_admin();
grant select on public.fix_ops_queue to authenticated;

/** مزوّدون مرشَّحون لطلبٍ بعينه — معتمدون، مغطّون، وبترتيب الجاهزيّة.
 *
 *  لا ترتيبَ بالتقييم وحدَه («ولا تجعل التقييم معياراً وحيداً» — بند ١٤.١):
 *  الحضورُ والمناوبةُ أوّلاً، ثمّ التقييم، ثمّ قلّةُ العمل المفتوح. */
create or replace function public.fix_candidates(p_request uuid)
returns table (
  provider_id uuid, name text, phone text, kind text,
  availability text, on_shift boolean, rating numeric, jobs_done int, open_jobs int
) language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.phone, p.kind,
         p.availability,
         fix_on_shift(p),
         case when p.rating_n > 0 then round(p.rating_sum::numeric / p.rating_n, 1) end,
         p.jobs_done,
         (select count(*)::int from fix_requests x
           where x.provider_id = p.id
             and x.status in ('accepted','en_route','arrived','in_progress','awaiting_extra','awaiting_parts'))
    from fix_requests r
    join fix_coverage c on c.city = r.city and c.service = r.service and c.enabled
    join fix_providers p on p.id = c.provider_id and p.status = 'approved'
   where r.id = p_request and fix_is_admin()
   order by (p.availability = 'online') desc,
            fix_on_shift(p) desc,
            (select count(*) from fix_requests x
              where x.provider_id = p.id
                and x.status in ('accepted','en_route','arrived','in_progress')) asc,
            case when p.rating_n > 0 then p.rating_sum::numeric / p.rating_n else 0 end desc,
            p.jobs_done desc;
$$;
revoke all on function public.fix_candidates(uuid) from public;
grant execute on function public.fix_candidates(uuid) to authenticated, service_role;

/** مختصرُ لوحة الإدارة. */
create or replace function public.fix_ops_stats()
returns json language sql stable security definer set search_path = public as $$
  select case when not fix_is_admin() then null else json_build_object(
    'open',      (select count(*) from fix_requests where status in
                   ('submitted','triaging','searching','offered','awaiting_quote','awaiting_customer')),
    'running',   (select count(*) from fix_requests where status in
                   ('accepted','en_route','arrived','in_progress','awaiting_extra','awaiting_parts')),
    'today',     (select count(*) from fix_requests
                   where created_at >= (date_trunc('day', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad')),
    'stuck',     (select count(*) from fix_requests
                   where status in ('submitted','searching','offered')
                     and coalesce(submitted_at, created_at) < now() - interval '15 minutes'),
    'unavailable',(select count(*) from fix_requests where status = 'unavailable'
                   and created_at >= now() - interval '7 days'),
    'providers',  (select count(*) from fix_providers where status = 'approved'),
    'pending_providers', (select count(*) from fix_providers where status = 'pending'),
    'online',     (select count(*) from fix_providers p where p.status = 'approved'
                     and p.availability = 'online' and fix_on_shift(p))
  ) end;
$$;
revoke all on function public.fix_ops_stats() from public;
grant execute on function public.fix_ops_stats() to authenticated, service_role;

-- ── ٥ · اعتمادُ مزوّدٍ وتعليقُه — من الإدارة وحدَها ──────────────────────
create or replace function public.fix_set_provider(
  p_id uuid, p_status text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not fix_is_admin(auth.uid()) and auth.uid() is not null then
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
         -- مزوّدٌ موقوفٌ أو مرفوضٌ لا يبقى «متاحاً» في شاشة التوفّر.
         availability = case when p_status in ('suspended','rejected') then 'offline' else availability end
   where id = p_id;
end $$;
revoke all on function public.fix_set_provider(uuid, text, text) from public;
grant execute on function public.fix_set_provider(uuid, text, text) to authenticated, service_role;

/** حضورُ المزوّد — يرفعه بنفسه من لوحته. */
create or replace function public.fix_set_availability(p_state text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid := my_fix_provider();
begin
  if v_id is null then raise exception 'لا مزوّدَ على هذا الحساب' using errcode = 'P0002'; end if;
  if p_state not in ('online','busy','offline') then
    raise exception 'حالةٌ غيرُ معروفة' using errcode = '22023';
  end if;
  -- وغيرُ المعتمَدِ لا يصير «متاحاً» بضغطةِ زرّ (AC-08).
  update fix_providers set availability = p_state, last_seen_at = now()
   where id = v_id and status = 'approved';
  if not found then
    raise exception 'حسابُك لم يُعتمد بعد' using errcode = '22023';
  end if;
end $$;
revoke all on function public.fix_set_availability(text) from public;
grant execute on function public.fix_set_availability(text) to authenticated, service_role;

commit;
