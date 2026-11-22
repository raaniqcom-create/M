-- ═══ «الصيانة التقنية» — آلةُ الحالات والصلاحيّات ═════════════════════════
--
-- الجداولُ في `20261122_fix_core.sql`. وهذا ما يحرسها: مَن يحرّك الطلبَ،
-- وإلى أين، وبأيّ شرط. والقاعدةُ هي الحارس لا الواجهة — «RBAC فعلي على
-- الخادم، ولا يكفي إخفاء الأزرار» (بند ٤ من الوثيقة).
--
-- ── ثلاثُ ضماناتٍ يُبنى عليها الباقي ────────────────────────────────────
--
--   ١. **لا انتقالَ خارجَ الجدول.** `fix_advance` تحمل مصفوفةَ (من، إلى،
--      الدور) وترفض ما عداها. فالمزوّدُ لا يقفز من submitted إلى completed،
--      والعميلُ لا يعتمد سعرَ نفسِه (AC-12، بند ١٠.١).
--
--   ٢. **قابلٌ واحدٌ لا اثنان.** `fix_claim` تحدّث الطلبَ بشرط `status =
--      'offered'`؛ فمن يصل ثانياً لا يجد صفّاً يحدّثه فيُردّ بوضوح (AC-10).
--
--   ٣. **الضغطةُ المكرّرةُ لا تكرّر.** `idem_key` فريدٌ لكلّ (طلب، مفتاح)،
--      وإعادةُ النداء بالمفتاح نفسِه تُرجع الحالةَ ولا تُنشئ حدثاً (AC-20).
begin;

-- ── ٠ · بابُ الآلة ───────────────────────────────────────────────────────
--
-- **وهذه الدالّةُ هي ما يجعل البقيّةَ تعمل.** الحارسان أدناه يردّان كلَّ
-- كتابةٍ على `status` و`provider_id` و`jobs_done` إلى قيمتها القديمة — وهو
-- المقصود حين تأتي الكتابةُ من متصفّح. لكنّ `fix_advance` تكتب على الأعمدة
-- نفسِها، وهي `security definer` فلا يغيّر ذلك `auth.uid()`: الحارسُ يراها
-- عميلاً عاديّاً فيبطل عملَها بصمت.
--
-- فتُعلن الآلةُ عن نفسِها برايةٍ عمرُها المعاملةُ الواحدة (`set_config` بـ
-- `is_local = true`)، والحارسُ يُفسح لها. والرايةُ تُحفظ وتُعاد عند الخروج
-- لأنّ الدوالَّ تنادي بعضَها (`fix_create` ← `fix_advance`)، فرفعُها مرّتين
-- وإنزالُها مرّةً كان سيفتح البابَ على مصراعيه لبقيّة المعاملة.
create or replace function public.fix_machine_on()
returns boolean language sql stable as $$
  select coalesce(current_setting('fix.machine', true), '') = 'on';
$$;

-- ── ١ · حارسُ المزوّد: لا أحدَ يعتمد نفسَه ───────────────────────────────
create or replace function public.fix_providers_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare admin boolean;
begin
  new.name := btrim(new.name);
  if fix_machine_on() then return new; end if;
  -- auth.uid() فارغٌ في سكربتات الخدمة والترحيلات — وتلك تمرّ.
  admin := auth.uid() is null or fix_is_admin(auth.uid());
  if admin then return new; end if;

  if tg_op = 'INSERT' then
    new.owner_id   := auth.uid();
    new.status     := 'pending';
    new.verified_at := null; new.verified_by := null; new.admin_note := null;
    new.jobs_done  := 0; new.rating_sum := 0; new.rating_n := 0;
    new.availability := 'offline';
  else
    -- صاحبُها يغيّر دوامَه وحضورَه وبياناتِه، ولا يغيّر اعتمادَه ولا تقييمَه.
    new.owner_id   := old.owner_id;
    new.status     := old.status;
    new.verified_at := old.verified_at; new.verified_by := old.verified_by;
    new.admin_note := old.admin_note;
    new.jobs_done  := old.jobs_done;
    new.rating_sum := old.rating_sum; new.rating_n := old.rating_n;
  end if;
  return new;
end $$;
drop trigger if exists fix_providers_guard_trg on public.fix_providers;
create trigger fix_providers_guard_trg before insert or update on public.fix_providers
  for each row execute function public.fix_providers_guard();

-- ── ٢ · حارسُ الطلب: الحالةُ لا تُكتب يدويّاً ────────────────────────────
--
-- العمودُ `status` يتحرّك بـ`fix_advance` وحدَها، وهي `security definer`
-- فتعمل بدور مالكها ويمرّ تحديثُها. وكلُّ كتابةٍ أخرى تُردّ إلى القديم،
-- فلا يُعلن أحدٌ طلبَه «مكتملاً» من المتصفّح.
create or replace function public.fix_requests_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare admin boolean;
begin
  if fix_machine_on() then return new; end if;
  admin := auth.uid() is null or fix_is_admin(auth.uid());

  if tg_op = 'INSERT' then
    if not admin then
      new.customer_id := auth.uid();
      new.status      := 'draft';
      new.provider_id := null;
      new.total_iqd   := null;
      new.paid_at     := null;
      new.rating      := null; new.review := null;
    end if;
    if new.human_ref is null or btrim(new.human_ref) = '' then
      new.human_ref := fix_next_ref();
    end if;
    return new;
  end if;

  -- التحديث: الأعمدةُ الحسّاسةُ تُردّ لمن ليس إدارةً.
  if not admin then
    new.customer_id := old.customer_id;
    new.human_ref   := old.human_ref;
    new.status      := old.status;
    new.provider_id := old.provider_id;
    new.total_iqd   := old.total_iqd;
    new.paid_at     := old.paid_at;
    new.submitted_at := old.submitted_at;
    new.closed_at   := old.closed_at;
    -- التقييمُ لصاحب الطلب وحدَه، وبعد الإنجاز.
    if new.rating is distinct from old.rating or new.review is distinct from old.review then
      if auth.uid() is distinct from old.customer_id
         or old.status not in ('completed', 'closed') then
        new.rating := old.rating; new.review := old.review;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists fix_requests_guard_trg on public.fix_requests;
create trigger fix_requests_guard_trg before insert or update on public.fix_requests
  for each row execute function public.fix_requests_guard();

-- ── ٣ · آلةُ الحالات ─────────────────────────────────────────────────────
create or replace function public.fix_advance(
  p_request uuid,
  p_to      text,
  p_reason  text default null,
  p_idem    text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare
  r      public.fix_requests;
  v_uid  uuid := auth.uid();
  v_role text;
  v_ok   boolean;
  v_prev text;
begin
  -- القفلُ قبل القراءة: طلبان متزامنان على الصفّ نفسِه يصطفّان.
  select * into r from fix_requests where id = p_request for update;
  if not found then
    raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002';
  end if;

  if v_uid is null then
    v_role := 'system';
  elsif fix_is_admin(v_uid) then
    v_role := 'admin';
  elsif r.customer_id = v_uid then
    v_role := 'customer';
  elsif r.provider_id is not null and manages_fix(r.provider_id, v_uid) then
    v_role := 'provider';
  else
    raise exception 'لا صلاحيّةَ لك على هذا الطلب' using errcode = '42501';
  end if;

  -- إعادةُ الإرسال بالمفتاح نفسِه: تُرجع الحالةَ ولا تفعل شيئاً.
  if p_idem is not null
     and exists (select 1 from fix_events e where e.request_id = p_request and e.idem_key = p_idem) then
    return r.status;
  end if;

  if r.status = p_to then
    return r.status;
  end if;

  -- جدولُ الانتقالات. كلُّ سطرٍ: (من، إلى، الدور الذي يملك الحركة).
  -- وما ليس في الجدول ممنوعٌ بالتعريف — لا استثناءَ ضمنيّ.
  select true into v_ok from (values
      -- إنشاءٌ وفرز
      ('draft',             'submitted',         'customer'),
      ('draft',             'cancelled',         'customer'),
      ('submitted',         'triaging',          'admin'),
      ('submitted',         'triaging',          'system'),
      ('submitted',         'searching',         'admin'),
      ('submitted',         'searching',         'system'),
      ('submitted',         'awaiting_quote',    'admin'),
      ('submitted',         'awaiting_quote',    'system'),
      ('submitted',         'unavailable',       'admin'),
      ('submitted',         'unavailable',       'system'),
      ('submitted',         'cancelled',         'customer'),
      ('submitted',         'cancelled',         'admin'),
      ('triaging',          'searching',         'admin'),
      ('triaging',          'awaiting_quote',    'admin'),
      ('triaging',          'unavailable',       'admin'),
      ('triaging',          'cancelled',         'admin'),
      ('triaging',          'cancelled',         'customer'),
      -- عرضُ سعرٍ قبل الإسناد (الخدماتُ من نوع quote)
      ('awaiting_quote',    'awaiting_customer', 'admin'),
      ('awaiting_quote',    'awaiting_customer', 'provider'),
      ('awaiting_quote',    'cancelled',         'admin'),
      ('awaiting_quote',    'cancelled',         'customer'),
      ('awaiting_customer', 'searching',         'customer'),
      ('awaiting_customer', 'searching',         'admin'),
      ('awaiting_customer', 'cancelled',         'customer'),
      ('awaiting_customer', 'cancelled',         'admin'),
      -- البحثُ والعرضُ على المزوّدين
      ('searching',         'offered',           'admin'),
      ('searching',         'offered',           'system'),
      ('searching',         'unavailable',       'admin'),
      ('searching',         'unavailable',       'system'),
      ('searching',         'cancelled',         'customer'),
      ('searching',         'cancelled',         'admin'),
      ('offered',           'searching',         'admin'),
      ('offered',           'searching',         'system'),
      ('offered',           'unavailable',       'admin'),
      ('offered',           'cancelled',         'admin'),
      ('offered',           'cancelled',         'customer'),
      -- التنفيذ. و«accepted» لا تُكتب هنا: مدخلُها `fix_claim` وحدَها.
      ('accepted',          'en_route',          'provider'),
      ('accepted',          'searching',         'admin'),
      ('accepted',          'cancelled',         'admin'),
      ('accepted',          'cancelled',         'customer'),
      ('accepted',          'cancelled',         'provider'),
      ('en_route',          'arrived',           'provider'),
      ('en_route',          'searching',         'admin'),
      ('en_route',          'cancelled',         'admin'),
      ('en_route',          'cancelled',         'customer'),
      ('en_route',          'cancelled',         'provider'),
      ('arrived',           'in_progress',       'provider'),
      ('arrived',           'cancelled',         'admin'),
      ('arrived',           'cancelled',         'provider'),
      ('in_progress',       'awaiting_extra',    'provider'),
      ('in_progress',       'awaiting_parts',    'provider'),
      ('in_progress',       'completed',         'provider'),
      ('in_progress',       'completed',         'admin'),
      ('in_progress',       'disputed',          'customer'),
      ('in_progress',       'disputed',          'admin'),
      ('awaiting_extra',    'in_progress',       'customer'),
      ('awaiting_extra',    'in_progress',       'admin'),
      ('awaiting_extra',    'cancelled',         'customer'),
      ('awaiting_extra',    'cancelled',         'admin'),
      ('awaiting_extra',    'disputed',          'customer'),
      ('awaiting_parts',    'in_progress',       'provider'),
      ('awaiting_parts',    'cancelled',         'admin'),
      ('awaiting_parts',    'cancelled',         'customer'),
      -- الإغلاق
      ('completed',         'closed',            'customer'),
      ('completed',         'closed',            'admin'),
      ('completed',         'closed',            'system'),
      ('completed',         'disputed',          'customer'),
      ('completed',         'disputed',          'admin'),
      ('disputed',          'resolved',          'admin'),
      ('disputed',          'closed',            'admin'),
      ('resolved',          'closed',            'admin'),
      -- طريقٌ مسدود يُعاد فتحُه من العمليّات
      ('unavailable',       'searching',         'admin'),
      ('unavailable',       'cancelled',         'admin'),
      ('unavailable',       'cancelled',         'customer')
    ) as t(f, s, who)
   where t.f = r.status and t.s = p_to and t.who = v_role
   limit 1;

  if v_ok is not true then
    raise exception 'انتقالٌ غيرُ مسموح: % ← % بدور %', r.status, p_to, v_role
      using errcode = '22023';
  end if;

  v_prev := coalesce(current_setting('fix.machine', true), '');
  perform set_config('fix.machine', 'on', true);

  update fix_requests
     set status       = p_to,
         submitted_at = case when p_to = 'submitted' then now() else submitted_at end,
         closed_at    = case when p_to in ('closed', 'cancelled', 'unavailable') then now() else closed_at end,
         cancel_reason = case when p_to = 'cancelled' then coalesce(p_reason, cancel_reason) else cancel_reason end,
         -- إعادةُ الإسناد تُفرغ المزوّدَ: الطلبُ يعود إلى غرفة العمليّات
         -- ولا يبقى منسوباً لمن تركه (بند ١٠.١ — REASSIGNING).
         provider_id  = case when p_to in ('searching', 'triaging') then null else provider_id end
   where id = p_request;

  -- العرضُ المفتوحُ يُسحب حين يعود الطلبُ للبحث أو ينتهي.
  if p_to in ('searching', 'cancelled', 'unavailable', 'triaging') then
    update fix_offers set status = 'withdrawn', answered_at = now()
     where request_id = p_request and status = 'offered';
  end if;

  -- إنجازٌ محسوب: عدّادُ المزوّد يرتفع مرّةً واحدةً عند الإكمال.
  if p_to = 'completed' and r.provider_id is not null then
    update fix_providers set jobs_done = jobs_done + 1 where id = r.provider_id;
  end if;

  insert into fix_events (request_id, from_status, to_status, actor_id, actor_role, reason, idem_key)
  values (p_request, r.status, p_to, v_uid, v_role, p_reason, p_idem);

  perform set_config('fix.machine', v_prev, true);
  return p_to;
end $$;
revoke all on function public.fix_advance(uuid, text, text, text) from public;
grant execute on function public.fix_advance(uuid, text, text, text) to authenticated, service_role;

-- ── ٤ · الإنشاء: نداءٌ واحدٌ يتحقّق ثمّ يرسل ─────────────────────────────
--
-- حمولةٌ واحدةٌ بدل عشرين وسيطاً، وكلُّ تحقّقٍ هنا لا في المتصفّح.
create or replace function public.fix_create(p jsonb)
returns table (id uuid, human_ref text, status text)
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_service public.fix_services;
  v_city    text := btrim(coalesce(p->>'city', ''));
  v_id      uuid;
  v_ref     text;
  v_idem    text := nullif(btrim(coalesce(p->>'idem', '')), '');
  v_prev    public.fix_requests;
begin
  if v_uid is null then
    raise exception 'سجّل دخولك قبل إرسال الطلب' using errcode = '42501';
  end if;
  if not fix_flag('fix_enabled') and not fix_is_admin(v_uid) then
    raise exception 'قسمُ الصيانة غيرُ مفتوحٍ بعد' using errcode = '22023';
  end if;

  select * into v_service from fix_services where slug = p->>'service' and active;
  if not found then
    raise exception 'خدمةٌ غيرُ معروفة' using errcode = '22023';
  end if;
  if v_service.category = 'road' and not fix_flag('fix_emergency_enabled') then
    raise exception 'فزعةُ الطريق غيرُ مفعّلةٍ حالياً' using errcode = '22023';
  end if;
  if v_service.category = 'workshop' and not fix_flag('fix_workshop_enabled') then
    raise exception 'حجزُ الورش غيرُ مفعّلٍ بعد' using errcode = '22023';
  end if;
  if v_city = '' then
    raise exception 'حدّد المدينة' using errcode = '22023';
  end if;

  -- السطحةُ بلا وجهةِ إنزالٍ ليست طلباً مكتملاً (AC-06).
  if v_service.slug in ('tow_city', 'tow_intercity', 'accident_tow')
     and nullif(btrim(coalesce(p->>'dropoff_text', '')), '') is null then
    raise exception 'وين تريد ننزّل السيارة؟ حدّد مكان الإنزال' using errcode = '22023';
  end if;

  -- موقعٌ ما: إحداثيّاتٌ أو وصفٌ مكتوب. ولا يُقبل طلبٌ بلا الاثنين (AC-04).
  if (p->>'lat') is null and nullif(btrim(coalesce(p->>'area_text', '')), '') is null then
    raise exception 'وين واقف هسه؟ حدّد مكانك أو اكتب العنوان' using errcode = '22023';
  end if;

  -- إعادةُ الإرسال: المفتاحُ نفسُه يُرجع الطلبَ الأوّل لا طلباً ثانياً (AC-20).
  if v_idem is not null then
    select r.* into v_prev from fix_requests r
      join fix_events e on e.request_id = r.id and e.idem_key = v_idem and e.to_status = 'submitted'
     where r.customer_id = v_uid
     limit 1;
    if found then
      return query select v_prev.id, v_prev.human_ref, v_prev.status;
      return;
    end if;
  end if;

  v_ref := fix_next_ref();

  insert into fix_requests (
    human_ref, customer_id, service, vehicle_id, vehicle_text, city, district, area_text,
    lat, lng, loc_precision, road_name, landmark, direction, instructions,
    dropoff_text, dropoff_lat, dropoff_lng, dropoff_city,
    answers, notes, contact_phone, injuries, priority, status
  ) values (
    v_ref, v_uid, v_service.slug,
    nullif(p->>'vehicle_id', '')::uuid,
    nullif(btrim(coalesce(p->>'vehicle_text', '')), ''),
    v_city,
    nullif(btrim(coalesce(p->>'district', '')), ''),
    nullif(btrim(coalesce(p->>'area_text', '')), ''),
    (p->>'lat')::double precision, (p->>'lng')::double precision,
    coalesce(nullif(p->>'loc_precision', ''), 'none'),
    nullif(btrim(coalesce(p->>'road_name', '')), ''),
    nullif(btrim(coalesce(p->>'landmark', '')), ''),
    nullif(btrim(coalesce(p->>'direction', '')), ''),
    nullif(btrim(coalesce(p->>'instructions', '')), ''),
    nullif(btrim(coalesce(p->>'dropoff_text', '')), ''),
    (p->>'dropoff_lat')::double precision, (p->>'dropoff_lng')::double precision,
    nullif(btrim(coalesce(p->>'dropoff_city', '')), ''),
    coalesce(p->'answers', '{}'::jsonb),
    nullif(btrim(coalesce(p->>'notes', '')), ''),
    -- رقمُ الحساب هو الافتراض، وما يكتبه العميلُ يعلوه إن كان رقماً عراقيّاً.
    coalesce(
      (select x from (select nullif(btrim(coalesce(p->>'contact_phone', '')), '') as x) s
        where s.x ~ '^07[0-9]{9}$'),
      fix_my_phone()
    ),
    coalesce((p->>'injuries')::boolean, false),
    -- إصاباتٌ = أولويّةٌ قصوى. والواجهةُ تعرض تحذيرَ الطوارئ قبل هذا (AC-22).
    case when coalesce((p->>'injuries')::boolean, false) then 1 else 2 end,
    'draft'
  ) returning fix_requests.id into v_id;

  perform fix_advance(v_id, 'submitted', null, v_idem);

  return query select r.id, r.human_ref, r.status from fix_requests r where r.id = v_id;
end $$;
revoke all on function public.fix_create(jsonb) from public;
grant execute on function public.fix_create(jsonb) to authenticated, service_role;

-- ── ٥ · العرضُ على مزوّد، والقبولُ الواحد ────────────────────────────────
create or replace function public.fix_offer(p_request uuid, p_provider uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r      public.fix_requests;
  pv     public.fix_providers;
  v_id   uuid;
  v_min  int := greatest(1, least(coalesce(fix_cfg('fix_offer_minutes', '7')::int, 7), 120));
begin
  if not fix_is_admin(auth.uid()) and auth.uid() is not null then
    raise exception 'الإسنادُ من غرفة العمليّات' using errcode = '42501';
  end if;

  select * into r from fix_requests where id = p_request for update;
  if not found then raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002'; end if;

  select * into pv from fix_providers where id = p_provider;
  if not found then raise exception 'المزوّدُ غيرُ موجود' using errcode = 'P0002'; end if;
  -- مزوّدٌ غيرُ معتمدٍ لا يُسند إليه شيء (AC-08).
  if pv.status <> 'approved' then
    raise exception 'المزوّدُ غيرُ معتمد' using errcode = '22023';
  end if;
  -- ولا خارجَ تغطيته (AC-29).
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
revoke all on function public.fix_offer(uuid, uuid) from public;
grant execute on function public.fix_offer(uuid, uuid) to authenticated, service_role;

/** قبولُ المزوّد. **واحدٌ يفوز**: التحديثُ مشروطٌ بأن الطلبَ ما زال معروضاً. */
create or replace function public.fix_claim(p_offer uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  o       public.fix_offers;
  v_rows  int;
  v_prev  text;
begin
  select * into o from fix_offers where id = p_offer for update;
  if not found then raise exception 'العرضُ غيرُ موجود' using errcode = 'P0002'; end if;
  if not manages_fix(o.provider_id) then
    raise exception 'هذا العرضُ ليس لك' using errcode = '42501';
  end if;
  if o.status <> 'offered' then
    raise exception 'هذا العرضُ لم يعد مفتوحاً' using errcode = '22023';
  end if;
  if o.expires_at < now() then
    update fix_offers set status = 'expired', answered_at = now() where id = p_offer;
    raise exception 'انتهت مهلةُ القبول' using errcode = '22023';
  end if;

  v_prev := coalesce(current_setting('fix.machine', true), '');
  perform set_config('fix.machine', 'on', true);

  -- **الشرطُ هو الضمانة.** الثاني لا يجد صفّاً حالتُه offered فلا يحدّث شيئاً.
  update fix_requests
     set status = 'accepted', provider_id = o.provider_id
   where id = o.request_id and status = 'offered';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    update fix_offers set status = 'withdrawn', answered_at = now() where id = p_offer;
    perform set_config('fix.machine', v_prev, true);
    raise exception 'سبقك غيرُك إلى هذا الطلب' using errcode = '40001';
  end if;

  update fix_offers set status = 'accepted', answered_at = now() where id = p_offer;
  update fix_offers set status = 'withdrawn', answered_at = now()
   where request_id = o.request_id and id <> p_offer and status = 'offered';

  insert into fix_events (request_id, from_status, to_status, actor_id, actor_role, reason)
  values (o.request_id, 'offered', 'accepted', auth.uid(), 'provider', null);

  perform set_config('fix.machine', v_prev, true);
  return 'accepted';
end $$;
revoke all on function public.fix_claim(uuid) from public;
grant execute on function public.fix_claim(uuid) to authenticated, service_role;

/** رفضُ المزوّد — الطلبُ يعود للبحث لا يسقط (AC-11). */
create or replace function public.fix_decline(p_offer uuid, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  o      public.fix_offers;
  v_prev text;
begin
  select * into o from fix_offers where id = p_offer for update;
  if not found then raise exception 'العرضُ غيرُ موجود' using errcode = 'P0002'; end if;
  if not manages_fix(o.provider_id) then
    raise exception 'هذا العرضُ ليس لك' using errcode = '42501';
  end if;
  if o.status <> 'offered' then return o.status; end if;

  v_prev := coalesce(current_setting('fix.machine', true), '');
  perform set_config('fix.machine', 'on', true);

  update fix_offers set status = 'declined', reason = p_reason, answered_at = now()
   where id = p_offer;

  -- لا عرضَ مفتوحٌ آخر ⇒ الطلبُ يعود إلى غرفة العمليّات.
  if not exists (select 1 from fix_offers f
                  where f.request_id = o.request_id and f.status = 'offered') then
    update fix_requests set status = 'searching', provider_id = null
     where id = o.request_id and status = 'offered';
    insert into fix_events (request_id, from_status, to_status, actor_id, actor_role, reason)
    select o.request_id, 'offered', 'searching', auth.uid(), 'provider', p_reason
     where exists (select 1 from fix_requests where id = o.request_id and status = 'searching');
  end if;

  perform set_config('fix.machine', v_prev, true);
  return 'declined';
end $$;
revoke all on function public.fix_decline(uuid, text) from public;
grant execute on function public.fix_decline(uuid, text) to authenticated, service_role;

-- ── ٦ · عروضُ السعر: نسخةٌ جديدةٌ لكلّ تعديل ─────────────────────────────
--
-- «كل تحديث لسعر الطلب ينشئ نسخة عرض جديدة ولا يعدل العرض الذي وافق عليه
-- العميل بصمت» (بند ١٠.٢، AC-13، AC-28).
create or replace function public.fix_quote_add(
  p_request uuid, p_breakdown jsonb, p_note text default null)
returns table (id uuid, version smallint, total_iqd integer)
language plpgsql security definer set search_path = public as $$
declare
  r      public.fix_requests;
  v_role text;
  v_ver  smallint;
  v_tot  integer;
  v_id   uuid;
  v_item jsonb;
begin
  select * into r from fix_requests where id = p_request for update;
  if not found then raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002'; end if;

  if fix_is_admin(auth.uid()) then v_role := 'admin';
  elsif r.provider_id is not null and manages_fix(r.provider_id) then v_role := 'provider';
  else raise exception 'عرضُ السعر من المزوّد أو الإدارة' using errcode = '42501';
  end if;

  if jsonb_typeof(p_breakdown) <> 'array' or jsonb_array_length(p_breakdown) = 0 then
    raise exception 'التفصيلُ مطلوب — لا مبلغَ بلا بنود' using errcode = '22023';
  end if;

  -- أعدادٌ صحيحةٌ موجبة، بالدينار (AC-17). والمجموعُ يُحسب هنا لا يُرسَل.
  v_tot := 0;
  for v_item in select * from jsonb_array_elements(p_breakdown) loop
    if nullif(btrim(coalesce(v_item->>'label', '')), '') is null then
      raise exception 'كلُّ بندٍ يحتاج اسماً' using errcode = '22023';
    end if;
    if (v_item->>'amount_iqd') is null or (v_item->>'amount_iqd') !~ '^[0-9]{1,9}$' then
      raise exception 'المبلغُ بالدينار عدداً صحيحاً موجباً: %', coalesce(v_item->>'amount_iqd', 'فارغ')
        using errcode = '22023';
    end if;
    v_tot := v_tot + (v_item->>'amount_iqd')::integer;
  end loop;

  select coalesce(max(q.version), 0)::smallint + 1 into v_ver
    from fix_quotes q where q.request_id = p_request;

  -- النسخُ السابقةُ المعلّقةُ تُستبدل. والمعتمَدةُ تبقى كما هي — سجلٌّ لا يُمسّ.
  update fix_quotes set status = 'superseded'
   where request_id = p_request and status = 'pending';

  insert into fix_quotes (request_id, version, provider_id, author_role, breakdown, total_iqd, note)
  values (p_request, v_ver, r.provider_id, v_role, p_breakdown, v_tot, p_note)
  returning fix_quotes.id into v_id;

  -- السعرُ الجديدُ أثناء الشغل يوقفه حتّى يوافق العميل.
  if r.status = 'in_progress' then
    perform fix_advance(p_request, 'awaiting_extra', 'عرضُ سعرٍ جديد #' || v_ver);
  elsif r.status in ('awaiting_quote', 'triaging') then
    perform fix_advance(p_request, 'awaiting_customer', 'عرضُ سعر #' || v_ver);
  end if;

  return query select v_id, v_ver, v_tot;
end $$;
revoke all on function public.fix_quote_add(uuid, jsonb, text) from public;
grant execute on function public.fix_quote_add(uuid, jsonb, text) to authenticated, service_role;

/** موافقةُ العميل أو رفضُه. والموافقةُ تُختم بوقتها ومصدرها (AC-14). */
create or replace function public.fix_quote_answer(p_quote uuid, p_approve boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  q public.fix_quotes;
  r public.fix_requests;
  v_prev text;
begin
  select * into q from fix_quotes where id = p_quote for update;
  if not found then raise exception 'العرضُ غيرُ موجود' using errcode = 'P0002'; end if;
  select * into r from fix_requests where id = q.request_id;

  if r.customer_id is distinct from auth.uid() and not fix_is_admin(auth.uid()) then
    raise exception 'الموافقةُ لصاحب الطلب' using errcode = '42501';
  end if;
  if q.status <> 'pending' then
    raise exception 'هذا العرضُ أُجيب عليه سلفاً' using errcode = '22023';
  end if;
  if q.expires_at is not null and q.expires_at < now() then
    update fix_quotes set status = 'expired' where id = p_quote;
    raise exception 'انتهت صلاحيّةُ العرض' using errcode = '22023';
  end if;

  v_prev := coalesce(current_setting('fix.machine', true), '');
  perform set_config('fix.machine', 'on', true);

  update fix_quotes set status = case when p_approve then 'approved' else 'rejected' end,
                        answered_at = now()
   where id = p_quote;

  if p_approve then
    update fix_requests set total_iqd = q.total_iqd where id = q.request_id;
    if r.status = 'awaiting_extra' then
      perform fix_advance(q.request_id, 'in_progress', 'وافق العميلُ على العرض #' || q.version);
    elsif r.status = 'awaiting_customer' then
      perform fix_advance(q.request_id, 'searching', 'وافق العميلُ على العرض #' || q.version);
    end if;
  end if;

  perform set_config('fix.machine', v_prev, true);
  return case when p_approve then 'approved' else 'rejected' end;
end $$;
revoke all on function public.fix_quote_answer(uuid, boolean) from public;
grant execute on function public.fix_quote_answer(uuid, boolean) to authenticated, service_role;

/** التقييمُ بعد الإنجاز — يرفع معدّلَ المزوّد مرّةً واحدة. */
create or replace function public.fix_rate(p_request uuid, p_rating smallint, p_review text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.fix_requests;
  v_prev text;
begin
  select * into r from fix_requests where id = p_request for update;
  if not found then raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002'; end if;
  if r.customer_id is distinct from auth.uid() then
    raise exception 'التقييمُ لصاحب الطلب' using errcode = '42501';
  end if;
  if r.status not in ('completed', 'closed') then
    raise exception 'التقييمُ بعد انتهاء الخدمة' using errcode = '22023';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'التقييمُ من ١ إلى ٥' using errcode = '22023';
  end if;
  if r.rating is not null then
    raise exception 'قيّمت هذا الطلبَ سلفاً' using errcode = '22023';
  end if;

  v_prev := coalesce(current_setting('fix.machine', true), '');
  perform set_config('fix.machine', 'on', true);

  update fix_requests set rating = p_rating, review = nullif(btrim(coalesce(p_review, '')), '')
   where id = p_request;
  if r.provider_id is not null then
    update fix_providers set rating_sum = rating_sum + p_rating, rating_n = rating_n + 1
     where id = r.provider_id;
  end if;

  perform set_config('fix.machine', v_prev, true);
end $$;
revoke all on function public.fix_rate(uuid, smallint, text) from public;
grant execute on function public.fix_rate(uuid, smallint, text) to authenticated, service_role;

commit;
