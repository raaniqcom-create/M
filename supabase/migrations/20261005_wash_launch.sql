-- ═══ «المغسلة التقنية» تُفتح: عرضُ إطلاقٍ مجّانيّ، وحجزٌ بلا هاتف ═════════
--
-- «اعمل عرض التسجيل مجاناً ينتهي في 11\11\2026 … على ان لا تعلن المحطة رقم
--  هاتف فقط حجز خدمة» — صاحبُ المنصّة، ٥ تشرين الأوّل ٢٠٢٦. وزاد: «مجاني مدى
--  الحياة لكن بوفق ضوابط، مثلا 30 حجز شهرياً».
--
-- والقسمُ مبنيٌّ منذ أيلول ومغلقٌ عن الجمهور، فسجّلت مغاسلُ من رابط التسجيل
-- ولم يرَها أحد: صفرُ مشاهدةٍ وصفرُ حجزٍ على الحقيقيّة منها. فهذه الهجرةُ
-- تجهّز الفتح، ولا تفتح — الفتحُ سطرٌ في `lib/wash.ts` يُرفع آخراً.
--
-- ── ولا آلةَ جديدة ──────────────────────────────────────────────────────
--
-- `wash_plans.features.booking_monthly_limit` مطبَّقٌ في `book_wash_group`
-- منذ 20260924، وحدودُ المعرض والطاقم والعروض كلُّها في `features`. فالعرضُ
-- **صفُّ باقةٍ** لا شيءَ غيرُه.
begin;

-- ── ١ · باقةُ الإطلاق ────────────────────────────────────────────────────
--
-- ثلاثون حجزاً = حجزٌ في اليوم، والأساسيّةُ (٤٠ ألفاً) تعطي ستّين. فهي سخيّةٌ
-- لمغسلةٍ هادئةٍ وتَعضّ مغسلةً ناجحةً خلال أيّام — وذاك هو المقصود: التحويلُ
-- بالنجاح لا بالموعد. ولا تدفع المغسلةُ إلّا حين تصير المنصّةُ تجلب لها شغلاً.
insert into public.wash_plans (code, name, price_iqd, features, sort, public, active) values
  ('launch', 'عرض الإطلاق', 0,
   '{"booking_monthly_limit":30,"gallery_limit":4,"staff_limit":1,"offers_enabled":true,"featured":false,"analytics":true,"sms_monthly_limit":0}',
   0, true, true)
on conflict (code) do update
  set name = excluded.name, price_iqd = excluded.price_iqd, features = excluded.features,
      sort = excluded.sort, public = excluded.public, active = excluded.active;

-- آخرُ يومٍ تُنال فيه الباقة. الموعدُ للانضمام لا للبقاء.
insert into public.app_config (key, value) values ('wash_launch_until', '2026-11-11')
on conflict (key) do nothing;

-- ── ٢ · المجّانيُّ بلا تاريخِ انتهاء ────────────────────────────────────
--
-- `wash_published` تشترط `paid_until + grace >= today`، وباقةٌ بلا ثمنٍ لا
-- معنى لتاريخ انتهائها. والبديلُ المغري — `paid_until = '2099-12-31'` — يكذب
-- على كلّ استعلامٍ يحسب المدّة، وتقرؤه لوحةُ صاحبها «بقي ٢٦٨٠٠ يوماً».
--
-- فالشرطُ يتفرّع هنا، في **مكانه الواحد**: كلُّ سطحٍ عامٍّ يسأل هذه الدالّة.
create or replace function public.wash_published(w public.car_washes)
returns boolean language sql stable set search_path = public as $$
  select w.status = 'approved'
     and (
       -- باقةٌ مجّانيّة: لا انتهاءَ لها
       coalesce((select p.price_iqd = 0 from wash_plans p where p.code = w.plan), false)
       or (w.paid_until is not null
           and w.paid_until + (wash_cfg('wash_grace_days', '3'))::int >= (now() at time zone 'Asia/Baghdad')::date)
     );
$$;

-- ── ٣ · السقفُ يُخرجها من الدليل، ولا يصطدم بها سائق ────────────────────
--
-- **العطبُ القائم**: حين يُبلَغ السقف، الذي يرتطم بالجدار هو السائقُ في آخر
-- ضغطة، والنصُّ يقول له «تواصل معها مباشرة» — أي يدلُّه على هاتفٍ تحذفه هذه
-- الهجرةُ نفسُها. فالصوابُ أن تخرج المغسلةُ من الدليل قبل أن يراها أحد.
--
-- والعدّةُ هنا هي عدّةُ `book_wash_group` حرفاً (الملغى والمنتهي لا يُعدّان،
-- والشهرُ بتقويم بغداد) — فلا يختلف ما يراه الدليلُ عمّا يسمح به الحجز.
create or replace function public.wash_month_bookings(p_wash uuid)
returns int language sql stable set search_path = public as $$
  select count(*)::int from wash_bookings x
   where x.wash_id = p_wash
     and x.status not in ('cancelled', 'cancelled_by_business', 'expired')
     and x.created_at >= date_trunc('month', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad';
$$;

create or replace function public.wash_over_quota(w public.car_washes)
returns boolean language sql stable set search_path = public as $$
  select coalesce((wash_features(w)->>'booking_monthly_limit')::int, 0) > 0
     and wash_month_bookings(w.id) >= coalesce((wash_features(w)->>'booking_monthly_limit')::int, 0);
$$;

grant execute on function public.wash_month_bookings(uuid) to anon, authenticated;

-- ── ٤ · البنارُ والشعار ─────────────────────────────────────────────────
--
-- `image_url` غلافٌ و`photos[]` معرض، ولا هويّةَ بصريّةً للمغسلة. والعمودان
-- **لا يُحسبان في `gallery_limit`**: ذاك حدُّ المعرض، وهذان اسمُ المغسلة
-- بالصورة. والمساران `<id>/banner.jpg` و`<id>/logo.jpg` يدخلان سياسةَ
-- التخزين القائمة بلا تعديل — أوّلُ جزءٍ من المسار معرّفُ مغسلةٍ يملكها الرافع.
alter table public.car_washes
  add column if not exists banner_url text,
  add column if not exists logo_url   text;

comment on column public.car_washes.banner_url is 'بنارُ صفحة المغسلة (١٦٠٠×٥٠٠). من حاوية wash وحدَها — car_washes_guard يفرضه.';
comment on column public.car_washes.logo_url   is 'شعارُ المغسلة (٥١٢ مربّع). ولا يُحسب في gallery_limit.';

-- ── ٥ · الحارس: لا رقمَ يُنشر، ولا باقةَ إطلاقٍ بعد موعدها ──────────────
--
-- **ولماذا `phone_hidden := true` لا تعديلُ عشر دوالّ**: الرقمُ يخرج اليومَ من
-- عشرة مواضعَ بصيغةٍ واحدة — `case when w.phone_hidden then null else w.phone
-- end` — في `washes_public` و`wash_booking_by_code` و`book_wash_group` وغيرها.
-- فإغلاقُ الصنبور عند المنبع سطرٌ واحدٌ يُجفّف العشرةَ معاً، ولا يترك موضعاً
-- يُنسى حين تُضاف دالّةٌ حادية عشرة تنسخ الصيغةَ نفسَها.
--
-- والعمودُ `phone` يبقى: هو هويّةُ دخول صاحبها وطريقُ الإدارة إليه. والممنوعُ
-- **نشرُه** لا وجودُه.
create or replace function public.car_washes_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare admin boolean; lim int; u text;
begin
  new.name := btrim(new.name);
  new.area := nullif(btrim(coalesce(new.area, '')), '');
  admin := auth.uid() is null or exists (select 1 from profiles where id = auth.uid() and role = 'admin');

  -- ولا رقمَ يُنشر، ولو كان الكاتبُ إدارةً: القرارُ قرارُ المنصّة لا المغسلة.
  new.phone_hidden := true;

  if new.image_url  is not null and position('/storage/v1/object/public/wash/' in new.image_url)  = 0 then new.image_url  := null; end if;
  if new.thumb_url  is not null and position('/storage/v1/object/public/wash/' in new.thumb_url)  = 0 then new.thumb_url  := null; end if;
  if new.banner_url is not null and position('/storage/v1/object/public/wash/' in new.banner_url) = 0 then new.banner_url := null; end if;
  if new.logo_url   is not null and position('/storage/v1/object/public/wash/' in new.logo_url)   = 0 then new.logo_url   := null; end if;
  foreach u in array new.photos loop
    if position('/storage/v1/object/public/wash/' in u) = 0 then raise exception 'صورةٌ من خارج المنصّة'; end if;
  end loop;

  if admin then return new; end if;

  if tg_op = 'INSERT' then
    new.status := 'pending'; new.paid_until := null; new.admin_note := null; new.kind := 'car_wash';
    if not exists (select 1 from wash_plans p where p.code = new.plan and p.public and p.active) then new.plan := 'basic'; end if;
    -- وباقةُ الإطلاق لمن لحق بموعدها. والحارسُ في القاعدة لا في المتصفّح: من
    -- نسخ الرابطَ بعد ١١\١١ لا ينالها بإخفاء زرٍّ في الواجهة.
    if new.plan = 'launch'
       and (now() at time zone 'Asia/Baghdad')::date > (wash_cfg('wash_launch_until', '2026-11-11'))::date then
      new.plan := 'basic';
    end if;
  else
    new.status := old.status; new.owner_id := old.owner_id; new.paid_until := old.paid_until;
    new.plan := old.plan; new.admin_note := old.admin_note; new.kind := old.kind;
    -- المعرضُ بحدّ الباقة (0 = بلا معرض). والبنارُ والشعارُ خارجَه.
    lim := coalesce((wash_features(new)->>'gallery_limit')::int, 1);
    if coalesce(array_length(new.photos, 1), 0) > lim then
      raise exception 'باقتك تسمح بـ% من الصور — احذف صورةً أو رقِّ اشتراكك', lim;
    end if;
  end if;
  return new;
end $$;

-- والقائمُ يُسوّى: المغاسلُ المسجَّلةُ قبل اليوم كانت تنشر أرقامَها.
update public.car_washes set phone_hidden = true where not phone_hidden;

-- ── ٦ · المنظورُ العامّ: يتّسع ولا يُصفّي ───────────────────────────────
--
-- كان `where wash_published(w)`، فالمغسلةُ المنتهيةُ تختفي من المنظور كلِّه
-- **وتنكسر صفحتُها** — وصاحبُ المنصّة طلب بقاءها: «تختفي من الدليل وتبقى
-- صفحتُها وحجوزاتُها». فالشرطُ يصير `status = 'approved'`، والفرقُ يُقال
-- عمودين يقرؤهما العميل:
--
--   published  الاشتراكُ حيّ
--   listed     published، ولم تبلغ السقف، ولها خدمةٌ نشطةٌ واحدةٌ على الأقلّ
--
-- والدليلُ والخريطةُ والبحثُ يُصفّون بـ`listed`؛ والصفحةُ تفتح أيَّ صفٍّ وتقول
-- حالَه. ولا تتّسع الصلاحيّات: `wash_services` و`wash_slots` و`book_wash_group`
-- تبقى على `wash_published` — فالمنتهيةُ تُقرأ ولا تُحجَز.
--
-- **وشرطُ الخدمة النشطة مقصود**: مغسلةٌ بلا خدماتٍ تُعرض اليومَ ثمّ زرُّ حجزها
-- معطَّلٌ بنصّ «لم تُضف المغسلة خدماتها بعد»، والمخرجُ الوحيدُ زرُّ اتّصالٍ
-- نحذفه — فتصير طريقاً مسدوداً تامّاً. وإخراجُها من الدليل أصدقُ من عرضها.
--
-- و`create or replace view` تُلحق أعمدةً في الآخر فقط — ترتيبُ القديم لا يُمسّ،
-- وتعبيرُ عمودٍ قائمٍ يُبدَّل ما دام اسمُه ونوعُه كما هما.
create or replace view public.washes_public with (security_invoker = false) as
  select w.id, w.name, w.city, w.address, w.lat, w.lng, w.image_url, w.is_24h, w.opens_at, w.closes_at,
         w.temp_closed, w.bays, w.slot_minutes, w.loyalty_target, w.created_at,
         -- لا رقمَ في العلن. والحارسُ يفرض `phone_hidden` أيضاً — حزامان لا واحد.
         null::text as phone,
         exists (select 1 from wash_offers o where o.wash_id = w.id and o.active
                    and (o.starts_at is null or o.starts_at <= (now() at time zone 'Asia/Baghdad')::date)
                    and (o.ends_at is null or o.ends_at >= (now() at time zone 'Asia/Baghdad')::date)) as has_offer,
         coalesce(w.bookings_paused_until > now(), false) as paused,
         case when w.rating_n > 0 then round(w.rating_sum::numeric / w.rating_n, 1) end as rating_avg,
         w.rating_n,
         w.thumb_url,
         w.photos,
         (select min(s.price) from wash_services s where s.wash_id = w.id and s.active) as from_price,
         coalesce((wash_features(w)->>'featured')::boolean, false) as featured,
         w.area,
         exists (select 1 from wash_ads a where a.kind = 'station' and a.wash_id = w.id and a.active
                    and (a.starts_at is null or a.starts_at <= (now() at time zone 'Asia/Baghdad')::date)
                    and (a.ends_at is null or a.ends_at >= (now() at time zone 'Asia/Baghdad')::date)) as sponsored,
         w.banner_url,
         w.logo_url,
         wash_published(w) as published,
         (wash_published(w)
            and not wash_over_quota(w)
            and exists (select 1 from wash_services s where s.wash_id = w.id and s.active)) as listed
    from car_washes w
   where w.status = 'approved';

revoke all on public.washes_public from anon, authenticated;
grant select on public.washes_public to anon, authenticated;

-- ── ٧ · نصُّ السقف بلا «تواصل معها» ─────────────────────────────────────
--
-- الرسالةُ سطرٌ واحدٌ داخل `book_wash_group` الطويلة، فتُبدَّل في مكانها بلا
-- إعادة كتابة الدالّة — والسابقةُ مكتوبة: 20260925_wash_sizes.sql بدّل ثلاثَ
-- قوائمِ أنواعٍ بهذه الطريقة نفسِها.
do $$
declare src text; fixed text;
begin
  select pg_get_functiondef(p.oid) into src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'book_wash_group';
  if src is null then raise exception 'book_wash_group غيرُ موجودة'; end if;
  -- وتوقيعٌ واحدٌ لا ثانيَ له: مع ثانٍ كان `select into` يأخذ أحدَهما
  -- صامتاً فيُصلح نصُّ واحدٍ ويبقى الآخرُ يدلُّ على هاتف.
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'book_wash_group') <> 1 then
    raise exception 'book_wash_group بأكثر من توقيع';
  end if;
  fixed := replace(src,
    'المغسلة بلغت حدَّ حجوزات هذا الشهر — تواصل معها مباشرة',
    'اكتملت حجوزات هذه المغسلة لهذا الشهر — جرّب مغسلةً أخرى');
  if fixed = src then raise exception 'نصُّ السقف لم يُعثر عليه — تبدّل في مكانٍ آخر'; end if;
  execute fixed;
end $$;

-- ── ٨ · إنذارُ السقف قبل أن يَعضّ ───────────────────────────────────────
--
-- السقفُ بلا إنذارٍ مفاجأةٌ: تختفي المغسلةُ من الدليل وصاحبُها لا يدري لماذا.
-- فكيانان جديدان بجانب `expiry_*`: `quota_warn` عند ثمانين بالمئة، و`quota_full`
-- عند بلوغه. والإلغاءُ المكرّر بالشهر، فيُقالان مرّةً في الشهر لا كلَّ عشر دقائق.
create or replace function public.wash_tick()
returns json language plpgsql security definer set search_path = public set statement_timeout = '5s' as $$
declare expired_n int; rem_n int; sub_n int; quota_n int; today date := (now() at time zone 'Asia/Baghdad')::date;
begin
  perform set_config('wash.actor', 'system', true);
  -- ١ المعلّقُ الذي فات موعدُه ينتهي (الحالةُ تُسجَّل بالمُشغّل).
  with e as (
    update wash_bookings set status = 'expired', status_at = now()
     where status = 'pending' and starts_at < now() - make_interval(mins => wash_cfg('wash_pending_expire_min', '15')::int)
    returning 1)
  select count(*) into expired_n from e;
  -- ٢ تذكيرُ المؤكَّد قبل موعده (لمن له جهاز).
  with r as (
    update wash_bookings b set reminded_at = now()
     where b.status = 'confirmed' and b.reminded_at is null and b.device is not null
       and b.starts_at > now() and b.starts_at <= now() + make_interval(mins => wash_cfg('wash_reminder_min', '60')::int)
    returning b.id, b.wash_id, b.starts_at)
  insert into wash_events (wash_id, booking_id, kind, payload, actor_kind, dedupe)
  select r.wash_id, r.id, 'reminder', jsonb_build_object('starts_at', r.starts_at), 'system', 'rem:' || r.id from r
  on conflict (dedupe) do nothing;
  get diagnostics rem_n = row_count;
  -- ٣ تنبيهُ الاشتراك قبل ٧ و٣ و١ ويومَ الانتهاء (§45).
  insert into wash_events (wash_id, kind, payload, actor_kind, dedupe)
  select w.id, 'expiry_' || d.n, jsonb_build_object('paid_until', w.paid_until, 'days', d.n), 'system',
         format('expiry:%s:%s:%s', w.id, w.paid_until, d.n)
    from car_washes w cross join (values (7), (3), (1), (0)) as d(n)
   where w.status = 'approved' and w.paid_until = today + d.n
  on conflict (dedupe) do nothing;
  get diagnostics sub_n = row_count;
  -- ٣ب حدُّ الحجوزات الشهريّ: إنذارٌ عند ٨٠٪، وخبرٌ عند بلوغه.
  insert into wash_events (wash_id, kind, payload, actor_kind, dedupe)
  select x.id,
         case when x.used >= x.lim then 'quota_full' else 'quota_warn' end,
         jsonb_build_object('used', x.used, 'limit', x.lim),
         'system',
         format('quota:%s:%s:%s', x.id, to_char(today, 'YYYYMM'),
                case when x.used >= x.lim then 'full' else 'warn' end)
    from (
      select w.id,
             wash_month_bookings(w.id) as used,
             coalesce((wash_features(w)->>'booking_monthly_limit')::int, 0) as lim
        from car_washes w
       where w.status = 'approved' and wash_published(w)
    ) x
   where x.lim > 0 and x.used >= (x.lim * 4) / 5
  on conflict (dedupe) do nothing;
  get diagnostics quota_n = row_count;
  -- ٤ تنظيف.
  delete from wash_events where created_at < now() - interval '30 days';
  delete from wash_lookup_fails where hour < now() - interval '1 day';
  -- ٥ نبضٌ تقرؤه لوحةُ الإدارة.
  insert into app_config (key, value) values ('wash_tick_last', to_char(now() at time zone 'UTC', 'YYYYMMDDHH24MI'))
  on conflict (key) do update set value = excluded.value;
  return json_build_object('expired', expired_n, 'reminders', rem_n, 'expiry_notices', sub_n, 'quota_notices', quota_n);
end $$;
revoke all on function public.wash_tick() from public, anon, authenticated;

-- ═══ الحرّاس ═══════════════════════════════════════════════════════════════
do $guard$
declare
  v_n     int;
  v_owner uuid;
  v_wash  uuid;
  v_row   car_washes;
begin
  -- ١ · الباقةُ بسقفها.
  assert (select (features->>'booking_monthly_limit')::int from wash_plans where code = 'launch') = 30,
    'سقفُ باقة الإطلاق ليس ثلاثين';
  assert (select public and active and price_iqd = 0 from wash_plans where code = 'launch'),
    'باقةُ الإطلاق ليست عامّةً ومجّانيّةً وفعّالة';

  -- ٢ · صفوفٌ تجريبيّةٌ تُطوى في الذيل.
  select id into v_owner from profiles limit 1;
  assert v_owner is not null, 'لا حسابَ واحدٌ في profiles';

  insert into car_washes (owner_id, name, city, address, phone, lat, lng, plan, status)
  values (v_owner, 'فحصُ الهجرة', 'الرمادي', 'عنوانٌ', '07700000000', 33.42, 43.30, 'launch', 'approved')
  returning id into v_wash;

  -- ٣ · المجّانيّةُ منشورةٌ بلا paid_until.
  select * into v_row from car_washes where id = v_wash;
  assert v_row.paid_until is null, 'paid_until كُتبت وما كان ينبغي';
  assert wash_published(v_row), 'باقةٌ مجّانيّةٌ غيرُ منشورةٍ بلا تاريخ';

  -- ٤ · والمدفوعةُ المنتهيةُ ليست منشورة.
  update car_washes set plan = 'basic', paid_until = current_date - 90 where id = v_wash;
  select * into v_row from car_washes where id = v_wash;
  assert not wash_published(v_row), 'باقةٌ مدفوعةٌ منتهيةٌ ما زالت منشورة';
  update car_washes set plan = 'launch', paid_until = null where id = v_wash;

  -- ٥ · ولا رقمَ في العلن، ولا في الصفّ نفسِه.
  assert (select phone_hidden from car_washes where id = v_wash), 'الحارسُ لم يُخفِ الرقم';
  assert not exists (select 1 from washes_public where phone is not null), 'رقمٌ يتسرّب من washes_public';

  -- ٦ · بلا خدمةٍ نشطةٍ: منشورةٌ وغيرُ مدرَجة.
  select count(*) into v_n from washes_public where id = v_wash and published and not listed;
  assert v_n = 1, 'مغسلةٌ بلا خدماتٍ أُدرجت في الدليل';

  insert into wash_services (wash_id, name, price, minutes) values (v_wash, 'غسل', 10000, 30);
  select count(*) into v_n from washes_public where id = v_wash and listed;
  assert v_n = 1, 'مغسلةٌ بخدمةٍ نشطةٍ لم تُدرَج';

  -- ٧ · وبلوغُ السقف يُخرجها من الدليل وتبقى صفحتُها.
  update wash_plans set features = jsonb_set(features, '{booking_monthly_limit}', '1') where code = 'launch';
  insert into wash_bookings (wash_id, code, service_name, price, starts_at, name, phone, status)
  values (v_wash, '999001', 'غسل', 10000, now() + interval '1 hour', 'فحص', '07700000001', 'pending');
  select * into v_row from car_washes where id = v_wash;
  assert wash_over_quota(v_row), 'السقفُ لم يُحتسب';
  select count(*) into v_n from washes_public where id = v_wash and published and not listed;
  assert v_n = 1, 'بالغةُ السقف ما زالت في الدليل، أو اختفت صفحتُها';

  raise exception 'ROLLBACK_FIXTURES';
exception
  when others then
    if sqlerrm <> 'ROLLBACK_FIXTURES' then raise; end if;
end $guard$;

commit;
