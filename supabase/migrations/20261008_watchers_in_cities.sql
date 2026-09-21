-- عددُ المشتركين في **عدّة مدنٍ معاً** — رأساً واحداً لا مجموعَ أعمدة.
--
-- ── لماذا دالّةٌ ثانية و`watchers_by_city` موجودة ────────────────────────
--
-- تلك تردّ صفّاً لكلّ مدينة، وهو ما يلزم لوحةَ الإدارة. أمّا إعلانُ المغاسل
-- في الرئيسة فيقول: «اعرضها لـ N مشتركاً في مدنك» — ورقمٌ واحدٌ لعدّة مدن.
--
-- وجمعُ صفوف `watchers_by_city` **ليس ذلك الرقم**: من اشترك بالرمادي
-- والفلوجة يُعدّ مرّتين، ومن اختار «كلَّ المدن» يُعدّ في كلّ عمود. فمدينتان
-- فيهما ٦١٩ و٤٠٢ لا تعنيان ١٠٢١ رأساً — والفرقُ يزداد بعدد المدن.
--
-- ورقمٌ منفوخٌ في إعلانٍ يُكتشف يوم يُسجّل صاحبُ المغسلة فلا يجد ما وُعد به.
-- فالعدُّ هنا `count(distinct address)` على الشرط كلِّه دفعةً واحدة.
--
-- ── وكما أختُها ─────────────────────────────────────────────────────────
--
-- `security definer` لأنّ `alerts` لا تمنح `select` لأحد، ومجمَّعةٌ فلا يخرج
-- عنوانُ دفعٍ واحد (كما `station_audience` و`watchers_by_city`). والمنحُ
-- لـ`authenticated` وحدَها — لا `anon`: مدى المنصّة رقمٌ تجاريّ، ويُعرض لمن
-- دخل لا لكلّ من يحمل المفتاح العامّ.

begin;

create or replace function public.watchers_in_cities(p_cities text[])
returns integer
language sql
security definer
set search_path = public
as $$
  select count(distinct a.address)::int
    from alerts a
   where a.station_id is null
     -- من اختار «كل المدن» يُحتسب: هو ينتظر خبر الأنبار كلها، ومغسلةٌ في
     -- أيّ مدينةٍ منها جزءٌ من ذلك. (نصُّ watchers_by_city نفسُه.)
     and (a.city is null or a.city = any(p_cities));
$$;

comment on function public.watchers_in_cities(text[]) is
  'عددُ المشتركين في هذه المدن مجتمعةً — رؤوسٌ لا اشتراكات، ومن اختار كلَّ المدن معهم.';

revoke all on function public.watchers_in_cities(text[]) from public;
grant execute on function public.watchers_in_cities(text[]) to authenticated, service_role;

commit;
