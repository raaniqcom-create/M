-- ═══ بطاقةُ Apple Wallet: بطاقةٌ لكلّ حساب، وجهازٌ يُسجَّل لها ═══════════
--
-- «ابن خادم البطاقة، اريده تجريبي على حساب الادارة فعليا ثم نطلقه للناس»
-- — صاحبُ المنصّة، ٣٠ أيلول.
--
-- ── جدولان لا واحد ──────────────────────────────────────────────────────
--
-- `wallet_passes`        بطاقةُ صاحبها: رقمٌ تسلسليٌّ ورمزُ وصول.
-- `wallet_registrations` أجهزتُه التي أضافتها: جهازٌ واحدٌ قد يحمل بطاقتين
--                         (آيفون وآيباد)، وبطاقةٌ واحدةٌ قد تكون على جهازين.
--
-- والفصلُ تفرضه أبل: مسالكُها الأربعةُ تُخاطب الجهازَ والبطاقةَ منفصلين.
--
-- ── ورمزُ الوصول سرُّ البطاقة ────────────────────────────────────────────
--
-- أبل ترسله في كلّ طلب (`Authorization: ApplePass <token>`)، وهو الشيءُ
-- الوحيد الذي يُثبت أنّ الطالبَ صاحبُ البطاقة — لا جلسةَ هناك ولا كوكي.
-- فيُولَّد عشوائيّاً ولا يُشتقّ من معرّف المستخدم: مشتقٌّ يعني أنّ من عرف
-- بطاقةً عرف غيرَها.
--
-- ولا يقرؤه أحدٌ إلّا مفتاحُ الخدمة: لا سياسةَ قراءةٍ لأيّ دور، والدالّةُ
-- تتجاوز RLS. ولو قُرئ الجدولُ من المتصفّح لَسُحبت بطاقاتُ الناس كلُّهم.
begin;

create table if not exists public.wallet_passes (
  serial_number text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  auth_token text not null,
  -- آخرُ تغيّرٍ في محتوى البطاقة. أبل تسأل «ما الذي تغيّر منذ س؟» فتُجاب منه.
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- بطاقةٌ واحدةٌ لكلّ حساب: الثانيةُ تُربك «أيَّها أُحدّث؟» بلا فائدة.
create unique index if not exists wallet_passes_user_uniq on public.wallet_passes (user_id);
create index if not exists wallet_passes_updated on public.wallet_passes (updated_at);

create table if not exists public.wallet_registrations (
  device_library_identifier text not null,
  serial_number text not null references public.wallet_passes(serial_number) on delete cascade,
  -- رمزُ الدفع إلى APNs. يتبدّل، فيُحدَّث عند كلّ تسجيل.
  push_token text not null,
  created_at timestamptz not null default now(),
  primary key (device_library_identifier, serial_number)
);

create index if not exists wallet_reg_serial on public.wallet_registrations (serial_number);

-- ── ولا يُقرأ الجدولان من المتصفّح ──────────────────────────────────────
--
-- RLS مفعّلةٌ بلا سياسةٍ واحدة: فكلُّ دورٍ يُمنع، ومفتاحُ الخدمة وحدَه يمرّ.
-- وهذا مقصود — البطاقةُ تُخدَم من دالّةٍ لا من العميل.
alter table public.wallet_passes enable row level security;
alter table public.wallet_registrations enable row level security;

revoke all on public.wallet_passes from anon, authenticated;
revoke all on public.wallet_registrations from anon, authenticated;

comment on table public.wallet_passes is
  'بطاقةُ Wallet لكلّ حساب. رمزُ الوصول سرُّها — أبل ترسله في كلّ طلب، ولا شيءَ غيرَه يُثبت صاحبَها.';
comment on table public.wallet_registrations is
  'أجهزةٌ أضافت بطاقةً. push_token يُدفع به التحديثُ عبر APNs، ويتبدّل فيُحدَّث.';

do $$ begin
  assert (select relrowsecurity from pg_class where oid = 'public.wallet_passes'::regclass),
    'RLS غيرُ مفعّلةٍ على wallet_passes';
  assert not exists (select 1 from pg_policy where polrelid = 'public.wallet_passes'::regclass),
    'سياسةٌ على wallet_passes — والمقصودُ ألّا يقرأها دورٌ إلّا الخدمة';
  assert (select count(*) from information_schema.columns
           where table_schema='public' and table_name='wallet_registrations') >= 4,
    'wallet_registrations ناقص';
end $$;

commit;
