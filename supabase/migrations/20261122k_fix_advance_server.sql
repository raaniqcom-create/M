-- ═══ `fix_advance`: دورُ النظام لمن هو خادمٌ حقّاً ════════════════════════
--
-- آخرُ موضعٍ فيه البابُ الخلفيُّ `auth.uid() is null`. وأُغلق في `fix_offer`
-- و`fix_set_provider` قبله، وهنا تمامُه.
--
-- ── ولماذا تُكتب الدالّةُ كاملةً لا تُرقَّع ───────────────────────────────
--
-- حوولت أوّلاً بـ`pg_get_functiondef` ثمّ `replace` ثمّ `execute` — وهي
-- سابقةٌ في المستودع (`20260925_wash_sizes.sql`). فسقط الترحيلُ في CI، ولا
-- سبيلَ إلى سجلّه من هنا: المستودعُ خاصٌّ وحسابُ `gh` على هذه الحاسبة لا
-- يملكه. فقُسّم الترحيلُ أربعةً، فثبت أنّ السقوط في الملفّ الذي فيه الرقعة،
-- وأنّ ما قبله يمرّ.
--
-- فلا تُعاد محاولةٌ على علّةٍ لا تُقرأ: مئةٌ وستّون سطراً تُكتب صريحةً
-- ويدقّقها المحلّلُ قبل الدفع، خيرٌ من رقعةٍ ذكيّةٍ تسقط صامتة. والفرقُ عن
-- `20261122b_fix_flow.sql` سطرٌ واحدٌ وتعليقُه.
begin;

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

  -- **وهذا السطرُ كان البابَ الخلفيّ.** كان `if v_uid is null then` —
  -- ومعناه «ترحيلٌ أو سكربتُ خدمة»، وهو حالُ الزائر المجهول أيضاً.
  -- فصار الفحصُ على دور القاعدة: anon وauthenticated ليسا خادماً.
  if v_uid is null and fix_is_server() then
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

do $guard$
begin
  assert (select pg_get_functiondef(p.oid) from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'fix_advance')
         like '%v_uid is null and fix_is_server()%',
    'fix_advance ما زالت تمنح دورَ النظام لمن لا مستخدمَ له';
end $guard$;

commit;
