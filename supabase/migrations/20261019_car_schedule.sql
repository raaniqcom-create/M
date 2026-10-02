-- ═══ شاشةُ السيارة تبلغها محطةُ الجدول — بذراعٍ تُطلب، وبوسمٍ لا يُخفى ════
--
-- «كيف نستفاد من اضافة المحطات التي يتم إضافتها بالجدول و لم تتواجد بالمنصة…
--  و كذلك على كاربلاي تظهر في الخريطة و الاتجاه اليها» — صاحبُ المنصّة.
--
-- و`car_nearby` اليومَ تقرأ `stations` وحدَها بوصلٍ **داخليٍّ** إلى
-- `station_products_live` — وذاك الوصلُ هو نصُّ وعد الشاشة «متوفّرٌ الآن».
-- فلا يُدسُّ تحته ما لم يؤكّده أحد، بل يُقال في عمودٍ ثانٍ.
--
-- ── ولماذا معاملٌ لا سلوكٌ جديدٌ للجميع ─────────────────────────────────
--
-- الحزمُ المنشورةُ في ٢١٬٨٠٠ جهازٍ لا تعرف هذه الذراع، ولو وصلها صفُّ جدولٍ
-- بلا طلبٍ لَكذبت:
--
--   · iOS  — `CarData.swift:131` يقرأ `confirmed_min as? Int ?? 0`، فيطبع
--     `since(0)` = «أُكِّد الآن» على محطةٍ لم يؤكّدها أحد. و`null` لا ينجي:
--     `?? 0` يبتلعه.
--   · Android — `CarData.java:212` يستعمل `getDouble` التي **ترمي** على
--     `null`، فتصعد إلى `catch` — **وتعمى الشاشةُ كلُّها**، والمؤكَّدُ معها.
--
-- فالذراعُ خلف `p_schedule boolean default false`. والحزمُ المنشورةُ ترسل
-- ثلاثةَ أسماءٍ فتأخذ الافتراضيّ، وجوابُها مطابقٌ لليوم.
--
-- ── وحارسٌ يسبق كلَّ شيء: يُحذف التوقيعُ القديم ──────────────────────────
--
-- `create or replace` لا تقبل زيادةَ معاملٍ ولا تغييرَ جدولِ العودة — تصنع
-- توقيعاً **ثانياً**. وتوقيعان باسمٍ واحدٍ يجعلان نداءَ الحزم المنشورة غامضاً
-- عند PostgREST (`PGRST203`، HTTP 300)، فيسقط حارسُ `code < 300` في سويفت
-- وترمي جافا — فتعمى شاشةُ السيارة في الأجهزة كلِّها. فالحذفُ أوّلاً، والمنحُ
-- يُعاد (الحذفُ يأخذه معه)، وحارسٌ في الذيل يؤكّد توقيعاً واحداً.
-- السابقةُ مكتوبة: 20260820b_alerts_for_ambiguous.sql:27.
--
-- ── والوسمُ عمودٌ نصّيّ لا منطقيّة ───────────────────────────────────────
--
-- `source` بقيمتين `'live'` و`'schedule'` — بمفردات lib/board.ts نفسِها،
-- ويتّسع لثالثةٍ بلا عمودٍ جديد. والعميلان يقرآن `source = 'schedule'`.
--
--   id            فارغ   — لا محطةَ تُفتح، ولا صفحةَ لها
--   confirmed_min فارغ   — ولا صفرٌ: الصفرُ يُقرأ «أُكِّد الآن»
--   phone         فارغ   — لا صاحبَ وعدناه، و`station_phone_for` لا تُنادى
--
-- ── وأربعةُ حرّاسٍ على الذراع ────────────────────────────────────────────
--
--   ١ · اليومَ بتقويم بغداد — الخادمُ في سنغافورة، و«اليوم» عندنا لا عنده.
--   ٢ · `purpose is null` — حمولةُ المولّدات وخطُّ التصدير لا يُباعان لسائق،
--       والدبّوسُ على خريطةِ سَوقٍ أمرٌ بالذهاب.
--   ٣ · `lat is not null` — وطريقٌ إلى المكان الخطأ أسوأُ من لا طريق. (والعمودُ
--       يُكتب في `publishDraft` من `routeFor` وحدَها — 20261018_schedule_coords.)
--   ٤ · وليست محطةً مسجّلةً باحتواء الاسم — بقاعدة اللوحة الحمراء حرفاً
--       (20260821c:95-101)، والمطابقةُ فضفاضةٌ عمداً: الخطأُ المقبولُ أن
--       نُسقط صفّاً لا أن نضع دبّوسين على محطةٍ واحدة.
--
-- ── وعلاماتُ المشغّل تُمرَّر، وأوسعَ مِمّا على الويب ─────────────────────
--
-- ولولا ذلك لَأخفى المشغّلُ صفّاً خاطئاً على الويب وبقيت السيّارةُ تدلُّ عليه.
-- و`sameStation` في lib/board.ts تطابق بالكلمات بعد تطبيعٍ عربيّ — ونسخُها
-- إلى SQL حكمٌ ثانٍ ينجرف. فالمرآةُ هنا `ilike '%…%'` في الاتّجاهين:
-- **أوسعُ منها لا أضيق**، والأوسعُ يُخفي أكثر — وأن تسكت الشاشةُ عن صفٍّ
-- أهونُ من أن تدلَّ على ما أخفاه المشغّل.
--
-- و«نفد» تُسقط الصفَّ هنا لا تشطبه: لا وسمَ ثالثَ في السيّارة، وصفٌّ نفد ليس
-- طريقاً. و`off` تُفرغ الذراعَ كلَّها.
--
-- ── وحدٌّ لكلّ ذراعٍ على حدة ─────────────────────────────────────────────
--
-- فلا يستطيع صفُّ جدولٍ أن يدفع محطةً مؤكَّدةً خارجَ القائمة — **بالبناء لا
-- بالترتيب**. ثمّ `order by` الوسمَ أوّلاً والمسافةَ ثانياً: المؤكَّدُ كلُّه
-- قبل المجدوَل، والعميلُ يقتطع من الرأس.
--
-- ── و`lat is not null` على الذراع الأولى أيضاً ──────────────────────────
--
-- `stations.lat` قابلةٌ للفراغ، والهافرساين عليها يردّ `null` — وهو بعينه ما
-- يُرمي `getDouble` في أندرويد. ولا محطةَ مُوافَقٌ عليها بلا إحداثيٍّ اليومَ
-- (مقيسٌ: صفر)، فالجوابُ لا يتغيّر — والثقبُ يُسدّ قبل أن يُوقَع فيه.
begin;

drop function if exists public.car_nearby(double precision, double precision, fuel_product, int);

create function public.car_nearby(
  p_lat      double precision,
  p_lng      double precision,
  p_product  fuel_product default null,
  p_limit    int default 12,
  p_schedule boolean default false
)
returns table (
  id            uuid,
  name          text,
  city          text,
  lat           double precision,
  lng           double precision,
  distance_km   double precision,
  products      text[],
  confirmed_min int,
  phone         text,
  source        text
)
language sql
stable
security definer
set search_path = public
as $fn$
  with me as (
    -- «خارج المدن» ليست مدينةَ محطةٍ قطّ، فالبوّابةُ تُفتح لمن على الطريق —
    -- وحارسُ العشرة كيلومترات أدناه هو ما يمنع أن يصير ذلك باباً واسعاً.
    select coalesce(city_at(p_lat, p_lng), 'خارج المدن') as city
  ),
  live as (
    select l.station_id, l.product, l.updated_at
      from station_products_live l
     -- الشرطُ الرابع وحدَه: المنظور يُجيز ٤٨ ساعة، و«الآن» أربعٌ وعشرون.
     where l.updated_at > now() - interval '24 hours'
       and (p_product is null or l.product = p_product)
  ),
  near as (
    select s.id, s.name, s.city, s.lat, s.lng, s.phone, s.phone_hidden,
           6371 * 2 * asin(sqrt(
             power(sin(radians(s.lat - p_lat) / 2), 2) +
             cos(radians(p_lat)) * cos(radians(s.lat)) *
             power(sin(radians(s.lng - p_lng) / 2), 2))) as km
      from stations s
     where s.status = 'approved'
       and not s.is_demo
       and s.lat is not null
       and s.lng is not null
  ),
  confirmed as (
    select n.id,
           n.name,
           n.city,
           n.lat,
           n.lng,
           round(n.km::numeric, 1)::double precision as distance_km,
           array_agg(l.product::text order by l.product) as products,
           (extract(epoch from now() - max(l.updated_at)) / 60)::int as confirmed_min,
           case
             when not n.phone_hidden then n.phone
             when n.km < 10 then null
             else station_phone_for(n.id, (select city from me))
           end as phone,
           'live'::text as source
      from near n
      join live l on l.station_id = n.id
     group by n.id, n.name, n.city, n.lat, n.lng, n.km, n.phone, n.phone_hidden
     order by n.km
     limit greatest(1, least(coalesce(p_limit, 12), 40))
  ),
  -- ── الذراعُ الثانية: جدولُ التوزيع، اليومَ، لغير المسجّلة ─────────────
  sched as (
    select f.station_name as name,
           f.city,
           f.lat,
           f.lng,
           f.product
      from fuel_schedule f
     where p_schedule
       and f.for_date = (now() at time zone 'Asia/Baghdad')::date
       and f.linked_station_id is null
       and f.purpose is null
       and f.lat is not null
       and f.lng is not null
       and (p_product is null or f.product = p_product)
       -- ٤ · ليست محطةً مسجّلةً بصياغةٍ أخرى
       and not exists (
         select 1 from stations st
          where st.status = 'approved'
            and (f.station_name ilike '%' || st.name || '%'
                 or st.name ilike '%' || f.station_name || '%')
       )
       -- وعلاماتُ المشغّل — `hide` و`out` و`off` كلُّها تُسقط
       and not exists (
         select 1 from board_overrides o
          where o.for_date = (now() at time zone 'Asia/Baghdad')::date
            and (
              o.action = 'off'
              or (
                (o.product is null or o.product = f.product)
                and (
                  o.station_name is null
                  or f.station_name ilike '%' || o.station_name || '%'
                  or o.station_name ilike '%' || f.station_name || '%'
                )
                and (
                  o.station_name is not null
                  or o.city is null
                  or o.city = f.city
                )
                and (o.product is not null or o.station_name is not null or o.city is not null)
              )
            )
       )
  ),
  planned as (
    select null::uuid as id,
           s.name,
           s.city,
           s.lat,
           s.lng,
           round((6371 * 2 * asin(sqrt(
             power(sin(radians(s.lat - p_lat) / 2), 2) +
             cos(radians(p_lat)) * cos(radians(s.lat)) *
             power(sin(radians(s.lng - p_lng) / 2), 2))))::numeric, 1)::double precision as distance_km,
           array_agg(distinct s.product::text order by s.product::text) as products,
           null::int as confirmed_min,
           null::text as phone,
           'schedule'::text as source
      from sched s
     group by s.name, s.city, s.lat, s.lng
     order by distance_km
     limit greatest(1, least(coalesce(p_limit, 12), 40))
  )
  -- و`order by` على UNION لا يقبل تعبيراً (أسماءَ أعمدةٍ أو أرقاماً وحدَها)،
  -- فيُلفُّ الاتّحادُ. والمؤكَّدُ كلُّه قبل المجدوَل بشرطٍ صريحٍ لا بأبجديّة.
  select * from (
    select * from confirmed
    union all
    select * from planned
  ) u
  order by (u.source <> 'live'), u.distance_km;
$fn$;

-- `security definer` لازم: anon نُزع عنه `stations.phone` (20260819d)، و
-- `station_products_live` ممنوحٌ لـservice_role وحدَه. والدالّةُ لا تُخرج رقماً
-- لا تُخرجه `station_phone_for` أصلاً — بل أضيقَ منه. وصفُّ الجدول بلا رقمٍ
-- بتاتاً.
revoke all on function public.car_nearby(double precision, double precision, fuel_product, int, boolean) from public;
grant execute on function public.car_nearby(double precision, double precision, fuel_product, int, boolean) to anon, authenticated;

comment on function public.car_nearby(double precision, double precision, fuel_product, int, boolean) is
  'محطاتُ شاشة السيارة. ذراعٌ أولى مؤكَّدةٌ (source=live) كما كانت، وثانيةٌ من جدول التوزيع (source=schedule) تُطلب بـp_schedule — بلا معرّفٍ ولا رقمٍ ولا تأكيد. وحدٌّ لكلّ ذراعٍ على حدة: المجدوَلُ لا يدفع المؤكَّدَ خارجَ القائمة.';

-- ═══ الحرّاس ═══════════════════════════════════════════════════════════════
--
-- والصفوفُ التجريبيّةُ تُطوى برميةٍ تُلتقط: الكتلةُ تعمل داخل المعاملة، فلا
-- `rollback` جزئيٌّ لها إلّا هكذا.
do $guard$
declare
  v_n     int;
  v_live  int;
  v_day   date := (now() at time zone 'Asia/Baghdad')::date;
  v_batch uuid := gen_random_uuid();
  v_lat   double precision := 33.42000;
  v_lng   double precision := 43.30000;
begin
  -- ١ · توقيعٌ واحدٌ لا توقيعان — وهذا أخطرُ ما في الهجرة.
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'car_nearby';
  assert v_n = 1, 'car_nearby بـ' || v_n || ' توقيعاً — والحزمُ المنشورةُ تعمى على الغامض';

  -- ٢ · و`anon` يملك النداء، وإلّا سقطت الشاشةُ بـ401.
  assert has_function_privilege('anon',
    'public.car_nearby(double precision, double precision, fuel_product, int, boolean)', 'execute'),
    'anon لا يملك نداءَ car_nearby';

  -- وعددُ المؤكَّد يُقاس **قبل** أيّ صفٍّ تجريبيّ.
  select count(*) into v_live from car_nearby(v_lat, v_lng, null, 12) where source = 'live';

  -- ٣ · صفوفٌ تجريبيّة: محطةُ جدولٍ صالحة، وأختٌ موسومةٌ بالمولّدات.
  insert into fuel_schedule (for_date, product, batch_id, raw_name, station_name, city, lat, lng)
  values (v_day, 'gasoline_regular', v_batch, 'فحصٌ', 'محطةُ فحصِ الهجرة', 'الرمادي', v_lat + 0.01, v_lng);
  insert into fuel_schedule (for_date, product, batch_id, raw_name, station_name, city, lat, lng, purpose)
  values (v_day, 'gasoline_regular', v_batch, 'فحصٌ٢', 'محطةُ فحصِ المولّدات', 'الرمادي', v_lat + 0.01, v_lng, 'generators');

  -- الذراعُ مطفأةٌ بلا طلب.
  select count(*) into v_n from car_nearby(v_lat, v_lng, null, 40) where source <> 'live';
  assert v_n = 0, 'الذراعُ تردّ صفوفاً بلا p_schedule — والحزمُ المنشورةُ تكذب';

  -- وبالطلب تردّ الصفَّ الصالحَ، بلا معرّفٍ ولا تأكيدٍ ولا رقم.
  select count(*) into v_n
    from car_nearby(v_lat, v_lng, null, 40, true)
   where name = 'محطةُ فحصِ الهجرة'
     and source = 'schedule'
     and id is null and confirmed_min is null and phone is null;
  assert v_n = 1, 'صفُّ الجدول لم يصل، أو وصل بمعرّفٍ أو تأكيدٍ أو رقم';

  -- والموسومُ لا يبلغ سائقاً.
  select count(*) into v_n
    from car_nearby(v_lat, v_lng, null, 40, true) where name = 'محطةُ فحصِ المولّدات';
  assert v_n = 0, 'حمولةُ المولّدات بلغت شاشةَ السيارة';

  -- وعددُ المؤكَّد لم ينقص صفّاً واحداً بفتح الجدول.
  select count(*) into v_n from car_nearby(v_lat, v_lng, null, 12, true) where source = 'live';
  assert v_n = v_live,
    'المجدوَلُ أزاح مؤكَّداً (' || v_live || ' ← ' || v_n || ') — والحدُّ لكلّ ذراعٍ على حدة لم يُحترم';

  -- وعلامةُ المشغّل تُسقط الصفَّ هنا كما تُسقطه على الويب.
  insert into board_overrides (for_date, station_name, action)
  values (v_day, 'محطةُ فحصِ الهجرة', 'hide');
  select count(*) into v_n
    from car_nearby(v_lat, v_lng, null, 40, true) where name = 'محطةُ فحصِ الهجرة';
  assert v_n = 0, 'علامةُ الإخفاء لا تُمرَّر إلى السيّارة — فتدلُّ على ما أخفاه المشغّل';

  raise exception 'ROLLBACK_FIXTURES';
exception
  when others then
    if sqlerrm <> 'ROLLBACK_FIXTURES' then raise; end if;
end $guard$;

commit;
