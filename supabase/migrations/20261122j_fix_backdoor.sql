-- ═══ البابُ الخلفيُّ، ومعه مرآةٌ تُرينا الخطأ ════════════════════════════
--
-- `auth.uid() is null` كُتب ليعني «ترحيلٌ أو سكربتُ خدمة»، وهو حالُ الزائر
-- المجهول أيضاً. فيُستبدل بـ`fix_is_server()` التي تفحص دورَ القاعدة.
--
-- ── ولماذا كلُّ هذا الالتفاف ────────────────────────────────────────────
--
-- هذا الإصلاحُ بعينُه سقط في CI **مرّتين**، بصيغتين مختلفتين: مرّةً برقعةِ
-- `pg_get_functiondef`، ومرّةً بدونها. ولا أقرأ سجلَّ Actions من هذه
-- الحاسبة: المستودعُ خاصٌّ وحسابُ `gh` عليها لا يملكه. فالعلّةُ **لا تُقرأ**،
-- وثلاثُ محاولاتٍ على علّةٍ لا تُقرأ تخمينٌ لا هندسة.
--
-- فتُنفَّذ كلُّ قطعةٍ داخل `execute` ويُلتقط خطؤها، ويُكتب في `app_config`
-- تحت مفتاحٍ ببادئة `fix_` — وتلك البادئةُ وحدَها ما يقرؤه `fix_cfg`، فأقرأ
-- نصَّ الخطأ من الخارج بنداءٍ واحد:
--
--     rpc/fix_cfg {"p_key":"fix_diag","p_default":""}
--
-- **والترحيلُ لا يسقط أبداً.** وهذا مقصود: سقوطُه يحجز ما بعده، وما بعده
-- (`k`) فيه بقيّةُ الإصلاح. أمّا إغلاقُ الثغرة فقد تمّ في `20261122i`
-- بنزع المنح — فلا شيءَ مفتوحٌ ينتظر هذا الملفّ.
begin;

do $diag$
declare
  v_log text := '';
  v_n   int  := 0;
begin
  -- ــ ١ · fix_offer ــــــــــــــــــــــــــــــــــــــــــــــــــــــــ
  begin
    execute $ddl$
      create or replace function public.fix_offer(p_request uuid, p_provider uuid)
      returns uuid language plpgsql security definer set search_path = public as $fn$
      declare
        r      public.fix_requests;
        pv     public.fix_providers;
        v_id   uuid;
        v_min  int := greatest(1, least(coalesce(fix_cfg('fix_offer_minutes', '7')::int, 7), 120));
      begin
        if not fix_is_admin(auth.uid()) and not fix_is_server() then
          raise exception 'الإسنادُ من غرفة العمليّات' using errcode = '42501';
        end if;

        select * into r from fix_requests f where f.id = p_request for update;
        if not found then raise exception 'الطلبُ غيرُ موجود' using errcode = 'P0002'; end if;

        select * into pv from fix_providers f where f.id = p_provider;
        if not found then raise exception 'المزوّدُ غيرُ موجود' using errcode = 'P0002'; end if;
        if pv.status <> 'approved' then
          raise exception 'المزوّدُ غيرُ معتمد' using errcode = '22023';
        end if;
        if not exists (select 1 from fix_coverage c
                        where c.provider_id = p_provider and c.city = r.city
                          and c.service = r.service and c.enabled) then
          raise exception 'المزوّدُ لا يغطّي هذه الخدمةَ في هذه المدينة' using errcode = '22023';
        end if;

        if r.status = 'searching' then
          perform fix_advance(p_request, 'offered', 'عرضٌ على ' || pv.name);
        elsif r.status <> 'offered' then
          raise exception 'الطلبُ في حالةٍ لا يُعرض فيها' using errcode = '22023';
        end if;

        insert into fix_offers (request_id, provider_id, expires_at)
        values (p_request, p_provider, now() + make_interval(mins => v_min))
        returning fix_offers.id into v_id;

        return v_id;
      end $fn$;
    $ddl$;
    v_n := v_n + 1;
  exception when others then
    v_log := v_log || 'offer=' || sqlstate || ':' || sqlerrm || ' | ';
  end;

  -- ــ ٢ · fix_set_provider ــــــــــــــــــــــــــــــــــــــــــــــــ
  begin
    execute $ddl$
      create or replace function public.fix_set_provider(
        p_id uuid, p_status text default null, p_note text default null)
      returns void language plpgsql security definer set search_path = public as $fn$
      begin
        if not fix_is_admin(auth.uid()) and not fix_is_server() then
          raise exception 'الاعتمادُ من الإدارة' using errcode = '42501';
        end if;
        if p_status is not null and p_status not in ('pending','approved','rejected','suspended') then
          raise exception 'حالةٌ غيرُ معروفة' using errcode = '22023';
        end if;
        update fix_providers
           set status       = coalesce(p_status, status),
               admin_note   = coalesce(p_note, admin_note),
               verified_at  = case when p_status = 'approved' then coalesce(verified_at, now()) else verified_at end,
               verified_by  = case when p_status = 'approved' then coalesce(verified_by, auth.uid()) else verified_by end,
               availability = case when p_status in ('suspended','rejected') then 'offline' else availability end
         where id = p_id;
      end $fn$;
    $ddl$;
    v_n := v_n + 1;
  exception when others then
    v_log := v_log || 'setprov=' || sqlstate || ':' || sqlerrm || ' | ';
  end;

  -- ــ ٣ · والنتيجةُ تُكتب حيث تُقرأ من الخارج ــــــــــــــــــــــــــــ
  insert into app_config (key, value)
  values ('fix_diag', case when v_log = '' then 'ok ' || v_n || '/2' else v_log end)
  on conflict (key) do update set value = excluded.value;
end $diag$;

commit;
