-- ═══ توسّعُ الرقعة: أبو غريب تُعلن نفسَها ═════════════════════════════════
--
-- «عندما نعتمد أوّلَ محطة من أبو غريب يتم نشر هذه الصيغة، ودعوةُ المستخدمين
-- لإضافة مدينة أبو غريب لإشعاراتهم. وبعد عشر دقائق من إضافة أوّل محطة تُنشر
-- الصيغة، وبعد عشر دقائق أخرى تُنشر المحطةُ التي اعتُمدت كإشعارٍ لجميع
-- المشتركين» — صاحبُ المنصّة، ٢٥ أيلول ٢٠٢٦.
--
-- ── لماذا في القاعدة لا في اللوحة ─────────────────────────────────────────
--
-- لأنّ الحدثَ ليس ضغطةَ زرٍّ في اللوحة: الاعتمادُ يقع من `admin_set_station_status`
-- (لوحةُ الإدارة)، وقد يقع من بوت تيليجرام أو من دورِ الخدمة. فلو عُلّق النشرُ
-- على شاشةٍ بعينها لَمرّت أوّلُ محطةٍ من بابٍ آخر ولم يُعلن عنها شيء — ولا
-- أوّلَ مرّةٍ ثانية.
--
-- والصفُّ **يُدرَج مجدولاً لا مُرسَلاً**: `send_at` في المستقبل و`sent_at` فارغة.
-- فتلتقطه مِكنسةُ `notify-favorites` كلَّ دقيقتين وتناديَ `announce` — وهو
-- الطريقُ نفسُه الذي يسلكه كلُّ خبرِ منصّةٍ مجدولٍ من `PlatformNotice`. لا
-- كرونَ جديد، ولا دالّةَ حافّةٍ جديدة، ولا سرَّ جديد.
--
-- والحالةُ (`platform_stories`) لا تحتاج مِكنسةً أصلاً: سياسةُ القراءة
-- `published_at <= now()`، فيكفي أن تُدرَج بموعدها.
--
-- ── مرّةً واحدةً إلى الأبد ─────────────────────────────────────────────────
--
-- الحارسُ صفٌّ في `platform_launches` مفتاحُه اسمُ المدينة، يُدرَج بـ
-- `on conflict do nothing` داخل معاملة التحديث نفسِها. فلو ضُغط «اعتماد»
-- مرّتين، أو أُوقفت المحطةُ ثمّ أُعيدت، أو اعتُمدت محطةٌ ثانيةٌ من أبو غريب
-- — لا يُدرَج الخبرُ مرّتين. ولو أُلغيت معاملةُ الاعتماد رجع الحارسُ معها،
-- فلا يُحرق الخبرُ على محطةٍ لم تُعتمد.
--
-- ويُشترط معه أنّها **أوّلُ** معتمدةٍ فعلاً (`not exists … id <> new.id`):
-- فنصُّ الخبر يقول «أوّل محطة»، ولا يُقال ما ليس صحيحاً لو سبقتها أخرى.
-- (وحتى اليوم لا معتمدَ في أبو غريب — ٥١ محطةً كلُّها في الأنبار.)
--
-- ── وتراجعٌ قبل الموعد ────────────────────────────────────────────────────
--
-- بين الاعتماد والإشعار عشرون دقيقة. لو خرجت المحطةُ من الاعتماد فيها
-- (رفضٌ أو إيقاف) لَخرج إشعارٌ يفتح صفحةً لا يراها أحد. فالتراجعُ يُطفئ
-- الصفَّ المجدولَ ما دام لم يُرسل — والحارسُ يبقى، فلا يُعاد الخبرُ لاحقاً
-- على محطةٍ أخرى بوصفها «الأولى».
--
-- ── وليلٌ لا يُوقَظ ───────────────────────────────────────────────────────
--
-- خبرُ المنصّة بلا مدن، وهو الطريقُ الذي لا يمرّ بـ`alerts_for` — أي أنّه
-- **لا يرى أوقاتَ الهدوء** التي ضبطها الناس في `alert_prefs`. فاعتمادٌ
-- الثالثةَ فجراً كان يوقظ تسعةَ عشرَ ألفاً. فإن وقع الموعدُ بين العاشرة
-- مساءً والثامنة صباحاً بتوقيت بغداد أُجِّل الاثنان معاً إلى التاسعة صباحاً،
-- والعشرُ دقائق بينهما كما هي. والموعدُ المؤجَّلُ ظاهرٌ لصاحب المنصّة في
-- «الأخبار المنتظرة» باللوحة، فلا يُفاجَأ بصمت.
begin;

-- ── ١ · الحارس ────────────────────────────────────────────────────────────
create table if not exists public.platform_launches (
  key               text primary key,
  station_id        uuid references public.stations(id) on delete set null,
  -- ما أنشأه الحدث، ليُطوى بدقّةٍ إن تراجع الاعتماد قبل موعده
  story_id          uuid,
  notice_id         uuid,
  station_notice_id uuid,
  at                timestamptz not null default now()
);

alter table public.platform_launches add column if not exists story_id          uuid;
alter table public.platform_launches add column if not exists notice_id         uuid;
alter table public.platform_launches add column if not exists station_notice_id uuid;

comment on table public.platform_launches is
  'ما أُعلن مرّةً واحدةً إلى الأبد — مفتاحُه اسمُ المدينة أو الحدث. لا سياسةَ له: دورُ الخدمة وحدَه.';

alter table public.platform_launches enable row level security;

-- ── ٢ · موعدٌ لا يقع في الليل ─────────────────────────────────────────────
create or replace function public.launch_send_at(p_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select case
    when (p_at at time zone 'Asia/Baghdad')::time >= time '22:00'
      then (((p_at at time zone 'Asia/Baghdad')::date + 1 + time '09:00')
              at time zone 'Asia/Baghdad')
    when (p_at at time zone 'Asia/Baghdad')::time < time '08:00'
      then (((p_at at time zone 'Asia/Baghdad')::date + time '09:00')
              at time zone 'Asia/Baghdad')
    else p_at
  end;
$$;

comment on function public.launch_send_at(timestamptz) is
  'موعدُ إشعارٍ لا يوقظ أحداً: ما وقع بين ٢٢:٠٠ و٠٨:٠٠ بتوقيت بغداد يُؤجَّل إلى ٠٩:٠٠.';

-- ── ٣ · الحدث ─────────────────────────────────────────────────────────────
create or replace function public.first_city_station_launch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_city    constant text := 'أبو غريب';
  v_first   timestamptz;
  v_second  timestamptz;
  v_story   uuid;
  v_notice  uuid;
  v_second_notice uuid;
  l         public.platform_launches%rowtype;
begin
  if new.city is distinct from v_city then
    return new;
  end if;

  -- تراجعٌ قبل الموعد: يُطفأ ما لم يخرج بعد، ولا يُلمس ما خرج.
  if new.status is distinct from 'approved' then
    select * into l from public.platform_launches where key = v_city;
    if not found or l.station_id is distinct from new.id then
      return new;
    end if;

    -- خبرُ المحطة لا يخرج على محطةٍ خرجت من الاعتماد.
    update public.announcements set active = false
     where id = l.station_notice_id and sent_at is null;

    -- ولو لم يخرج خبرُ التوسّع بعدُ فلا شيءَ قيل للناس: يُطوى كلُّه ويُفكّ
    -- الحارس، فيُعلَن كاملاً حين تُعتمد محطةٌ فعلاً. وإن كان قد خرج فلا
    -- يُسترجع، ويبقى الحارسُ مشدوداً — لا يُقال «بدأنا» مرّتين.
    if exists (
      select 1 from public.announcements
       where id = l.notice_id and sent_at is null
    ) then
      update public.announcements set active = false where id = l.notice_id;
      update public.platform_stories set active = false where id = l.story_id;
      delete from public.platform_launches where key = v_city;
    end if;
    return new;
  end if;

  -- اعتمادٌ قائمٌ أصلاً: لا حدث.
  if tg_op = 'UPDATE' and old.status = 'approved' then
    return new;
  end if;

  if coalesce(new.is_demo, false) then
    return new;
  end if;

  -- وأن تكون الأولى فعلاً — النصُّ يقولها.
  if exists (
    select 1 from public.stations s
     where s.city = v_city
       and s.status = 'approved'
       and coalesce(s.is_demo, false) = false
       and s.id <> new.id
  ) then
    return new;
  end if;

  insert into public.platform_launches (key, station_id)
  values (v_city, new.id)
  on conflict (key) do nothing;
  if not found then
    return new;
  end if;

  v_first  := public.launch_send_at(now() + interval '10 minutes');
  v_second := v_first + interval '10 minutes';

  -- ── الحالة ──────────────────────────────────────────────────────────────
  -- العنوانُ قبل الشرطة هو ما يظهر تحت الحلقة (`platformShort`): «أبو غريب».
  insert into public.platform_stories (title, lines, href, label, published_at, active)
  values (
    'أبو غريب — توسّع التغطية',
    array[
      'بدأنا بإدخال محطات أبو غريب إلى المحطة التقنية بصورة تدريجية.',
      'تُضاف المحطة بعد التحقّق من موقعها وصاحبها، فتظهر أوقاتُها ووقودُها كبقيّة المحطات.',
      'أضف «أبو غريب» إلى مدن تنبيهاتك ليصلك خبرُ الوقود فيها أوّلاً بأوّل.'
    ],
    '/alerts',
    'أضف أبو غريب لتنبيهاتي',
    v_first,
    true
  )
  returning id into v_story;

  -- ── الخبرُ الأوّل: الإشعارُ والإعلان صفٌّ واحد ──────────────────────────
  -- (`cities` فارغة ⇒ يقرؤه `notify-favorites` خبرَ منصّةٍ فيرسل المتنَ كما
  --  هو إلى كلّ جهاز، ويظهر الصفُّ في «الأخبار» حين يُختم `sent_at`.)
  insert into public.announcements
    (title, body, source, cities, product, station_name, url, kind,
     send_at, expires_at, active)
  values (
    'توسّعت التغطية: أبو غريب',
    'بدأنا بإدخال محطات أبو غريب إلى المحطة التقنية بصورة تدريجية. أضف أبو غريب إلى مدن تنبيهاتك ليصلك خبرُ الوقود فيها.',
    'إدارة المحطة التقنية',
    null,
    null,
    null,          -- لا اسمَ محطة: لا يظهر في اللوحة الحمراء
    '/alerts',     -- الضغطةُ تنزل على صفحة التنبيهات — وهي الدعوةُ نفسُها
    'launch',
    v_first,
    v_first + interval '7 days',
    true
  )
  returning id into v_notice;

  -- ── الخبرُ الثاني: المحطةُ نفسُها، بعد عشر دقائق ───────────────────────
  -- بلا `url`: `notify-favorites` تشتقّها من `linked_station_id` فتصير
  -- `/station/<id>` — صفحةُ المحطة لا الصفحةُ الرئيسة.
  insert into public.announcements
    (title, body, source, cities, product, station_name, subject,
     linked_station_id, kind, send_at, expires_at, active)
  values (
    'أوّلُ محطةٍ من أبو غريب في المنصّة',
    'انضمّت «' || btrim(new.name) || '» في أبو غريب إلى المحطة التقنية. تابع توفّرَ الوقود فيها داخل التطبيق.',
    'إدارة المحطة التقنية',
    null,
    null,
    null,
    btrim(new.name),
    new.id,
    'launch',
    v_second,
    v_second + interval '3 days',
    true
  )
  returning id into v_second_notice;

  update public.platform_launches
     set story_id = v_story, notice_id = v_notice, station_notice_id = v_second_notice
   where key = v_city;

  return new;
end;
$$;

comment on function public.first_city_station_launch() is
  'أوّلُ محطةٍ معتمدةٍ في أبو غريب: حالةٌ وخبرٌ بعد عشر دقائق، وخبرُ المحطة بعد عشرين — مرّةً واحدة.';

drop trigger if exists stations_first_city_launch on public.stations;
create trigger stations_first_city_launch
  after insert or update of status on public.stations
  for each row execute function public.first_city_station_launch();

-- ── ٤ · فحصٌ يمنع الصمت ───────────────────────────────────────────────────
do $$
begin
  assert exists (
    select 1 from pg_trigger
     where tgname = 'stations_first_city_launch' and not tgisinternal
  ), 'الزنادُ لم يُركَّب';
  assert public.launch_send_at('2026-09-25T00:30:00+03:00'::timestamptz)
       = '2026-09-25T09:00:00+03:00'::timestamptz, 'فجرٌ لم يُؤجَّل';
  assert public.launch_send_at('2026-09-25T23:30:00+03:00'::timestamptz)
       = '2026-09-26T09:00:00+03:00'::timestamptz, 'ليلٌ لم يُؤجَّل إلى الغد';
  assert public.launch_send_at('2026-09-25T14:00:00+03:00'::timestamptz)
       = '2026-09-25T14:00:00+03:00'::timestamptz, 'نهارٌ أُزيح بلا سبب';
end $$;

commit;
