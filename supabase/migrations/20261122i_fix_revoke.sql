-- ═══ نزعُ التنفيذِ من الزائر — وهو ما يُغلق الثغرة فعلاً ══════════════════
--
-- **`revoke … from public` لا يكفي.** في مشاريع Supabase امتيازٌ افتراضيٌّ
-- يمنح `anon` تنفيذَ كلّ دالّةٍ جديدةٍ في `public`، والسحبُ من المجموعة
-- العامّة لا يمسّ منحاً باسم دور. فكلُّ دوالّ القسم وُلدت مفتوحةً للزائر
-- وهي تُصرّح بعكس ذلك:
--
--     anon ← fix_set_provider(…, approved)   =   204 نُفِّذت
--
-- ── ولماذا هذا أوّلاً ───────────────────────────────────────────────────
--
-- كان الترتيبُ: أصلح البابَ الخلفيَّ في الدوالّ ثمّ انزع المنح. فسقط ملفُّ
-- الإصلاح في CI مرّتين — ولا سبيلَ إلى سجلّه من هنا — ومعه سقط النزعُ الذي
-- يحجزه، والثغرةُ تبقى مفتوحةً في الانتظار.
--
-- فقُلب الترتيب: **ما يُغلق الباب يأتي أوّلاً**، وهو أبسطُ ما في الأمر —
-- `revoke` لا دالّةَ فيه ولا رقعة. وإصلاحُ المنطق بعده، وإن تأخّر فالبابُ
-- مغلق.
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

-- والمعلَنُ يبقى معلَناً.
grant execute on function public.fix_config() to anon, authenticated, service_role;
grant execute on function public.fix_is_server() to anon, authenticated, service_role;
grant execute on function public.fix_set_config(text, text) to authenticated, service_role;

commit;
