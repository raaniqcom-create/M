-- ═══ نزعُ التنفيذِ من الزائر، ودعاوى تُثبت الإغلاق ════════════════════════
--
-- **`revoke … from public` لا يكفي.** مشاريعُ Supabase فيها امتيازٌ
-- افتراضيٌّ يمنح `anon` تنفيذَ كلّ دالّةٍ جديدة في `public`، والسحبُ من
-- المجموعة العامّة لا يمسّ منحاً باسم دور. فكلُّ دوالّ هذا القسم وُلدت
-- مفتوحةً للزائر وهي تُصرّح بعكس ذلك.
--
-- فيُنزع بالاسم. وهذا حزامٌ فوق إصلاح `20261122i`: لو عاد بابٌ خلفيٌّ
-- يوماً، لا يجد الزائرُ دالّةً ينادي.
begin;

revoke execute on function
    public.fix_advance(uuid, text, text, text),
    public.fix_create(jsonb),
    public.fix_offer(uuid, uuid),
    public.fix_claim(uuid),
    public.fix_decline(uuid, text),
    public.fix_quote_add(uuid, jsonb, text),
    public.fix_quote_answer(uuid, boolean),
    public.fix_rate(uuid, smallint, text),
    public.fix_candidates(uuid),
    public.fix_ops_stats(),
    public.fix_set_provider(uuid, text, text),
    public.fix_set_availability(text),
    public.fix_set_config(text, text),
    public.fix_my_phone(),
    public.my_fix_provider(),
    public.fix_next_ref()
  from anon;

-- والمعلَنُ يبقى معلَناً: الكتالوجُ والتوفّرُ والإعدادات.
grant execute on function public.fix_config() to anon, authenticated, service_role;
grant execute on function public.fix_is_server() to anon, authenticated, service_role;
grant execute on function public.fix_set_config(text, text) to authenticated, service_role;

do $guard$
begin
  -- الزائرُ لا ينفّذ شيئاً يكتب.
  assert not has_function_privilege('anon', 'public.fix_set_config(text,text)', 'execute'),
    'anon ما زال ينفّذ fix_set_config';
  assert not has_function_privilege('anon', 'public.fix_set_provider(uuid,text,text)', 'execute'),
    'anon ما زال ينفّذ fix_set_provider';
  assert not has_function_privilege('anon', 'public.fix_offer(uuid,uuid)', 'execute'),
    'anon ما زال ينفّذ fix_offer';
  assert not has_function_privilege('anon', 'public.fix_advance(uuid,text,text,text)', 'execute'),
    'anon ما زال ينفّذ fix_advance';
  assert not has_function_privilege('anon', 'public.fix_create(jsonb)', 'execute'),
    'anon ما زال ينفّذ fix_create';

  -- والمسجَّلُ يبقى قادراً على ما يخصّه.
  assert has_function_privilege('authenticated', 'public.fix_create(jsonb)', 'execute'),
    'المستخدمُ المسجَّلُ فقد إنشاءَ الطلب';
  assert has_function_privilege('authenticated', 'public.fix_claim(uuid)', 'execute'),
    'المزوّدُ فقد قبولَ الطلب';
  assert has_function_privilege('anon', 'public.fix_config()', 'execute'),
    'الزائرُ لا يقرأ إعدادات القسم';

  -- والسرُّ لا يُقرأ بقارئ إعداداتٍ أيّاً كان.
  assert fix_cfg('cron_secret', 'محجوب') = 'محجوب', 'fix_cfg ما زالت تقرأ خارج نطاقها';
  assert wash_cfg('cron_secret', 'محجوب') = 'محجوب', 'wash_cfg ما زالت تقرأ خارج نطاقها';
  assert wash_cfg('wash_grace_days', 'x') <> 'x', 'wash_cfg فقدت مفاتيحَها الصحيحة';

  -- والبابُ الخلفيُّ أُغلق في نصّ الدالّة نفسِه.
  assert (select pg_get_functiondef(p.oid) from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'fix_advance')
         like '%v_uid is null and fix_is_server()%',
    'fix_advance ما زالت تمنح دورَ النظام لمن لا مستخدمَ له';
end $guard$;

commit;
