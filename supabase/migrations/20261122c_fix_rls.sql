-- ═══ «الصيانة التقنية» — الصلاحيّات والمناظير ════════════════════════════
--
-- مَن يقرأ ماذا. وثلاثُ قواعدَ تحكم الملفَّ كلَّه:
--
--   ١. **الكتابةُ على الحالة ممنوعةٌ مباشرةً.** الجداولُ التي تحرّكها الدوالّ
--      (`fix_events`, `fix_offers`, `fix_quotes`) تُمنح `select` فقط. فلا
--      سياسةَ كتابةٍ تُكتب لها أصلاً — وما لا يُمنح لا يحتاج حارساً.
--
--   ٢. **موقعُ العميل لا يُوزَّع.** قبل القبول يرى المزوّدُ المدينةَ والمنطقةَ
--      وإحداثيّاتٍ مقرّبةً إلى ~١١٠٠ متر، ولا يرى رقمَ هاتفٍ ولا عنوانَ وصول.
--      وبعد قبوله يرى كلَّ ما يحتاجه ليصل (بند ١٢.٦).
--
--   ٣. **والدرسُ المدفوعُ ثمنُه في المغاسل:** `security_invoker = false` يبدّل
--      المالكَ بالطالب في فحص صلاحيّات **الجداول** لا في `EXECUTE` الدوالّ.
--      فكلُّ دالّةٍ يناديها منظورٌ هنا ممنوحةٌ صراحةً لـ`authenticated`
--      (20261005d_wash_quota_grant.sql — تصحيحٌ بعد سقوطَين).
begin;

-- ── ١ · RLS ──────────────────────────────────────────────────────────────
alter table public.fix_services  enable row level security;
alter table public.fix_providers enable row level security;
alter table public.fix_coverage  enable row level security;
alter table public.fix_vehicles  enable row level security;
alter table public.fix_requests  enable row level security;
alter table public.fix_events    enable row level security;
alter table public.fix_offers    enable row level security;
alter table public.fix_quotes    enable row level security;
alter table public.fix_pricing   enable row level security;

revoke all on public.fix_services, public.fix_providers, public.fix_coverage,
              public.fix_vehicles, public.fix_requests, public.fix_events,
              public.fix_offers, public.fix_quotes, public.fix_pricing
  from anon, authenticated;

-- الكتالوجُ والتسعيرةُ يقرؤهما الزائر: «مشاهدة خدمات الصيانة والتغطية
-- والباقات والشروط دون دفع أو طلب» (بند ٤ — دورُ الزائر).
grant select on public.fix_services, public.fix_pricing to anon, authenticated;
grant select, insert, update on public.fix_providers to authenticated;
grant select, insert, update, delete on public.fix_coverage to authenticated;
grant select, insert, update, delete on public.fix_vehicles to authenticated;
grant select, insert, update on public.fix_requests to authenticated;
-- سجلٌّ وعروضٌ: قراءةً فقط. الكتابةُ عبر الدوالّ وحدَها.
grant select on public.fix_events, public.fix_offers, public.fix_quotes to authenticated;

drop policy if exists "fix_services: read active" on public.fix_services;
create policy "fix_services: read active" on public.fix_services for select
  using (active or fix_is_admin());

drop policy if exists "fix_pricing: read active" on public.fix_pricing;
create policy "fix_pricing: read active" on public.fix_pricing for select
  using (active or fix_is_admin());

drop policy if exists "fix_providers: self and admin read" on public.fix_providers;
create policy "fix_providers: self and admin read" on public.fix_providers for select
  using (manages_fix(id));
drop policy if exists "fix_providers: register self" on public.fix_providers;
create policy "fix_providers: register self" on public.fix_providers for insert
  with check (owner_id = auth.uid());
drop policy if exists "fix_providers: self and admin update" on public.fix_providers;
create policy "fix_providers: self and admin update" on public.fix_providers for update
  using (manages_fix(id));

drop policy if exists "fix_coverage: provider writes own" on public.fix_coverage;
create policy "fix_coverage: provider writes own" on public.fix_coverage for all
  using (manages_fix(provider_id)) with check (manages_fix(provider_id));

-- مركباتُ العميل له وحدَه. ولا تُفتح للإدارة قراءةً عامّة: ما تحتاجه الإدارةُ
-- من السيارة يصلها في لقطة الطلب (`vehicle_text`) لا من سجلّ مركباته كلِّه.
drop policy if exists "fix_vehicles: owner only" on public.fix_vehicles;
create policy "fix_vehicles: owner only" on public.fix_vehicles for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "fix_requests: parties read" on public.fix_requests;
create policy "fix_requests: parties read" on public.fix_requests for select
  using (
    customer_id = auth.uid()
    or (provider_id is not null and manages_fix(provider_id))
    or fix_is_admin()
  );
drop policy if exists "fix_requests: customer creates own" on public.fix_requests;
create policy "fix_requests: customer creates own" on public.fix_requests for insert
  with check (customer_id = auth.uid() or fix_is_admin());
-- التحديثُ مسموحٌ للأطراف، والحارسُ (`fix_requests_guard`) يردّ كلَّ عمودٍ
-- حسّاسٍ إلى قيمته القديمة. فالسياسةُ تفتح الصفَّ والحارسُ يحمي الأعمدة.
drop policy if exists "fix_requests: parties update" on public.fix_requests;
create policy "fix_requests: parties update" on public.fix_requests for update
  using (
    customer_id = auth.uid()
    or (provider_id is not null and manages_fix(provider_id))
    or fix_is_admin()
  );

drop policy if exists "fix_events: parties read" on public.fix_events;
create policy "fix_events: parties read" on public.fix_events for select
  using (exists (
    select 1 from fix_requests r where r.id = request_id
      and (r.customer_id = auth.uid()
           or (r.provider_id is not null and manages_fix(r.provider_id))
           or fix_is_admin())));

drop policy if exists "fix_offers: provider and admin read" on public.fix_offers;
create policy "fix_offers: provider and admin read" on public.fix_offers for select
  using (manages_fix(provider_id));

drop policy if exists "fix_quotes: parties read" on public.fix_quotes;
create policy "fix_quotes: parties read" on public.fix_quotes for select
  using (exists (
    select 1 from fix_requests r where r.id = request_id
      and (r.customer_id = auth.uid()
           or (r.provider_id is not null and manages_fix(r.provider_id))
           or fix_is_admin())));


commit;
