-- ═══ «الصيانة التقنية» — الصلاحيّات والمناظير ════════════════════════════
--
-- مَن يقرأ ماذا. وثلاثُ قواعدَ تحكم الملفَّ كلَّه:
--
--   ١. **الكتابةُ على الحالة ممنوعةٌ مباشرةً.** الجداولُ التي تحرّكها الدوالّ
--      (`fix_events`, `fix_offers`, `fix_quotes`) تُمنح `select` فقط. فلا
--      سياسةَ كتابةٍ تُكتب لها أصلاً — وما لا يُمنح لا يحتاج حارساً.
--
--   ٢. **موقعُ العميل لا يُوزَّع.** قبل القبول يرى المزوّدُ المدينةَ والمنطقةَ
--      وإحداثيّاتٍ مقرّبةً إلى ~١١٠٠ متر، ولا يرى رقمَ هاتفٍ ولا عنوانَ وصول.
--      وبعد قبوله يرى كلَّ ما يحتاجه ليصل (بند ١٢.٦).
--
--   ٣. **والدرسُ المدفوعُ ثمنُه في المغاسل:** `security_invoker = false` يبدّل
--      المالكَ بالطالب في فحص صلاحيّات **الجداول** لا في `EXECUTE` الدوالّ.
--      فكلُّ دالّةٍ يناديها منظورٌ هنا ممنوحةٌ صراحةً لـ`authenticated`
--      (20261005d_wash_quota_grant.sql — تصحيحٌ بعد سقوطَين).
begin;

-- ── ١ · RLS ──────────────────────────────────────────────────────────────
alter table public.fix_services  enable row level security;
alter table public.fix_providers enable row level security;
alter table public.fix_coverage  enable row level security;
alter table public.fix_vehicles  enable row level security;
alter table public.fix_requests  enable row level security;
alter table public.fix_events    enable row level security;
alter table public.fix_offers    enable row level security;
alter table public.fix_quotes    enable row level security;
alter table public.fix_pricing   enable row level security;

revoke all on public.fix_services, public.fix_providers, public.fix_coverage,
              public.fix_vehicles, public.fix_requests, public.fix_events,
              public.fix_offers, public.fix_quotes, public.fix_pricing
  from anon, authenticated;

-- الكتالوجُ والتسعيرةُ يقرؤهما الزائر: «مشاهدة خدمات الصيانة والتغطية
-- والباقات والشروط دون دفع أو طلب» (بند ٤ — دورُ الزائر).
grant select on public.fix_services, public.fix_pricing to anon, authenticated;
grant select, insert, update on public.fix_providers to authenticated;
grant select, insert, update, delete on public.fix_coverage to authenticated;
grant select, insert, update, delete on public.fix_vehicles to authenticated;
grant select, insert, update on public.fix_requests to authenticated;
-- سجلٌّ وعروضٌ: قراءةً فقط. الكتابةُ عبر الدوالّ وحدَها.
grant select on public.fix_events, public.fix_offers, public.fix_quotes to authenticated;

drop policy if exists "fix_services: read active" on public.fix_services;
create policy "fix_services: read active" on public.fix_services for select
  using (active or fix_is_admin());

drop policy if exists "fix_pricing: read active" on public.fix_pricing;
create policy "fix_pricing: read active" on public.fix_pricing for select
  using (active or fix_is_admin());

drop policy if exists "fix_providers: self and admin read" on public.fix_providers;
create policy "fix_providers: self and admin read" on public.fix_providers for select
  using (manages_fix(id));
drop policy if exists "fix_providers: register self" on public.fix_providers;
create policy "fix_providers: register self" on public.fix_providers for insert
  with check (owner_id = auth.uid());
drop policy if exists "fix_providers: self and admin update" on public.fix_providers;
create policy "fix_providers: self and admin update" on public.fix_providers for update
  using (manages_fix(id));

drop policy if exists "fix_coverage: provider writes own" on public.fix_coverage;
create policy "fix_coverage: provider writes own" on public.fix_coverage for all
  using (manages_fix(provider_id)) with check (manages_fix(provider_id));

-- مركباتُ العميل له وحدَه. ولا تُفتح للإدارة قراءةً عامّة: ما تحتاجه الإدارةُ
-- من السيارة يصلها في لقطة الطلب (`vehicle_text`) لا من سجلّ مركباته كلِّه.
drop policy if exists "fix_vehicles: owner only" on public.fix_vehicles;
create policy "fix_vehicles: owner only" on public.fix_vehicles for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "fix_requests: parties read" on public.fix_requests;
create policy "fix_requests: parties read" on public.fix_requests for select
  using (
    customer_id = auth.uid()
    or (provider_id is not null and manages_fix(provider_id))
    or fix_is_admin()
  );
drop policy if exists "fix_requests: customer creates own" on public.fix_requests;
create policy "fix_requests: customer creates own" on public.fix_requests for insert
  with check (customer_id = auth.uid() or fix_is_admin());
-- التحديثُ مسموحٌ للأطراف، والحارسُ (`fix_requests_guard`) يردّ كلَّ عمودٍ
-- حسّاسٍ إلى قيمته القديمة. فالسياسةُ تفتح الصفَّ والحارسُ يحمي الأعمدة.
drop policy if exists "fix_requests: parties update" on public.fix_requests;
create policy "fix_requests: parties update" on public.fix_requests for update
  using (
    customer_id = auth.uid()
    or (provider_id is not null and manages_fix(provider_id))
    or fix_is_admin()
  );

drop policy if exists "fix_events: parties read" on public.fix_events;
create policy "fix_events: parties read" on public.fix_events for select
  using (exists (
    select 1 from fix_requests r where r.id = request_id
      and (r.customer_id = auth.uid()
           or (r.provider_id is not null and manages_fix(r.provider_id))
           or fix_is_admin())));

drop policy if exists "fix_offers: provider and admin read" on public.fix_offers;
create policy "fix_offers: provider and admin read" on public.fix_offers for select
  using (manages_fix(provider_id));

drop policy if exists "fix_quotes: parties read" on public.fix_quotes;
create policy "fix_quotes: parties read" on public.fix_quotes for select
  using (exists (
    select 1 from fix_requests r where r.id = request_id
      and (r.customer_id = auth.uid()
           or (r.provider_id is not null and manages_fix(r.provider_id))
           or fix_is_admin())));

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

-- ── ٦ · يسقط الترحيلُ هنا لا الشاشةُ غداً ────────────────────────────────
--
-- دورةُ طلبٍ كاملةٌ تُشغَّل على بياناتٍ وهميّةٍ ثمّ تُلغى كلُّها. تُثبت:
-- AC-06 (وجهةُ السطحة)، AC-10 (قابلٌ واحد)، AC-12 (لا صلاحيّةَ لغريب)،
-- AC-13 (عرضُ سعرٍ جديدٌ يحتاج موافقة)، AC-17 (الدينارُ عددٌ صحيح)،
-- AC-20 (الضغطةُ المكرّرةُ لا تكرّر)، AC-29 (خارجَ التغطية لا يُسند).
do $guard$
declare
  v_cust uuid := gen_random_uuid();
  v_own1 uuid := gen_random_uuid();
  v_own2 uuid := gen_random_uuid();
  v_own3 uuid := gen_random_uuid();
  v_p1 uuid; v_p2 uuid; v_p3 uuid;
  v_req uuid; v_ref text; v_st text; v_who uuid;
  v_o1 uuid; v_o2 uuid;
  v_q uuid; v_qv smallint; v_qt integer;
  v_n int;
  v_caught boolean;
begin
  -- القسمُ مفتوحٌ داخل هذه المعاملة وحدَها؛ الإلغاءُ يعيده مطفأً.
  update app_config set value = 'true' where key = 'fix_enabled';

  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own1, 'سطحة الفحص الأولى', 'tow', 'الرمادي', '07700000001', 'approved', 'online', true)
  returning id into v_p1;
  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own2, 'سطحة الفحص الثانية', 'tow', 'الرمادي', '07700000002', 'approved', 'online', true)
  returning id into v_p2;

  -- والثالثُ في الفلوجة وحدَها — به يُختبر AC-29.
  insert into fix_providers (owner_id, name, kind, city, phone, status, availability, is_24h)
  values (v_own3, 'سطحة الفلوجة', 'tow', 'الفلوجة', '07700000003', 'approved', 'online', true)
  returning id into v_p3;

  insert into fix_coverage (provider_id, city, service) values
    (v_p1, 'الرمادي', 'tow_city'), (v_p2, 'الرمادي', 'tow_city'),
    (v_p3, 'الفلوجة', 'tow_city');

  -- التوفّرُ محسوبٌ لا مُعلن.
  select providers into v_n from fix_availability('الرمادي') where service = 'tow_city';
  assert v_n = 2, 'التوفّرُ لا يرى المزوّدَين: ' || coalesce(v_n::text, 'null');
  select state into v_st from fix_availability('الرمادي') where service = 'battery_jump';
  assert v_st = 'none', 'خدمةٌ بلا مزوّدٍ أُعلنت متوفّرة: ' || v_st;

  -- ── العميلُ يطلب ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);

  -- AC-06: سطحةٌ بلا وجهةِ إنزالٍ تُردّ.
  v_caught := false;
  begin
    perform fix_create(jsonb_build_object(
      'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط'));
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-06: قُبلت سطحةٌ بلا مكان إنزال';

  select id, human_ref into v_req, v_ref from fix_create(jsonb_build_object(
    'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط',
    'lat', 33.4258, 'lng', 43.3012, 'loc_precision', 'pin',
    'dropoff_text', 'كراج التأميم', 'vehicle_text', 'كيا سيراتو ٢٠١٤',
    'idem', 'guard-key-1'));
  assert v_req is not null, 'الطلبُ لم يُنشأ';
  assert v_ref like 'ص-%', 'المرجعُ غيرُ مقروء: ' || coalesce(v_ref, 'null');
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'submitted', 'الطلبُ لم يُرسَل: ' || v_st;

  -- AC-20: المفتاحُ نفسُه لا يُنشئ طلباً ثانياً.
  perform fix_create(jsonb_build_object(
    'service', 'tow_city', 'city', 'الرمادي', 'area_text', 'حي الضباط',
    'lat', 33.4258, 'lng', 43.3012, 'dropoff_text', 'كراج التأميم',
    'idem', 'guard-key-1'));
  select count(*) into v_n from fix_requests where customer_id = v_cust;
  assert v_n = 1, 'AC-20: الضغطةُ المكرّرةُ أنشأت ' || v_n || ' طلباً';

  -- ── العمليّات تُسند ──
  perform set_config('request.jwt.claims', '{}', true);
  perform fix_advance(v_req, 'searching', 'فحص');
  v_o1 := fix_offer(v_req, v_p1);
  v_o2 := fix_offer(v_req, v_p2);
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'offered', 'الطلبُ لم يُعرض: ' || v_st;

  -- AC-29: مزوّدُ الفلوجة لا يُسند إليه طلبُ الرمادي.
  v_caught := false;
  begin
    perform fix_offer(v_req, v_p3);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-29: أُسند طلبُ الرمادي إلى مزوّدٍ يغطّي الفلوجة وحدَها';

  -- ── AC-10: واحدٌ يقبل ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  assert fix_claim(v_o1) = 'accepted', 'المزوّدُ الأوّلُ لم يقبل';

  perform set_config('request.jwt.claims', json_build_object('sub', v_own2)::text, true);
  v_caught := false;
  begin
    perform fix_claim(v_o2);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-10: مزوّدان قبِلا الطلبَ نفسَه';
  select provider_id into v_who from fix_requests where id = v_req;
  assert v_who = v_p1, 'AC-10: الطلبُ نُسب لغير القابل';
  select count(*) into v_n from fix_offers where request_id = v_req and status = 'accepted';
  assert v_n = 1, 'AC-10: عروضٌ مقبولةٌ أكثرُ من واحد: ' || v_n;

  -- ── AC-12: غريبٌ لا يحرّك طلباً ──
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  v_caught := false;
  begin
    perform fix_advance(v_req, 'en_route');
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-12: غريبٌ حرّك طلباً ليس له';

  -- ── التنفيذ ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  perform fix_advance(v_req, 'en_route');
  perform fix_advance(v_req, 'arrived');
  perform fix_advance(v_req, 'in_progress');

  -- القفزُ الممنوع: من submitted إلى completed (بند ١٠.١). نُجرّبه عكسيّاً:
  -- محاولةُ المزوّدِ إغلاقَ الطلب من حالةٍ لا تسمح.
  v_caught := false;
  begin
    perform fix_advance(v_req, 'closed');
  exception when others then v_caught := true;
  end;
  assert v_caught, 'المزوّدُ أغلق الطلبَ مباشرةً';

  -- ── AC-13 و AC-17: عرضُ سعرٍ مفصّلٍ بأعدادٍ صحيحة ──
  v_caught := false;
  begin
    perform fix_quote_add(v_req, '[{"label":"أجرة","amount_iqd":"12.5"}]'::jsonb);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-17: قُبل مبلغٌ عشريّ';

  select id, version, total_iqd into v_q, v_qv, v_qt from fix_quote_add(
    v_req,
    '[{"label":"أجرة السطحة","amount_iqd":25000},{"label":"مسافة زائدة","amount_iqd":5000}]'::jsonb,
    'سحبٌ إلى كراج التأميم');
  assert v_qt = 30000, 'المجموعُ خاطئ: ' || v_qt;
  assert v_qv = 1, 'رقمُ النسخة خاطئ: ' || v_qv;
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'awaiting_extra', 'السعرُ الجديدُ لم يوقف الشغلَ للموافقة: ' || v_st;

  -- الموافقةُ لصاحب الطلب لا للمزوّد.
  v_caught := false;
  begin
    perform fix_quote_answer(v_q, true);
  exception when others then v_caught := true;
  end;
  assert v_caught, 'AC-13: المزوّدُ وافق على عرضِ نفسِه';

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);
  assert fix_quote_answer(v_q, true) = 'approved', 'العميلُ لم يستطع الموافقة';
  select total_iqd, status into v_qt, v_st from fix_requests where id = v_req;
  assert v_qt = 30000, 'المبلغُ لم يُثبَّت على الطلب';
  assert v_st = 'in_progress', 'الشغلُ لم يُستأنف بعد الموافقة: ' || v_st;

  -- ── الإنهاءُ والتقييم ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_own1)::text, true);
  perform fix_advance(v_req, 'completed');
  select jobs_done into v_n from fix_providers where id = v_p1;
  assert v_n = 1, 'عدّادُ إنجاز المزوّد لم يرتفع: ' || v_n;

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust)::text, true);
  perform fix_rate(v_req, 5::smallint, 'وصل بسرعة');
  perform fix_advance(v_req, 'closed');
  select status into v_st from fix_requests where id = v_req;
  assert v_st = 'closed', 'الطلبُ لم يُغلق: ' || v_st;

  -- السجلُّ كاملٌ: كلُّ انتقالٍ مكتوب.
  select count(*) into v_n from fix_events where request_id = v_req;
  assert v_n >= 7, 'سجلُّ الانتقالات ناقص: ' || v_n || ' حدثاً';

  perform set_config('request.jwt.claims', '', true);
  raise exception 'ROLLBACK_FIXTURES';
exception when others then
  if sqlerrm <> 'ROLLBACK_FIXTURES' then raise; end if;
end $guard$;

commit;
