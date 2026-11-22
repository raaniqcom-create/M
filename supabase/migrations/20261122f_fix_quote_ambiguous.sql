-- ═══ `fix_quote_add`: «column reference "id" is ambiguous» ═══════════════
--
-- أمسكه فحصُ الدورة الكاملة (`scripts/test-fix-flow.mjs`) بعد ستّةٍ وعشرين
-- فحصاً أخضر، عند أوّل عرض سعر:
--
--     42702 · column reference "id" is ambiguous
--     It could refer to either a PL/pgSQL variable or a table column.
--
-- والسببُ سطرٌ واحد. الدالّةُ `returns table (id uuid, …)`، وأعمدةُ المخرَج
-- في PL/pgSQL **متغيّراتٌ في النطاق**. فـ:
--
--     select * into r from fix_requests where id = p_request for update;
--
-- لم يعد فيها `id` عمودَ الجدول وحدَه.
--
-- ولم تسقط أختُها `fix_create` — وفيها `id` مخرَجاً كذلك — لأنّ كلَّ إشاراتها
-- مؤهَّلةٌ بالمصادفة (`r.id`, `e.request_id`). وهذا بعينُه ما يجعل العلّةَ
-- خبيثة: تنام حتّى يُكتب سطرٌ غيرُ مؤهَّلٍ في دالّةٍ من هذا الصنف.
--
-- فالإصلاحُ شيئان: تأهيلُ السطر، و`#variable_conflict use_column` في
-- الدالّتين اللتين تردّان جدولاً — فالعمودُ يفوز عند أيّ تشابهٍ لاحق،
-- ومتغيّراتُ هذا الملفّ كلُّها مسبوقةٌ بـ`v_`/`p_` فلا شيءَ يُظلَّل.
--
-- ولا يُعدَّل `20261122b_fix_flow.sql`: مسجَّلٌ مطبَّقاً، وتحريرُه يجعل الملفَّ
-- يكذب على السجلّ. التصحيحُ يأتي ترحيلاً تالياً دائماً.
begin;

create or replace function public.fix_quote_add(
  p_request uuid, p_breakdown jsonb, p_note text default null)
returns table (id uuid, version smallint, total_iqd integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  r      public.fix_requests;
  v_role text;
  v_ver  smallint;
  v_tot  integer;
  v_id   uuid;
  v_item jsonb;
begin
  select * into r from fix_requests f where f.id = p_request for update;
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
  update fix_quotes q set status = 'superseded'
   where q.request_id = p_request and q.status = 'pending';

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

-- والأختُ تُحصَّن بالقاعدة نفسِها قبل أن تُلدغ: نصُّها كما هو، والسطرُ
-- الجديدُ وحدَه هو `#variable_conflict`.
create or replace function public.fix_create(p jsonb)
returns table (id uuid, human_ref text, status text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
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

  select * into v_service from fix_services s where s.slug = p->>'service' and s.active;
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
    coalesce(
      (select x from (select nullif(btrim(coalesce(p->>'contact_phone', '')), '') as x) s
        where s.x ~ '^07[0-9]{9}$'),
      fix_my_phone()
    ),
    coalesce((p->>'injuries')::boolean, false),
    case when coalesce((p->>'injuries')::boolean, false) then 1 else 2 end,
    'draft'
  ) returning fix_requests.id into v_id;

  perform fix_advance(v_id, 'submitted', null, v_idem);

  return query select r.id, r.human_ref, r.status from fix_requests r where r.id = v_id;
end $$;
revoke all on function public.fix_create(jsonb) from public;
grant execute on function public.fix_create(jsonb) to authenticated, service_role;

commit;
