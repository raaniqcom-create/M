-- ═══ «الصيانة التقنية» — الأساس ═══════════════════════════════════════════
--
-- قسمٌ ثالثٌ في المنصّة بعد الوقود والمغاسل: فزعةُ الطريق وحجزُ الورش في
-- الأنبار. وثيقةُ المتطلّبات (١.٠ — ٢٢ تشرين الثاني ٢٠٢٦) هي المواصفة،
-- وهذا الترحيلُ أساسُها في القاعدة.
--
-- ── واللاحقةُ `fix_` لا `maintenance_` ──────────────────────────────────
--
-- الوثيقةُ تسمّي الكياناتِ `maintenance_*` وتقول في الوقت نفسِه: «أنشئ جداول
-- الصيانة بأسماءَ تناسب أسلوب النظام». وأسلوبُ النظام بادئةٌ قصيرةٌ تساوي
-- مسارَ القسم: `wash_*` مع `/wash`. فالصيانةُ `/fix` و`fix_*`، والمقابلةُ
-- واحدةٌ لواحد:
--
--   maintenance_services          → fix_services
--   maintenance_provider_profiles → fix_providers
--   maintenance_provider_coverage → fix_coverage
--   customer_vehicles             → fix_vehicles
--   maintenance_requests          → fix_requests
--   maintenance_request_events    → fix_events
--   maintenance_quotes            → fix_quotes
--   maintenance_assignments       → fix_offers
--   maintenance_settings          → app_config ببادئة `fix_` (جدولٌ قائم،
--                                   لا يُبنى ثانٍ — وهو ما تفعله المغاسل)
--
-- ── وما لا يُنشأ هنا عمداً ───────────────────────────────────────────────
--
-- الباقاتُ والحصصُ والتسوياتُ والمدفوعاتُ الإلكترونيّة من المرحلة الثانية،
-- وقراراتُها تجاريّةٌ لم تُحسم (بند ٢٠ من الوثيقة). وجدولٌ فارغٌ يوحي بأنّ
-- الأمرَ جاهزٌ وينقصه ملء — فلا يُنشأ حتّى يُحسم.
--
-- ── ولا سعرَ مخترع ──────────────────────────────────────────────────────
--
-- `fix_pricing` تُنشأ **فارغة**. ولا تعرض الواجهةُ رقماً لا أصلَ له: ما لم
-- تُدخل الإدارةُ تسعيرةَ المدينة والخدمة، تقول الشاشةُ «الأجرة تُحسب بعد
-- الكشف» ولا تخمّن ديناراً واحداً. وكذلك التوفّر: لا «متاح ٢٤/٧» ولا
-- «يوصل خلال ١٥ دقيقة» — التوفّرُ محسوبٌ من مزوّدٍ معتمدٍ مناوبٍ أو لا يُقال.
--
-- ── والوقودُ لا يُمسّ ────────────────────────────────────────────────────
--
-- لا عمودَ ولا سياسةَ ولا دالّةَ من جداول الوقود تتبدّل هنا. المشتركُ الوحيد
-- `profiles` (الدور) و`app_config` (الإعدادات) و`auth.users` — قراءةً فقط.
begin;

-- ── ١ · كتالوج الخدمات ───────────────────────────────────────────────────
--
-- `mode` يفصل ما يُرسَل فزعةً عمّا يُحجز عمّا يحتاج عرضَ سعر. والوثيقةُ صريحة:
-- «لا تُعرض الأعمال الكبيرة مثل تبديل محرك على أنّها فزعة ميدانيّة».
create table if not exists public.fix_services (
  slug      text primary key check (slug ~ '^[a-z][a-z0-9_]{1,29}$'),
  title     text not null check (char_length(btrim(title)) between 2 and 40),
  hint      text check (hint is null or char_length(hint) <= 90),
  category  text not null check (category in ('road', 'workshop')),
  mode      text not null check (mode in ('instant', 'booking', 'quote')),
  -- ما تطلبه الخدمةُ زيادةً على الموقع والسيارة. الواجهةُ تعرف هذه المفاتيح،
  -- والقاعدةُ تحفظ أجوبتَها في fix_requests.answers.
  asks      text[] not null default '{}',
  icon      text not null default 'wrench',
  active    boolean not null default true,
  sort      smallint not null default 0
);
comment on table public.fix_services is 'كتالوجُ خدمات الصيانة — road فزعةُ طريق، workshop ورشة. الإدارةُ تفعّل وتعطّل.';

insert into public.fix_services (slug, title, hint, category, mode, asks, icon, sort) values
  ('tow_city',       'سطحة داخل المدينة', 'سحبُ السيارة إلى الكراج أو الورشة', 'road', 'instant', '{dropoff,drivable,vehicle_class}', 'tow',      1),
  ('tow_intercity',  'سطحة بين المدن',    'نقلٌ من مدينةٍ إلى أخرى',            'road', 'quote',   '{dropoff,drivable,vehicle_class}', 'tow',      2),
  ('tire',           'بنچر وتبديل إطار',  'تصليحُ الإطار أو تركيبُ الاحتياطي',  'road', 'instant', '{spare_available,tire_size}',      'tire',     3),
  ('battery_jump',   'اشتراك بطارية',     'تشغيلُ السيارة بكيبل',               'road', 'instant', '{}',                               'battery',  4),
  ('battery_replace','تبديل بطارية',      'بطاريّةٌ جديدة وتركيبُها',           'road', 'quote',   '{battery_spec}',                   'battery',  5),
  ('fuel_delivery',  'نفاد وقود',         'توصيلُ بنزين أو كاز للطريق',         'road', 'instant', '{fuel_type,fuel_litres}',          'fuel',     6),
  ('lockout',        'فتح باب سيارة',     'المفتاحُ داخل السيارة',              'road', 'instant', '{ownership_proof}',                'key',      7),
  ('mobile_electric','كهربائي متنقّل',    'عطلٌ كهربائيّ على الطريق',           'road', 'instant', '{symptoms}',                       'spark',    8),
  ('mobile_mechanic','ميكانيكي متنقّل',   'عطلٌ ميكانيكيّ بسيط',                'road', 'instant', '{symptoms,drivable}',              'wrench',   9),
  ('accident_tow',   'نقل بعد حادث',      'سحبُ مركبةٍ متضرّرة',                'road', 'instant', '{injuries,dropoff,vehicle_class}', 'warning', 10),

  ('diagnostics',    'فحص كمبيوتر',       'تشخيصُ الأعطال بالجهاز',             'workshop', 'booking', '{symptoms}',     'scan',    20),
  ('oil_change',     'تغيير زيت وفلاتر',  null,                                 'workshop', 'booking', '{}',             'oil',     21),
  ('ac_service',     'تبريد ومكيّف',      null,                                 'workshop', 'booking', '{symptoms}',     'snow',    22),
  ('electric_shop',  'عطل كهربائي',       'داخلَ الورشة',                       'workshop', 'quote',   '{symptoms}',     'spark',   23),
  ('mechanic_shop',  'عطل ميكانيكي',      'داخلَ الورشة',                       'workshop', 'quote',   '{symptoms}',     'wrench',  24),
  ('engine',         'تبديل محرك',        'عملٌ كبير — كشفٌ ثمّ عرضُ سعر',      'workshop', 'quote',   '{symptoms}',     'engine',  25),
  ('gearbox',        'تبديل جير',         'عملٌ كبير — كشفٌ ثمّ عرضُ سعر',      'workshop', 'quote',   '{symptoms}',     'gear',    26),
  ('turbo',          'تبديل توربو',       null,                                 'workshop', 'quote',   '{symptoms}',     'turbo',   27),
  ('fourwd',         'دبل ودفرنس',        null,                                 'workshop', 'quote',   '{symptoms}',     'fourwd',  28),
  ('prepurchase',    'فحص ما قبل الشراء', null,                                 'workshop', 'booking', '{}',             'scan',    29)
on conflict (slug) do nothing;

-- ── ٢ · المزوّدون ────────────────────────────────────────────────────────
--
-- مزوّدٌ واحدٌ لكلّ حساب، كما المغسلةُ لصاحبها. و`status` لا يرفعه صاحبُه:
-- الحارسُ أدناه يثبّته، فلا يعتمد أحدٌ نفسَه.
create table if not exists public.fix_providers (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null,
  name        text not null check (char_length(btrim(name)) between 2 and 60),
  kind        text not null default 'tow' check (kind in ('tow', 'mobile', 'workshop', 'mixed')),
  city        text not null,
  address     text,
  phone       text not null check (phone ~ '^07\d{9}$'),
  lat         double precision,
  lng         double precision,
  -- المناوبة: الساعاتُ بتوقيت بغداد. `night` يمدّها عبر منتصف الليل.
  opens_at    time not null default '08:00',
  closes_at   time not null default '20:00',
  is_24h      boolean not null default false,
  -- حالةُ الحضور يرفعها المزوّدُ بنفسه — وهي غيرُ الاعتماد.
  availability text not null default 'offline' check (availability in ('online', 'busy', 'offline')),
  last_seen_at timestamptz,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  verified_at timestamptz,
  verified_by uuid,
  admin_note  text,
  -- الجودة: تُحسب من fix_requests، وتُخزَّن هنا لتسهيل الترتيب.
  jobs_done   integer not null default 0 check (jobs_done >= 0),
  rating_sum  integer not null default 0 check (rating_sum >= 0),
  rating_n    integer not null default 0 check (rating_n >= 0),
  created_at  timestamptz not null default now()
);
create unique index if not exists fix_providers_owner_uniq on public.fix_providers(owner_id);
create index if not exists fix_providers_city_idx on public.fix_providers(city) where status = 'approved';
comment on table public.fix_providers is 'مزوّدو الصيانة — سطحات وورشٌ وفنّيون. لا يظهر للجمهور قبل approved.';

-- تغطيةُ المزوّد: مدينةٌ × خدمة. لا صفَّ = لا تغطية، ولا افتراضَ بالعكس.
create table if not exists public.fix_coverage (
  provider_id uuid not null references public.fix_providers(id) on delete cascade,
  city        text not null,
  service     text not null references public.fix_services(slug) on delete cascade,
  enabled     boolean not null default true,
  primary key (provider_id, city, service)
);
create index if not exists fix_coverage_lookup_idx on public.fix_coverage(city, service) where enabled;

-- ── ٣ · مركبات العميل ────────────────────────────────────────────────────
--
-- اللوحةُ اختياريّةٌ (بند ٦.٧)، ولا تُعرض كاملةً لأحدٍ غير صاحبها: المزوّدُ
-- يراها مقنّعةً في منظور الطلب.
create table if not exists public.fix_vehicles (
  id        uuid primary key default gen_random_uuid(),
  owner_id  uuid not null,
  nickname  text check (nickname is null or char_length(btrim(nickname)) <= 30),
  make      text check (make is null or char_length(btrim(make)) <= 30),
  model     text check (model is null or char_length(btrim(model)) <= 30),
  year      smallint check (year is null or year between 1950 and 2100),
  color     text check (color is null or char_length(btrim(color)) <= 20),
  plate_gov text check (plate_gov is null or char_length(btrim(plate_gov)) <= 20),
  plate_no  text check (plate_no is null or plate_no ~ '^[0-9]{1,7}$'),
  fuel_type text check (fuel_type is null or fuel_type in ('gasoline', 'diesel', 'lpg')),
  class     text not null default 'sedan' check (class in ('sedan', 'suv', 'pickup', 'van', 'truck', 'unknown')),
  is_default boolean not null default false,
  notes     text check (notes is null or char_length(notes) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists fix_vehicles_owner_idx on public.fix_vehicles(owner_id, created_at desc);

-- ── ٤ · الطلبات ──────────────────────────────────────────────────────────
--
-- الحالاتُ بأحرفٍ صغيرة كبقيّة الأعمدة في القاعدة (`car_washes.status`،
-- `stations.status`)، ومقابلُها في الوثيقة واحدٌ لواحد: submitted=SUBMITTED،
-- searching=SEARCHING_PROVIDER، offered=OFFERED_TO_PROVIDER … إلخ.
create sequence if not exists public.fix_ref_seq;

create table if not exists public.fix_requests (
  id           uuid primary key default gen_random_uuid(),
  human_ref    text not null unique,
  customer_id  uuid not null,
  service      text not null references public.fix_services(slug),
  vehicle_id   uuid references public.fix_vehicles(id) on delete set null,
  -- لقطةُ السيارة وقتَ الطلب: حذفُ المركبة لاحقاً لا يُفرغ سجلّاً تاريخيّاً.
  vehicle_text text,
  city         text not null,
  district     text,
  area_text    text,
  lat          double precision,
  lng          double precision,
  -- 'gps' دقيقٌ من الجهاز، 'pin' ثبّته بيده، 'none' وصفٌ بلا إحداثيّات.
  -- والاسمُ `loc_precision` لا `precision`: الأخيرةُ كلمةٌ مفتاحيّةٌ في SQL
  -- (DOUBLE PRECISION)، وعمودٌ باسمها يعمل حتّى يمرّ على أداةٍ لا تقتبسه.
  loc_precision text not null default 'none' check (loc_precision in ('gps', 'pin', 'none')),
  road_name    text,
  landmark     text,
  direction    text,
  instructions text check (instructions is null or char_length(instructions) <= 400),
  -- وجهةُ الإنزال — إلزاميّةٌ للسطحة، يفرضها الحارس.
  dropoff_text text,
  dropoff_lat  double precision,
  dropoff_lng  double precision,
  dropoff_city text,
  -- أجوبةُ حقول الخدمة (fix_services.asks).
  answers      jsonb not null default '{}',
  notes        text check (notes is null or char_length(notes) <= 400),
  -- رقمُ التواصل لهذا الطلب. يُملأ تلقائيّاً من رقم الحساب (وهو مُتحقَّقٌ
  -- منه بـOTP وقتَ التسجيل — `phoneToEmail` في lib/phone.ts)، ويبقى قابلاً
  -- للتبديل: صاحبُ الحساب قد يكون في سيّارةٍ ورقمُ من معها غيرُ رقمه.
  contact_phone text check (contact_phone is null or contact_phone ~ '^07\d{9}$'),
  -- إصابات؟ يرفع الأولويّةَ ويعرض تحذيرَ الطوارئ (AC-22).
  injuries     boolean not null default false,
  priority     smallint not null default 2 check (priority between 1 and 3),
  status       text not null default 'draft' check (status in (
                 'draft', 'submitted', 'triaging', 'searching', 'offered', 'accepted',
                 'en_route', 'arrived', 'in_progress', 'awaiting_quote',
                 'awaiting_customer', 'awaiting_extra', 'awaiting_parts',
                 'completed', 'closed', 'cancelled', 'unavailable', 'disputed', 'resolved')),
  provider_id  uuid references public.fix_providers(id) on delete set null,
  -- المبلغُ النهائيُّ بالدينار كعددٍ صحيح — لا كسورَ في المال (AC-17).
  total_iqd    integer check (total_iqd is null or total_iqd >= 0),
  paid_method  text check (paid_method is null or paid_method in ('cash', 'online')),
  paid_at      timestamptz,
  rating       smallint check (rating is null or rating between 1 and 5),
  review       text check (review is null or char_length(review) <= 300),
  cancel_reason text,
  created_at   timestamptz not null default now(),
  submitted_at timestamptz,
  closed_at    timestamptz
);
create index if not exists fix_requests_customer_idx on public.fix_requests(customer_id, created_at desc);
create index if not exists fix_requests_provider_idx on public.fix_requests(provider_id, created_at desc);
create index if not exists fix_requests_ops_idx on public.fix_requests(city, status, created_at desc);
-- غرفةُ العمليّات تفتح على المفتوح: فهرسٌ جزئيٌّ صغير يخدم شاشتَها الأولى.
create index if not exists fix_requests_open_idx on public.fix_requests(created_at desc)
  where status in ('submitted', 'triaging', 'searching', 'offered', 'accepted', 'en_route', 'arrived', 'in_progress', 'awaiting_quote', 'awaiting_customer', 'awaiting_extra');

-- سجلُّ الانتقالات: من، إلى، مَن، متى، لماذا — ومفتاحُ منعِ التكرار.
create table if not exists public.fix_events (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.fix_requests(id) on delete cascade,
  from_status text,
  to_status   text not null,
  actor_id    uuid,
  actor_role  text not null check (actor_role in ('customer', 'provider', 'admin', 'system')),
  reason      text,
  idem_key    text,
  at          timestamptz not null default now()
);
create index if not exists fix_events_request_idx on public.fix_events(request_id, at);
-- المفتاحُ نفسُه مرّتين = ضغطةٌ مكرّرةٌ أو شبكةٌ أعادت الإرسال (AC-20).
create unique index if not exists fix_events_idem_uniq on public.fix_events(request_id, idem_key)
  where idem_key is not null;

-- العروضُ المُرسلة للمزوّدين. واحدٌ يقبل، والباقي يسقط (AC-10).
create table if not exists public.fix_offers (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.fix_requests(id) on delete cascade,
  provider_id uuid not null references public.fix_providers(id) on delete cascade,
  status      text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'expired', 'withdrawn')),
  reason      text,
  offered_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  answered_at timestamptz
);
create index if not exists fix_offers_provider_idx on public.fix_offers(provider_id, status, offered_at desc);
create unique index if not exists fix_offers_one_open on public.fix_offers(request_id) where status = 'accepted';

-- عروضُ السعر: نسخةٌ جديدةٌ لكلّ تعديل، ولا تُمسّ نسخةٌ وافق عليها العميل.
create table if not exists public.fix_quotes (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.fix_requests(id) on delete cascade,
  version     smallint not null check (version >= 1),
  provider_id uuid references public.fix_providers(id) on delete set null,
  author_role text not null check (author_role in ('provider', 'admin')),
  -- [{label, amount_iqd}] — التفصيلُ ظاهرٌ دائماً، لا مبلغٌ واحدٌ غامض.
  breakdown   jsonb not null default '[]',
  total_iqd   integer not null check (total_iqd >= 0),
  note        text check (note is null or char_length(note) <= 300),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'superseded')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  answered_at timestamptz
);
create unique index if not exists fix_quotes_version_uniq on public.fix_quotes(request_id, version);
create index if not exists fix_quotes_request_idx on public.fix_quotes(request_id, version desc);

-- ── ٥ · التسعيرة — تُنشأ فارغةً عمداً ────────────────────────────────────
--
-- بند ٢٠ من الوثيقة: أسعارُ السطحات والفنّيين قرارٌ إداريٌّ «يجب ألّا يخترعه
-- المطوّر». فالجدولُ هنا والأرقامُ من لوحة الإدارة. وما لم يُملأ صفٌّ تقول
-- الواجهةُ «الأجرة تُحسب بعد الكشف» — لا رقمَ مخترع.
create table if not exists public.fix_pricing (
  id          uuid primary key default gen_random_uuid(),
  service     text not null references public.fix_services(slug) on delete cascade,
  city        text,  -- null = كلُّ المدن
  zone        text not null default 'city' check (zone in ('city', 'outskirts', 'highway', 'intercity')),
  base_iqd    integer check (base_iqd is null or base_iqd >= 0),
  per_km_iqd  integer check (per_km_iqd is null or per_km_iqd >= 0),
  callout_iqd integer check (callout_iqd is null or callout_iqd >= 0),
  night_iqd   integer check (night_iqd is null or night_iqd >= 0),
  note        text check (note is null or char_length(note) <= 200),
  active      boolean not null default true,
  updated_by  uuid,
  updated_at  timestamptz not null default now()
);
create unique index if not exists fix_pricing_key_uniq
  on public.fix_pricing(service, coalesce(city, '*'), zone);
comment on table public.fix_pricing is 'تسعيرةُ الصيانة — تُملأ من لوحة الإدارة. الفراغُ يعني «تُحسب بعد الكشف»، لا صفراً.';

-- ── ٦ · الإعدادات وأعلامُ الميزات ────────────────────────────────────────
--
-- في `app_config` القائم، لا جدولَ ثانٍ. وما ليس جاهزاً يبقى مطفأً — لا
-- يُعرض كأنّه يعمل (بند ١٧).
insert into public.app_config (key, value) values
  ('fix_enabled',             'false'),  -- القسمُ كلُّه: مطفأٌ للجمهور، مفتوحٌ للإدارة
  ('fix_emergency_enabled',   'true'),   -- فزعةُ الطريق — جاهزةٌ في هذه المرحلة
  ('fix_workshop_enabled',    'false'),  -- حجزُ الورش — المرحلة الثانية
  ('fix_auto_dispatch',       'false'),  -- الإسنادُ الآليّ — يدويٌّ من العمليّات أوّلاً
  ('fix_subscriptions',       'false'),  -- الباقات — قرارٌ ماليٌّ لم يُحسم
  ('fix_online_payments',     'false'),  -- بوّابةُ دفع — لا تعاقدَ ولا مفاتيح
  ('fix_live_tracking',       'false'),  -- تتبّعُ الفنّي الحيّ — المرحلة الثالثة
  ('fix_offer_minutes',       '7'),      -- مهلةُ قبول المزوّد للعرض
  ('fix_support_phone',       ''),       -- فارغٌ = لا يُعرض رقمُ دعم
  ('fix_cities',              '')        -- فارغٌ = لا مدينةَ مفتوحةٌ بعد
on conflict (key) do nothing;

-- ── ٧ · الدوالّ المساعدة ─────────────────────────────────────────────────

create or replace function public.fix_cfg(p_key text, p_default text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select value from app_config where key = p_key), ''), p_default);
$$;
revoke all on function public.fix_cfg(text, text) from public;
grant execute on function public.fix_cfg(text, text) to anon, authenticated, service_role;

create or replace function public.fix_flag(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select value from app_config where key = p_name), 'false') = 'true';
$$;
revoke all on function public.fix_flag(text) from public;
grant execute on function public.fix_flag(text) to anon, authenticated, service_role;

create or replace function public.fix_is_admin(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select p_user is not null and exists (select 1 from profiles p where p.id = p_user and p.role = 'admin');
$$;
revoke all on function public.fix_is_admin(uuid) from public;
grant execute on function public.fix_is_admin(uuid) to anon, authenticated, service_role;

/** صاحبُ المزوّد أو الإدارة. مرآةُ `manages_wash`. */
create or replace function public.manages_fix(p_provider uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_user is null then false else
       exists (select 1 from fix_providers f where f.id = p_provider and f.owner_id = p_user)
    or fix_is_admin(p_user)
  end;
$$;
revoke all on function public.manages_fix(uuid, uuid) from public;
grant execute on function public.manages_fix(uuid, uuid) to anon, authenticated, service_role;

/** مزوّدُ هذا الحساب إن وُجد — الواجهةُ تسأل به عن لوحته. */
create or replace function public.my_fix_provider()
returns uuid language sql stable security definer set search_path = public as $$
  select id from fix_providers where owner_id = auth.uid() limit 1;
$$;
revoke all on function public.my_fix_provider() from public;
grant execute on function public.my_fix_provider() to authenticated, service_role;

/** هل المزوّدُ ضمن مناوبته الآن؟ بتوقيت بغداد، ومع المناوبة العابرة لمنتصف الليل. */
create or replace function public.fix_on_shift(p public.fix_providers)
returns boolean language sql stable as $$
  select case
    when p.is_24h then true
    when p.opens_at = p.closes_at then true
    when p.opens_at < p.closes_at
      then (now() at time zone 'Asia/Baghdad')::time between p.opens_at and p.closes_at
    else (now() at time zone 'Asia/Baghdad')::time >= p.opens_at
      or (now() at time zone 'Asia/Baghdad')::time <= p.closes_at
  end;
$$;

/** رقمُ صاحب الحساب كما سجّل به.
 *
 *  الحساباتُ هنا مفتاحُها الهاتف، و`lib/phone.ts` يحوّله إلى بريدٍ صناعيّ
 *  `p7XXXXXXXXX@muhta.app`. فالرقمُ مستخرَجٌ من الحساب لا يُسأل عنه ثانيةً —
 *  وهو مُتحقَّقٌ منه أصلاً بـOTP وقتَ التسجيل (دالّةُ `otp`، مزوّدُ OTPIQ).
 *  وما ليس على هذه الصيغة (حسابُ إدارةٍ باسم مستخدم) يعود فارغاً. */
create or replace function public.fix_my_phone()
returns text language sql stable security definer set search_path = public, auth as $$
  select case
    when u.email ~ '^p7[0-9]{9}@muhta\.app$' then '0' || substring(u.email from 2 for 10)
    else null
  end
  from auth.users u where u.id = auth.uid();
$$;
revoke all on function public.fix_my_phone() from public;
grant execute on function public.fix_my_phone() to authenticated, service_role;

/** مرجعٌ يقرؤه الناسُ على الهاتف: «ص-00412». */
create or replace function public.fix_next_ref()
returns text language sql volatile set search_path = public as $$
  select 'ص-' || lpad(nextval('public.fix_ref_seq')::text, 5, '0');
$$;

-- ── ٨ · التوفّرُ الحقيقيّ ─────────────────────────────────────────────────
--
-- **هذه الدالّةُ هي الفرقُ بين خدمةٍ ووعد.** لا تقول «متاح» إلّا إن وُجد
-- مزوّدٌ معتمدٌ، مغطٍّ لهذه المدينة وهذه الخدمة، وحاضرٌ، وضمن مناوبته.
-- وما دونَ ذلك ثلاثُ حالاتٍ صريحةٌ لا حالةٌ واحدةٌ مبهمة.
create or replace function public.fix_availability(p_city text)
returns table (service text, state text, providers int)
language sql stable security definer set search_path = public as $$
  with live as (
    select c.service, count(*)::int as n
      from fix_coverage c
      join fix_providers p on p.id = c.provider_id
     where c.enabled
       and c.city = p_city
       and p.status = 'approved'
       and p.availability = 'online'
       and fix_on_shift(p)
     group by c.service
  ),
  covered as (
    select c.service, count(*)::int as n
      from fix_coverage c
      join fix_providers p on p.id = c.provider_id
     where c.enabled and c.city = p_city and p.status = 'approved'
     group by c.service
  )
  select s.slug,
         case
           when coalesce(l.n, 0) > 0 then 'now'       -- «متوفّرة هسه»
           when coalesce(v.n, 0) > 0 then 'offshift'  -- «تتوفّر بالحجز» — مزوّدٌ خارجَ دوامه
           else 'none'                                 -- «ماكو مزوّد متاح حالياً»
         end,
         coalesce(l.n, 0)
    from fix_services s
    left join live l    on l.service = s.slug
    left join covered v on v.service = s.slug
   where s.active;
$$;
revoke all on function public.fix_availability(text) from public;
grant execute on function public.fix_availability(text) to anon, authenticated, service_role;

commit;
