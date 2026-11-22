-- ═══ ما أُعلن مُنجَزاً يُقرأ من القاعدة لا يُفترض ═════════════════════════
--
-- `20261122k` يُعيد كتابة `fix_advance` ليُغلق فيها البابَ الخلفيّ. وهو آخرُ
-- ملفٍّ في الترتيب، فسقوطُه لا يحجز شيئاً — ولا يُرى من الخارج أيضاً: الزائرُ
-- لا ينادي الدالّةَ أصلاً بعد نزع المنح، فنجاحُها وفشلُها سواءٌ في الاختبار.
--
-- وقد كُتب في التقرير وفي رسالة الالتزام أنّ البابَ أُغلق في ثلاث دوالّ.
-- **فيُقرأ النصُّ من `pg_proc` ويُكتب الجوابُ حيث يُقرأ من الخارج** — دعوى
-- تُعلَن ولا تُتحقَّق ليست دعوى.
--
-- ولا يسقط هذا الملفّ: سقوطُه يُخفي الجوابَ الذي بُني ليُظهره.
begin;

do $diag$
declare src text; ok boolean;
begin
  select pg_get_functiondef(p.oid) into src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'fix_advance';

  ok := src is not null and src like '%v_uid is null and fix_is_server()%';

  insert into app_config (key, value)
  values ('fix_diag_advance', case when ok then 'closed' else 'OPEN — fix_advance ما زالت تمنح دورَ النظام لمن لا مستخدمَ له' end)
  on conflict (key) do update set value = excluded.value;
end $diag$;

commit;
