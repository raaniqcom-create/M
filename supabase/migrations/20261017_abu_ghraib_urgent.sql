-- ═══ أبو غريب مستثناةٌ من كفّ الإزعاج ══════════════════════════════════════
--
-- «وهذا يستثني حالةَ أبو غريب» — صاحبُ المنصّة.
--
-- فخبرا إطلاقها يُدرَجان `urgency = 'urgent'`، فيخرجان مهما كان وضعُ
-- `app_config.push_mode`. وهما خبرا مرّةٍ واحدةٍ في عمر المنصّة (حارسُ
-- `platform_launches` يمنع تكرارَهما)، فلا يصيران إزعاجاً بحال.
--
-- والدالّةُ تُعاد كتابتُها كاملةً لا تُحرَّر هجرتُها: `apply-migrations` يتخطّى
-- ما سُجّل، فتحريرُ هجرةٍ مسجَّلةٍ لا يفعل شيئاً (مكتوبٌ في رأس 20260909g).
-- وما عدا سطرَي `urgency` لم يتغيّر فيها حرف.
begin;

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

    update public.announcements set active = false
     where id = l.station_notice_id and sent_at is null;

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

  if tg_op = 'UPDATE' and old.status = 'approved' then
    return new;
  end if;

  if coalesce(new.is_demo, false) then
    return new;
  end if;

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

  insert into public.announcements
    (title, body, source, cities, product, station_name, url, kind, urgency,
     send_at, expires_at, active)
  values (
    'توسّعت التغطية: أبو غريب',
    'بدأنا بإدخال محطات أبو غريب إلى المحطة التقنية بصورة تدريجية. أضف أبو غريب إلى مدن تنبيهاتك ليصلك خبرُ الوقود فيها.',
    'إدارة المحطة التقنية',
    null,
    null,
    null,
    '/alerts',
    'launch',
    'urgent',   -- ← الاستثناء: يخرج مهما كان push_mode
    v_first,
    v_first + interval '7 days',
    true
  )
  returning id into v_notice;

  insert into public.announcements
    (title, body, source, cities, product, station_name, subject,
     linked_station_id, kind, urgency, send_at, expires_at, active)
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
    'urgent',   -- ← والاستثناء نفسُه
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
  'أوّلُ محطةٍ معتمدةٍ في أبو غريب: حالةٌ وخبرٌ بعد عشر دقائق، وخبرُ المحطة بعد عشرين — مرّةً واحدة، وبدرجة urgent فلا يكتمه كفُّ الإزعاج.';

commit;
