-- ═══ كفُّ الإزعاج: يُنشر كلَّ يوم، ولا يُرسَل إلّا عند الضرورة ═════════════
--
-- «أريد حلّاً لكفّ الإزعاج. من يحتاج الإشعارات يوميّاً نرسل له، ومن لا يحتاج
-- تكون عنده داخل النظام. الإشعارات الماضية للاثنين، يُضغط عليها وتظهر
-- بالتتابع للأيّام الماضية. سنحدّث الحالات باستمرار داخل التطبيق، ولن نرسل
-- الإشعارات إلّا في الأزمات أو الضرورة» — صاحبُ المنصّة، ٢٨ أيلول ٢٠٢٦.
--
-- وسببُه مقيسٌ لا مظنون: ٣٬٣٨٨ مستعملَ أندرويد (٢٣٪ منهم) عندهم التطبيقُ
-- ولا تصلهم رسالة — أطفؤوا الإشعارات من الهاتف. ومن أطفأها لا يعود. فالعلاجُ
-- أن يقلّ الإرسالُ قبل أن يُطفئها الباقون، لا أن يُلاحقوا.
--
-- ── ثلاثُ قطعٍ، وواحدةٌ منها وحدَها هي المفتاح ────────────────────────────
--
--   ١) `alert_prefs.level` — اختيارُ الشخص: 'default' يتبع سياسةَ المنصّة،
--      'daily' يريد كلَّ شيء، 'urgent' لا يريد إلّا الضروريّ.
--   ٢) `announcements.urgency` — درجةُ الخبر: 'daily' أو 'urgent'.
--   ٣) `app_config.push_mode` — **المفتاحُ الواحد**: 'all' كما اليوم، أو
--      'urgent_only' فلا يُرسَل الروتينيُّ إلّا لمن طلبه صراحةً.
--
-- والقيمةُ الابتدائيّةُ 'all' عمداً: **هذه الهجرةُ لا تغيّر سلوكَ أحد.** كلُّ
-- شيءٍ يبقى كما هو حتى يُقلب المفتاحُ بيدٍ واعية.
--
-- ولماذا مفتاحٌ واحدٌ لا تبديلُ تسعةَ عشرَ ألفَ صفّ: القلبُ لحظيٌّ والرجوعُ
-- لحظيّ. وتبديلُ الصفوف يُفقد اختيارَ من اختار، ولا رجعةَ فيه.
--
-- ── ولا تُمَسّ `alerts_for` ───────────────────────────────────────────────
--
-- هي قلبُ كلّ إشعارٍ في المنصّة، وحذفُها وإنشاؤها بمعاملٍ جديدٍ خطرٌ لا يوازيه
-- مكسب: خطأٌ فيها يُسكت الإشعاراتِ كلَّها. فالتصفيةُ تقع في الدوالّ الطرفيّة
-- بعد نداءِها، من قائمتين صغيرتين تردّهما `push_policy()` — فمن اختار شيئاً
-- هم قلّةٌ، والقائمتان تبقيان صغيرتين.
--
-- ── وأبو غريب مستثناة ────────────────────────────────────────────────────
--
-- «وهذا يستثني حالةَ أبو غريب». فخبرا إطلاقها (20261012) يُدرجان
-- `urgency = 'urgent'`، فيخرجان مهما كان وضعُ المفتاح.
begin;

-- ── ١ · اختيارُ الشخص ─────────────────────────────────────────────────────
alter table public.alert_prefs
  add column if not exists level text not null default 'default';

do $$ begin
  alter table public.alert_prefs
    add constraint alert_prefs_level_ck check (level in ('default', 'daily', 'urgent'));
exception when duplicate_object then null; end $$;

comment on column public.alert_prefs.level is
  'default يتبع app_config.push_mode؛ daily يريد كلَّ إشعار؛ urgent لا يريد إلّا الضروريّ.';

-- ── ٢ · درجةُ الخبر ───────────────────────────────────────────────────────
alter table public.announcements
  add column if not exists urgency text not null default 'daily';

do $$ begin
  alter table public.announcements
    add constraint announcements_urgency_ck check (urgency in ('daily', 'urgent'));
exception when duplicate_object then null; end $$;

comment on column public.announcements.urgency is
  'daily خبرٌ يوميّ (جدول، وصولُ وقود)؛ urgent أزمةٌ أو ضرورة — يخرج مهما كان push_mode.';

-- ── ٣ · المفتاح ───────────────────────────────────────────────────────────
insert into public.app_config (key, value) values ('push_mode', 'all')
on conflict (key) do nothing;

-- ── ٤ · ما تقرؤه الدوالُّ الطرفيّة قبل كلّ إرسال ──────────────────────────
create or replace function public.push_policy()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'mode',  coalesce((select value from app_config where key = 'push_mode'), 'all'),
    -- من قال «لا تُرسل لي إلّا الضروريّ»
    'muted', coalesce((select array_agg(address) from alert_prefs where level = 'urgent'), '{}'::text[]),
    -- ومن قال «أريد كلَّ شيء» — وهؤلاء وحدَهم يصلهم الروتينيُّ في وضع urgent_only
    'daily', coalesce((select array_agg(address) from alert_prefs where level = 'daily'), '{}'::text[])
  );
$$;

comment on function public.push_policy() is
  'سياسةُ الإرسال الآن: الوضعُ، ومن أسكت نفسَه، ومن طلب اليوميّ. تقرؤها الدوالُّ الطرفيّةُ بدورِ الخدمة.';

revoke all on function public.push_policy() from public, anon, authenticated;

-- ── ٥ · وضعُ الشخص لاختياره ───────────────────────────────────────────────
--
-- معاملٌ سادسٌ يلزمه حذفٌ ثمّ إنشاء: `create or replace` مع معاملٍ جديد يُنشئ
-- حِملاً زائداً لا بديلاً، فترى PostgREST مرشّحَين وتردّ PGRST203
-- (مكتوبٌ في 20260818:70 و20260910:29).
drop function if exists public.alerts_set_prefs(text, smallint, smallint, timestamptz);

create function public.alerts_set_prefs(
  p_address text,
  p_from    smallint    default null,
  p_to      smallint    default null,
  p_paused  timestamptz default null,
  -- null تعني «لا تلمس المستوى» — فالنداءاتُ القائمةُ من شاشة أوقات الهدوء
  -- لا تمسح اختياراً ضُبط من شاشةٍ أخرى.
  p_level   text        default null
)
returns void
language sql
security definer
set search_path = public
as $fn$
  insert into alert_prefs (address, hours_from, hours_to, paused_until, level, updated_at)
  values (p_address, p_from, p_to, p_paused, coalesce(p_level, 'default'), now())
  on conflict (address) do update
    set hours_from   = excluded.hours_from,
        hours_to     = excluded.hours_to,
        paused_until = excluded.paused_until,
        level        = coalesce(p_level, alert_prefs.level),
        updated_at   = now();
$fn$;

revoke all on function public.alerts_set_prefs(text, smallint, smallint, timestamptz, text) from public;
grant execute on function public.alerts_set_prefs(text, smallint, smallint, timestamptz, text) to anon, authenticated;

-- ── ٦ · صندوقُ الإشعارات: ما مضى، بالتتابع ────────────────────────────────
--
-- سياسةُ قراءة `announcements` تشترط `expires_at > now()`، فما انقضى يختفي.
-- وهذا صحيحٌ للشريط الحيّ وخطأٌ للأرشيف: الصندوقُ غرضُه أن يجد المرءُ ما
-- **فاته**. فدالّةٌ تقرأ ما مضى أيضاً.
--
-- ولا تكشف جديداً: كلُّ صفٍّ هنا خرج إشعاراً إلى عشرين ألفَ هاتفٍ يومَ خروجه.
-- والشرطان الباقيان كما هما: `active` و`sent_at is not null` — فلا يُرى خبرٌ
-- مجدولٌ قبل موعده.
create or replace function public.inbox_for(
  p_cities text[] default null,
  p_limit  int    default 120
)
returns table(
  id       uuid,
  title    text,
  body     text,
  note     text,
  source   text,
  cities   text[],
  kind     text,
  urgency  text,
  url      text,
  station  uuid,
  sent_at  timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.title, a.body, a.note, a.source, a.cities, a.kind,
         a.urgency, a.url, a.linked_station_id, a.sent_at
    from announcements a
   where a.active
     and a.sent_at is not null
     -- خبرُ المنصّة (بلا مدن) يصل الجميع؛ وخبرُ المدينة لمن اختارها.
     -- وبلا اختيارٍ يُعرض كلُّ شيء — فمن لم يختر مدينةً بعد يرى ما يجري.
     and (p_cities is null or array_length(p_cities, 1) is null
          or a.cities is null or a.cities && p_cities)
   order by a.sent_at desc
   limit greatest(1, least(coalesce(p_limit, 120), 400));
$$;

comment on function public.inbox_for(text[], int) is
  'أرشيفُ الإشعارات: ما أُرسل فعلاً، الأحدثُ أوّلاً، ويشمل ما انقضت صلاحيّتُه — فالصندوقُ غرضُه ما فات.';

revoke all on function public.inbox_for(text[], int) from public;
grant execute on function public.inbox_for(text[], int) to anon, authenticated;

-- ── ٧ · المفتاحُ في يد الإدارة وحدَها ─────────────────────────────────────
--
-- قراءةٌ وقلبٌ بدالّةٍ واحدة: `p_mode` فارغةً تقرأ، ومملوءةً تقلب. ولا سياسةَ
-- على `app_config` تُفتح للمتصفّح — الدالّةُ تتحقّق من الدور بنفسها وتكتب
-- بصلاحيّة مالكها، على نمط `admin_set_station_status`.
create or replace function public.admin_push_mode(p_mode text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select p.role from profiles p where p.id = auth.uid()) is distinct from 'admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_mode is not null then
    if p_mode not in ('all', 'urgent_only') then
      raise exception 'bad mode %', p_mode using errcode = '22023';
    end if;
    insert into app_config (key, value) values ('push_mode', p_mode)
    on conflict (key) do update set value = excluded.value;
  end if;
  return coalesce((select value from app_config where key = 'push_mode'), 'all');
end;
$$;

comment on function public.admin_push_mode(text) is
  'يقرأ وضعَ الإرسال أو يقلبه — all أو urgent_only. للإدارة وحدَها.';

revoke all on function public.admin_push_mode(text) from public, anon;
grant execute on function public.admin_push_mode(text) to authenticated;

commit;
