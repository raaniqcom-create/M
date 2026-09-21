'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { hoursLabel } from '@/lib/hours';
import { num } from '@/lib/num';
import { displayPhone, normalizePhone, whatsappLink } from '@/lib/phone';
import { BOOKING_LABELS, at12, bgdDate, dateLine, firstMonthPrice, iqd, planName, type CarWash, type WashBooking, type WashConfig, type WashPayment } from '@/lib/wash';
import { useWashConfig } from '@/lib/washConfig';
import { WashAdsAdmin } from './WashAdsAdmin';
import { WashPlansAdmin } from './WashPlansAdmin';
import { CheckIcon, EyeIcon, PhoneIcon, ShieldIcon, SpinnerIcon, WhatsappIcon, XIcon } from './icons';

/** ما تردّه wash_admin_stats: منشورةٌ الآن، معلّقة، تنتهي خلال أسبوع، منتهية؛ وحجوزاتُ اليوم والشهر. */
interface Stats {
  live: number;
  pending: number;
  expiring: number;
  expired: number;
  today: number;
  month: number;
  mrr?: number;
  paid_30d?: number;
  reviews_7d?: number;
  outbox_unsent?: number;
  outbox_failed_24h?: number;
  no_device_24h?: number;
  expired_24h?: number;
  pending_stale?: number;
  tick_last?: string | null;
  tick_age_min?: number | null;
  claims_open?: number;
}

/** صفُّ wash_payments بعد هجرة الإيصالات (20260929): الحالةُ وطريقةُ الدفع ومسارُ الإيصال. */
type Claim = WashPayment;
const METHOD_LABELS: Record<string, string> = { zaincash: 'زين كاش', qicard: 'كي كارد', later: 'الدفع لاحقاً' };

type Booking = Pick<WashBooking, 'id' | 'code' | 'name' | 'phone' | 'starts_at' | 'status' | 'service_name'>;

const STATUS: Record<CarWash['status'], { label: string; cls: string }> = {
  pending: { label: 'بانتظار الاعتماد', cls: 'bg-amber-50 text-amber-800' },
  approved: { label: 'فعّالة', cls: 'bg-brand-50 text-brand-700' },
  rejected: { label: 'مرفوضة', cls: 'bg-slate-100 text-slate-500' },
  suspended: { label: 'موقوفة', cls: 'bg-red-50 text-traffic-red' },
};

const DAY = 86_400_000;

/** واتساب صاحب المغسلة الجديدة — رسالةُ الاشتراك بسعر باقته وعرضِ الإطلاق إن كان. */
function waSignup(w: CarWash, cfg: WashConfig | null): string {
  const plan = cfg?.plans.find((p) => p.code === w.plan);
  const price = plan ? firstMonthPrice(plan, cfg?.promo_first_month ?? 0, false) : null;
  const line = plan && price !== null
    ? `الاشتراك (${plan.name}) ${iqd(price)} لأوّل شهر${price !== plan.price_iqd ? ` ثمّ ${iqd(plan.price_iqd)} شهريّاً` : ' شهريّاً'}`
    : 'الاشتراك الشهريّ';
  const text = `السلام عليكم، وصل طلب تسجيل مغسلة ${w.name} في المحطة التقنية. ${line} — بعد التحويل نفعّل الصفحة مباشرة.`;
  return `https://wa.me/964${normalizePhone(w.phone)}?text=${encodeURIComponent(text)}`;
}

/** ورقةُ «تسجيل دفعة»: الباقةُ والمبلغُ والأيّام — تُفعّل المغسلةَ وتمدّ الاشتراكَ (admin_wash_payment).
 *  مع claim تُصدّق إيصالاً رفعه المالك بدل إدراج دفعةٍ جديدة. */
function PaymentForm({
  wash,
  cfg,
  paidBefore,
  claim,
  onDone,
  onCancel,
}: {
  wash: CarWash;
  cfg: WashConfig | null;
  paidBefore: boolean;
  claim?: Claim;
  onDone: () => void;
  onCancel: () => void;
}) {
  const plans = cfg?.plans ?? [];
  const wanted = claim?.plan ?? wash.plan;
  const [plan, setPlan] = useState(plans.some((p) => p.code === wanted) ? wanted : (plans[0]?.code ?? 'basic'));
  const chosen = plans.find((p) => p.code === plan);
  const suggested = chosen ? firstMonthPrice(chosen, cfg?.promo_first_month ?? 0, paidBefore) : 0;
  const [amount, setAmount] = useState<number | null>(claim?.amount_iqd ?? null);
  const [days, setDays] = useState(30);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const value = amount ?? suggested;

  async function save() {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('admin_wash_payment', { p_wash: wash.id, p_plan: plan, p_amount: value, p_days: days, p_note: note.trim() || null, p_claim: claim?.id ?? null });
    setBusy(false);
    if (error) return setErr(error.message);
    onDone();
  }

  return (
    <div className="mt-2 rounded-xl bg-brand-50 p-3">
      <p className="text-xs font-bold text-brand-800">تسجيل دفعة — تُفعّل الصفحة وتمدّ الاشتراك</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label htmlFor={`plan-${wash.id}`} className="label text-[11px]">الباقة</label>
          <select id={`plan-${wash.id}`} value={plan} onChange={(e) => { setPlan(e.target.value); setAmount(null); }} className="field py-2 text-sm">
            {plans.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name} — {iqd(p.price_iqd)}
              </option>
            ))}
            {!plans.some((p) => p.code === 'free') && <option value="free">مجّانيّة</option>}
          </select>
        </div>
        <div>
          <label htmlFor={`amt-${wash.id}`} className="label text-[11px]">المبلغ المستلَم (د.ع)</label>
          <input id={`amt-${wash.id}`} type="number" inputMode="numeric" min={0} step={1000} value={value} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} className="field py-2 text-sm" dir="ltr" />
          {chosen && suggested !== chosen.price_iqd && <p className="mt-0.5 text-[10.5px] text-brand-700">عرض الإطلاق لأوّل شهر</p>}
        </div>
        <div>
          <label htmlFor={`days-${wash.id}`} className="label text-[11px]">الأيّام</label>
          <select id={`days-${wash.id}`} value={days} onChange={(e) => setDays(Number(e.target.value))} className="field py-2 text-sm">
            {[30, 90, 180, 365].map((d) => (
              <option key={d} value={d}>{d} يوماً</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label htmlFor={`note-${wash.id}`} className="label text-[11px]">ملاحظة (اختياريّة)</label>
          <input id={`note-${wash.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="field py-2 text-sm" placeholder="تحويل زين كاش، رقم الوصل…" />
        </div>
      </div>
      {err && <p role="alert" className="mt-2 text-[11px] text-traffic-red">{err}</p>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={save} className="btn-primary text-xs">
          {busy ? <SpinnerIcon className="h-4 w-4" /> : <CheckIcon className="h-4 w-4" />}
          تفعيل حتى {dateLine(bgdDate(days, Math.max(Date.now(), wash.paid_until ? Date.parse(wash.paid_until) : 0)), { day: 'numeric', month: 'numeric' })}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost text-xs">تراجع</button>
      </div>
    </div>
  );
}

/** «19 أيلول 2026» — بأرقامٍ إنجليزيّة كالقسم كلِّه. */
const fmtDay = (d: string) => dateLine(d, { day: 'numeric', month: 'long', year: 'numeric' });

/** «الخميس 18/9 4:00 PM» بتوقيت بغداد. */
const fmtAt = (iso: string) => `${dateLine(iso, { weekday: 'short', day: 'numeric', month: 'numeric' })} ${at12(iso)}`;

/** «ينتهي خلال 3 أيام» / «منتهٍ» — أو لا شيء حين الوقتُ بعيد. */
/** ماذا تنتظر هذه المغسلة **الآن** — سطرٌ واحدٌ يُقرأ قبل كلّ شيء.
 *
 *  ── لماذا وُجد هذا ───────────────────────────────────────────────────────
 *
 *  «لوحة التحكم سيئة، جميع المحطات في مكان واحد والإيصالات بهذه الصيغة،
 *  الفكرة خطأ. أريد كلَّ محطة يكون وضعها مستقلّاً وعليها تنبيهٌ ماذا تنتظر»
 *  — صاحبُ المنصّة.
 *
 *  وكانت اللوحةُ مقسومةً **بالعمل لا بالمغسلة**: قسمٌ للطلبات الجديدة، وقسمٌ
 *  للإيصالات، وقسمٌ لكلّ المغاسل. فالمغسلةُ الواحدةُ مبعثرةٌ في ثلاثة أقسام،
 *  ومن أراد أن يعرف حالها جمعها من ثلاثة مواضع. و«غسل الايمان» — أوّلُ
 *  مشتركٍ يرفع إيصالاً — ظهر اسمُه في موضعين ولم يقل أحدُهما ما ينتظره.
 *
 *  فصار لكلّ مغسلةٍ بطاقةٌ واحدةٌ تحمل كلَّ شيء، وعلى رأسها هذا السطر.
 *
 *  ── والترتيبُ هو الرسالة ────────────────────────────────────────────────
 *
 *  `rank` يرفع ما ينتظر فعلاً إلى الأعلى: إيصالٌ لم يُدقَّق أوّلاً (مالٌ
 *  حُوّل وصاحبُه ينتظر)، ثمّ طلبٌ جديد، ثمّ اشتراكٌ انتهى. وما لا ينتظر شيئاً
 *  يسقط إلى الذيل. فأوّلُ ما تقع عليه العينُ هو أوّلُ ما يجب فعلُه. */
export interface Waiting {
  label: string;
  hint?: string;
  cls: string;
  rank: number;
}

function waitingFor(
  w: CarWash,
  claim: Claim | undefined,
  now = Date.now()
): Waiting {
  const days = w.paid_until ? Math.ceil((Date.parse(w.paid_until) + DAY - now) / DAY) : null;

  // إيصالٌ مرفوعٌ لم يُدقَّق: مالٌ يقول صاحبُه إنّه حوّله، وهو ينتظر جوابك.
  // ويسبق «بانتظار الاعتماد» لأنّ المغسلةَ الجديدةَ قد تحمل الاثنين معاً.
  if (claim) {
    return {
      label: 'ينتظر تدقيق الإيصال',
      hint: `${iqd(claim.amount_iqd)} · ${METHOD_LABELS[claim.method ?? ''] ?? 'بلا طريقة'}`,
      cls: 'bg-red-50 text-traffic-red border-red-200',
      rank: 0,
    };
  }
  if (w.status === 'pending') {
    return {
      label: 'طلبٌ جديد ينتظر الاعتماد',
      hint: 'راجعِ البيانات ثمّ فعّلها أو ارفضها',
      cls: 'bg-amber-50 text-amber-900 border-amber-200',
      rank: 1,
    };
  }
  if (w.status === 'suspended') {
    return { label: 'موقوفة — لا تظهر للناس', cls: 'bg-red-50 text-traffic-red border-red-200', rank: 2 };
  }
  if (w.status === 'rejected') {
    return { label: 'مرفوضة', cls: 'bg-slate-100 text-slate-500 border-slate-200', rank: 9 };
  }
  // معتمدةٌ — فالسؤالُ صار عن اشتراكها.
  if (days === null) {
    return {
      label: 'معتمدةٌ بلا اشتراك',
      hint: 'سجّل دفعةً أو امنحها تجربة',
      cls: 'bg-amber-50 text-amber-900 border-amber-200',
      rank: 3,
    };
  }
  if (days <= 0) {
    return {
      label: `اشتراكُها منتهٍ منذ ${Math.abs(days)} يوماً`,
      hint: 'تظهر للناس ولا تُحصَّل',
      cls: 'bg-red-50 text-traffic-red border-red-200',
      rank: 4,
    };
  }
  if (days <= 7) {
    return {
      label: `ينتهي اشتراكُها خلال ${days} ${days === 1 ? 'يوم' : 'أيّام'}`,
      hint: 'ذكّرها قبل أن ينقطع',
      cls: 'bg-amber-50 text-amber-900 border-amber-200',
      rank: 5,
    };
  }
  // ونقصُ الصورة تنبيهٌ خفيفٌ لا إنذار: الصفحةُ تعمل بدونها.
  if (!w.image_url) {
    return {
      label: 'تعمل — وبلا صورة',
      hint: 'صفحتُها أضعفُ بلا صورةٍ لواجهتها',
      cls: 'bg-slate-50 text-slate-600 border-slate-200',
      rank: 7,
    };
  }
  return { label: 'لا شيءَ ينتظرك', cls: 'bg-brand-50 text-brand-700 border-brand-100', rank: 8 };
}

function paidBadge(paid: string | null): { text: string; cls: string } | null {
  if (!paid) return null;
  const days = Math.round((Date.parse(paid) - Date.parse(bgdDate())) / DAY);
  if (days < 0) return { text: 'منتهٍ', cls: 'bg-red-50 text-traffic-red' };
  if (days <= 7) return { text: `ينتهي خلال ${days} أيام`, cls: 'bg-amber-50 text-amber-800' };
  return null;
}

/** «غسيل» في الإدارة: اعتمادُ المغاسل وتمديدُ اشتراكها وحجوزاتُها. */
export function WashAdmin() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<CarWash[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** المغسلةُ التي فُتح لها حقلُ سبب الرفض. */
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  /** المغسلةُ المفتوحةُ حجوزاتُها، وما جُلب منها. */
  const [open, setOpen] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Record<string, Booking[]>>({});
  /** المغسلةُ المفتوحةُ لها ورقةُ الدفع، وسجلُّ الدفعات المجلوب. */
  const [paying, setPaying] = useState<string | null>(null);
  const [payments, setPayments] = useState<Record<string, WashPayment[]>>({});
  /** إيصالاتٌ رفعها المالكون بانتظار التدقيق، والمفتوحُ منها للتفعيل أو الرفض. */
  const [claims, setClaims] = useState<Claim[]>([]);
  const [claimOpen, setClaimOpen] = useState<{ id: string; act: 'pay' | 'reject' } | null>(null);
  /** سببُ رفض الإيصال — مستقلٌّ عن سبب رفض المغسلة (reason) كي لا يمسح أحدُهما الآخر. */
  const [claimReason, setClaimReason] = useState('');
  /** روابطُ الإيصالات الموقّعة (حاوية wash-receipts خاصّة) — بالمسار. */
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [showPlans, setShowPlans] = useState(false);
  const [showAds, setShowAds] = useState(false);
  const cfg = useWashConfig();

  const load = useCallback(async () => {
    const [s, w, p] = await Promise.all([
      supabase.rpc('wash_admin_stats'),
      supabase.from('car_washes').select('*').order('created_at', { ascending: false }).range(0, 499),
      supabase.from('wash_payments').select('*').order('created_at', { ascending: false }).range(0, 999),
    ]);
    if (s.error || w.error) setNote((s.error ?? w.error)!.message);
    setStats((s.data as Stats | null) ?? null);
    setRows((w.data as CarWash[] | null) ?? []);
    // المدفوعُ فقط يُعدّ دفعة (صفوفُ ما قبل الهجرة بلا status = مدفوعة)؛ والمعلّقُ يذهب إلى التدقيق.
    const all = (p.data ?? []) as Claim[];
    const byWash: Record<string, WashPayment[]> = {};
    for (const row of all) if (!row.status || row.status === 'paid') (byWash[row.wash_id] ??= []).push(row);
    setPayments(byWash);
    const open = all.filter((r) => r.status === 'claimed');
    setClaims(open);
    const paths = open.flatMap((r) => (r.receipt_path ? [r.receipt_path] : []));
    if (!paths.length) return setReceipts({});
    const { data: signed } = await supabase.storage.from('wash-receipts').createSignedUrls(paths, 3600);
    setReceipts(Object.fromEntries((signed ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : []))));
  }, []);

  /** التجربةُ المجّانيّة: دفعةٌ بصفر دينار لعدد أيّام التجربة على باقة المغسلة. */
  async function trial(w: CarWash) {
    setBusy(w.id);
    const { error } = await supabase.rpc('admin_wash_payment', { p_wash: w.id, p_plan: w.plan, p_amount: 0, p_days: cfg?.trial_days ?? 7, p_note: 'تجربة مجّانيّة' });
    setBusy(null);
    if (error) return setNote(error.message);
    void load();
  }

  useEffect(() => {
    void load();
  }, [load]);

  /** admin_set_wash تُبقي ما مُرّر إليها null على حاله (coalesce). */
  async function set(w: CarWash, status: CarWash['status'], plan: CarWash['plan'] | null, paid: string | null) {
    setBusy(w.id);
    const { error } = await supabase.rpc('admin_set_wash', { p_id: w.id, p_status: status, p_plan: plan, p_paid_until: paid });
    setBusy(null);
    if (error) return setNote(error.message);
    setNote(null);
    void load();
  }

  /** الرفضُ بسببٍ: السببُ في admin_note مباشرةً، ثمّ الحالة. */
  async function reject(w: CarWash) {
    setBusy(w.id);
    const { error } = await supabase.from('car_washes').update({ admin_note: reason.trim() || null }).eq('id', w.id);
    if (error) {
      setBusy(null);
      return setNote(error.message);
    }
    await set(w, 'rejected', null, null);
    setRejecting(null);
    setReason('');
  }

  /** رفضُ إيصالٍ بسببٍ يراه المالك في صفحة الاشتراك (admin_reject_wash_claim). */
  async function rejectClaim(c: Claim) {
    setBusy(c.id);
    const { error } = await supabase.rpc('admin_reject_wash_claim', { p_claim: c.id, p_note: claimReason.trim() || null });
    setBusy(null);
    if (error) return setNote(error.message);
    setClaimOpen(null);
    setClaimReason('');
    void load();
  }

  /** إيقافُ الحجوزات من الإدارة: سنةٌ إلى الأمام (= «حتى أعيد التشغيل» عند المالك)، أو null للاستئناف. */
  async function togglePause(w: CarWash, paused: boolean) {
    setBusy(w.id);
    const { error } = await supabase
      .from('car_washes')
      .update({ bookings_paused_until: paused ? null : new Date(Date.now() + 365 * DAY).toISOString() })
      .eq('id', w.id);
    setBusy(null);
    if (error) return setNote(error.message);
    void load();
  }

  async function toggleBookings(id: string) {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (bookings[id]) return;
    const { data, error } = await supabase
      .from('wash_bookings')
      .select('id, code, name, phone, starts_at, status, service_name')
      .eq('wash_id', id)
      .order('starts_at', { ascending: false })
      .limit(20);
    if (error) return setNote(error.message);
    setBookings((prev) => ({ ...prev, [id]: (data ?? []) as Booking[] }));
  }

  if (!rows) {
    return (
      <div className="card flex justify-center p-8">
        <SpinnerIcon className="h-5 w-5 text-brand" />
      </div>
    );
  }

  // **بطاقةٌ لكلّ مغسلة، لا قسمٌ لكلّ عمل.** كانت اللوحةُ ثلاثةَ أقسام —
  // الطلباتُ الجديدة، والإيصالات، وكلُّ المغاسل — فالمغسلةُ الواحدةُ مبعثرةٌ
  // فيها، ومن أراد حالَها جمعها من ثلاثة مواضع. وصار لكلٍّ بطاقةٌ تحمل كلَّ
  // شيء، ويعلوها سطرٌ يقول ما تنتظره.
  const cards = rows
    .map((w) => ({ w, claim: claims.find((c) => c.wash_id === w.id), wait: waitingFor(w, claims.find((c) => c.wash_id === w.id)) }))
    .sort((a, b) => a.wait.rank - b.wait.rank || a.w.name.localeCompare(b.w.name, 'ar'));
  const acting = cards.filter((c) => c.wait.rank <= 5).length;

  return (
    <div className="space-y-4">
      {note && (
        <div className="rounded-xl border border-traffic-red bg-red-50 p-3">
          <p className="text-xs leading-relaxed text-traffic-red">{note}</p>
          <button type="button" onClick={() => setNote(null)} className="mt-2 text-[11px] font-bold text-traffic-red underline">
            إخفاء
          </button>
        </div>
      )}

      <section className="card p-5">
        <h2 className="text-sm font-bold">المغاسل</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            { label: 'منشورة الآن', value: stats?.live, tone: 'brand' },
            { label: 'بانتظار الاعتماد', value: stats?.pending, warn: !!stats?.pending },
            { label: 'إيصالات للتدقيق', value: stats?.claims_open, warn: !!stats?.claims_open },
            { label: 'تنتهي خلال أسبوع', value: stats?.expiring, warn: !!stats?.expiring },
            { label: 'منتهية', value: stats?.expired, warn: !!stats?.expired },
            { label: 'حجوزات اليوم', value: stats?.today },
            { label: 'حجوزات الشهر', value: stats?.month },
            { label: 'اشتراكات شهريّة (د.ع)', value: stats?.mrr, tone: 'brand' },
            { label: 'مقبوض 30 يوماً', value: stats?.paid_30d },
            { label: 'تقييمات الأسبوع', value: stats?.reviews_7d },
          ].map((s) => (
            <div key={s.label} className={`rounded-xl py-2.5 text-center ${s.tone ? 'bg-brand-50' : 'bg-slate-50'}`}>
              <p className={`text-lg font-extrabold leading-none tabular-nums ${s.warn ? 'text-traffic-red' : s.tone ? 'text-brand-700' : 'text-slate-700'}`}>
                {num(s.value)}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {stats && (
        (() => {
          const sick = (stats.tick_age_min == null || stats.tick_age_min > 30) || (stats.outbox_failed_24h ?? 0) > 20;
          return (
            <section className={`card p-4 ${sick ? 'border border-traffic-red bg-red-50' : ''}`}>
              <h2 className="text-sm font-bold">صحّة القسم</h2>
              <p className={`mt-1 text-[12px] ${sick ? 'text-traffic-red' : 'text-slate-600'}`}>
                آخر دقّة {stats.tick_age_min == null ? 'لم تعمل بعد' : `قبل ${stats.tick_age_min} دقيقة`} · بانتظار الإرسال {num(stats.outbox_unsent)} · أعطال 24 س {num(stats.outbox_failed_24h)}
                {' '}· بلا جهاز {num(stats.no_device_24h)} · فات موعدُه {num(stats.expired_24h)} · معلّقٌ أكثر من ساعة {num(stats.pending_stale)}
              </p>
            </section>
          );
        })()
      )}

      <section className="card p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold">المغاسل ({cards.length})</h2>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${acting ? 'bg-red-50 text-traffic-red' : 'bg-brand-50 text-brand-700'}`}>
            {acting ? `${acting} تنتظر منك` : 'لا شيءَ ينتظرك'}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          كلُّ مغسلةٍ بطاقةٌ مستقلّة، وعلى رأسها ما تنتظره. والأعلى أوّلُ ما يجب فعلُه.
        </p>
        {cards.length === 0 && <p className="mt-3 text-sm text-slate-400">لا مغاسلَ بعد</p>}

        <div className="mt-3 space-y-3">
          {cards.map(({ w, claim, wait }) => {
            const list = bookings[w.id];
            const paused = !!w.bookings_paused_until && Date.parse(w.bookings_paused_until) > Date.now();
            const badge = paidBadge(w.paid_until);
            const claimAct = claim && claimOpen?.id === claim.id ? claimOpen.act : null;
            return (
              <article key={w.id} className={`rounded-2xl border p-3 ${wait.rank <= 5 ? 'border-slate-300' : 'border-slate-200'}`}>
                {/* ── الرأس: مَن هي، وحالتُها ───────────────────────────── */}
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] font-extrabold text-slate-800">{w.name}</h3>
                    <p className="truncate text-[11.5px] text-slate-500">
                      {w.city}{w.area ? ` — ${w.area}` : ''} · {planName(cfg, w.plan)}
                      {w.owner_name ? ` · ${w.owner_name}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[w.status].cls}`}>
                    {STATUS[w.status].label}
                  </span>
                </div>

                {/* ── وما تنتظره: أبرزُ سطرٍ في البطاقة ─────────────────── */}
                <div className={`mt-2 rounded-xl border px-3 py-2 ${wait.cls}`}>
                  <p className="text-[12.5px] font-extrabold leading-tight">{wait.label}</p>
                  {wait.hint && <p className="mt-0.5 text-[11px] font-semibold opacity-80">{wait.hint}</p>}
                </div>

                {/* ── الإيصالُ حيث المغسلة، لا في قائمةٍ منفصلة ─────────── */}
                {claim && (
                  <div className="mt-2 rounded-xl bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-600">
                      إيصالٌ مرفوع · {iqd(claim.amount_iqd)} · {METHOD_LABELS[claim.method ?? ''] ?? '—'} · {fmtAt(claim.created_at)}
                    </p>
                    {claim.receipt_path && receipts[claim.receipt_path] ? (
                      <a href={receipts[claim.receipt_path]} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block">
                        <img src={receipts[claim.receipt_path]} alt="إيصال الدفع" className="h-28 rounded-lg object-cover" />
                      </a>
                    ) : claim.receipt_path ? (
                      <p className="mt-1 text-[11px] text-slate-400">تعذّر جلب الإيصال — حدّث الصفحة</p>
                    ) : (
                      <p className="mt-1 text-[11px] text-amber-800">اختار «الدفع لاحقاً» — بلا إيصال</p>
                    )}
                    {/* **والصورةُ تُفتح قبل التفعيل.** رُفع مرّةً صورةُ سيّارةٍ
                        مكانَ الإيصال، ولا يُكشف ذلك إلّا بالنظر. */}
                    <p className="mt-1 text-[10.5px] text-slate-400">افتح الصورةَ وتأكّد أنّها إيصالُ تحويلٍ فعلاً قبل التفعيل.</p>

                    {claimAct === 'pay' ? (
                      <PaymentForm wash={w} cfg={cfg} paidBefore={!!payments[w.id]?.length} claim={claim} onDone={() => { setClaimOpen(null); void load(); }} onCancel={() => setClaimOpen(null)} />
                    ) : claimAct === 'reject' ? (
                      <div className="mt-2">
                        <label htmlFor={`cwhy-${claim.id}`} className="label text-xs">سبب الرفض — يظهر لصاحب المغسلة</label>
                        <textarea id={`cwhy-${claim.id}`} value={claimReason} onChange={(e) => setClaimReason(e.target.value)} rows={2} maxLength={200} className="field py-2 text-sm" />
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button type="button" disabled={busy === claim.id} onClick={() => rejectClaim(claim)} className="btn border border-traffic-red bg-white text-xs text-traffic-red">
                            <XIcon className="h-4 w-4" />
                            تأكيد الرفض
                          </button>
                          <button type="button" onClick={() => setClaimOpen(null)} className="btn-ghost text-xs">تراجع</button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" disabled={busy === claim.id} onClick={() => setClaimOpen({ id: claim.id, act: 'pay' })} className="btn-primary text-xs">
                          <CheckIcon className="h-4 w-4" />
                          صحيحٌ — فعّلها
                        </button>
                        <button type="button" onClick={() => { setClaimOpen({ id: claim.id, act: 'reject' }); setClaimReason(''); }} className="btn-ghost text-xs text-traffic-red">
                          رفضُ الإيصال
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ── التواصلُ والمعاينة ───────────────────────────────── */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 text-xs font-semibold">
                  <a href={`tel:${w.phone}`} className="inline-flex min-h-[38px] items-center gap-1.5 text-brand">
                    <PhoneIcon className="h-4 w-4" />
                    <span dir="ltr">{displayPhone(w.phone)}</span>
                  </a>
                  <a href={w.status === 'pending' ? waSignup(w, cfg) : whatsappLink(w.phone, w.name)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[38px] items-center gap-1.5 text-brand">
                    <WhatsappIcon className="h-4 w-4" />
                    واتساب
                  </a>
                  {w.status === 'approved' && (
                    <a href={`/wash/detail/?id=${w.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[38px] items-center gap-1.5 text-brand">
                      <EyeIcon className="h-4 w-4" />
                      معاينة
                    </a>
                  )}
                </div>

                <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  {hoursLabel(w)} · {w.bays} {w.bays === 1 ? 'خطّ' : 'خطوط'} · سُجّلت {fmtAt(w.created_at)}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  {w.paid_until ? `مدفوعٌ حتى ${fmtDay(w.paid_until)}` : 'بلا اشتراك'}
                  {badge && <span className={`rounded-full px-2 py-px font-bold ${badge.cls}`}>{badge.text}</span>}
                  {!!payments[w.id]?.length && (
                    <span className="text-slate-400">
                      · آخرُ دفعة {iqd(payments[w.id][0].amount_iqd)} ({payments[w.id][0].days} يوماً)
                    </span>
                  )}
                </p>
                {w.admin_note && <p className="mt-1 text-[11px] text-amber-800">ملاحظة: {w.admin_note}</p>}

                {/* ── الأفعال ──────────────────────────────────────────── */}
                {paying === w.id ? (
                  <PaymentForm wash={w} cfg={cfg} paidBefore={!!payments[w.id]?.length} claim={claim} onDone={() => { setPaying(null); void load(); }} onCancel={() => setPaying(null)} />
                ) : rejecting === w.id ? (
                  <div className="mt-2">
                    <label htmlFor={`why-${w.id}`} className="label text-xs">سبب الرفض</label>
                    <textarea id={`why-${w.id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="field py-2 text-sm" />
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy === w.id} onClick={() => reject(w)} className="btn border border-traffic-red bg-white text-xs text-traffic-red">
                        <XIcon className="h-4 w-4" />
                        تأكيد الرفض
                      </button>
                      <button type="button" onClick={() => setRejecting(null)} className="btn-ghost text-xs">تراجع</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy === w.id} onClick={() => setPaying(w.id)} className="btn-primary text-xs">
                        <CheckIcon className="h-4 w-4" />
                        تسجيل دفعة وتفعيل
                      </button>
                      {w.status === 'pending' && cfg && cfg.trial_days > 0 ? (
                        <button type="button" disabled={busy === w.id} onClick={() => trial(w)} className="btn-ghost text-xs">
                          تجربة {cfg.trial_days} أيّام
                        </button>
                      ) : w.status === 'approved' ? (
                        <button type="button" disabled={busy === w.id} onClick={() => set(w, 'suspended', null, null)} className="btn-ghost text-xs text-traffic-red">
                          إيقاف
                        </button>
                      ) : (
                        <button type="button" disabled={busy === w.id} onClick={() => set(w, 'approved', null, null)} className="btn-ghost text-xs">
                          إعادة تفعيل
                        </button>
                      )}
                    </div>
                    {w.status === 'pending' && (
                      <button type="button" onClick={() => { setRejecting(w.id); setReason(''); }} className="mt-1.5 w-full text-xs font-bold text-traffic-red">
                        رفضُ الطلب
                      </button>
                    )}
                  </>
                )}

                {/* ── وما يُفتح عند الحاجة، كي لا تطول البطاقة ─────────── */}
                <button
                  type="button"
                  onClick={() => toggleBookings(w.id)}
                  aria-expanded={open === w.id}
                  className="mt-2 w-full text-[11px] font-bold text-slate-500"
                >
                  {open === w.id ? 'إخفاء التفاصيل' : 'الحجوزات والباقة وإعدادات أخرى'}
                </button>

                {open === w.id && (
                  <div className="mt-2 space-y-2">
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        disabled={busy === w.id}
                        onClick={() => togglePause(w, paused)}
                        className={`min-h-[40px] rounded-lg text-[11px] font-bold disabled:opacity-50 ${paused ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'}`}
                      >
                        {paused ? 'استئناف الحجوزات' : 'إيقاف الحجوزات'}
                      </button>
                      {/* التمييزُ (featured) من الباقة — فالتبديلُ السريع هو تبديلُ الباقة نفسِها. */}
                      <select
                        value={w.plan}
                        disabled={busy === w.id}
                        onChange={(e) => {
                          // تفاؤليّاً كي لا يرتدّ الاختيار حتى يعود load()؛ وهو يصحّحه عند الخطأ.
                          const plan = e.target.value;
                          setRows((rs) => rs && rs.map((x) => (x.id === w.id ? { ...x, plan } : x)));
                          void set(w, w.status, plan, null);
                        }}
                        aria-label="الباقة"
                        className="field min-h-[40px] py-1 text-[11px] font-bold"
                      >
                        {(cfg?.plans ?? []).map((pl) => (
                          <option key={pl.code} value={pl.code}>{pl.name}</option>
                        ))}
                        {!cfg?.plans.some((pl) => pl.code === 'free') && <option value="free">مجّانيّة</option>}
                        {cfg && !cfg.plans.some((pl) => pl.code === w.plan) && w.plan !== 'free' && <option value={w.plan}>{w.plan}</option>}
                      </select>
                    </div>
                    {/* الدخولُ على لوحة المغسلة بصفة الإدارة — لمتابعة الوضع كما يراه صاحبُها. */}
                    <a href={`/wash/owner/?id=${w.id}`} className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700">
                      <ShieldIcon className="h-4 w-4 shrink-0" />
                      لوحة المغسلة (بصفة الإدارة)
                    </a>
                    <div className="rounded-xl bg-slate-50 p-2 text-[11px]">
                      {!list ? (
                        <SpinnerIcon className="mx-auto h-4 w-4 text-brand" />
                      ) : list.length === 0 ? (
                        <p className="text-center text-slate-400">لا حجوزاتَ بعد</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {list.map((b) => (
                            <li key={b.id} className="flex flex-wrap items-center gap-x-2 border-b border-slate-200 pb-1.5 last:border-0 last:pb-0">
                              <span className="font-bold text-slate-700">{fmtAt(b.starts_at)}</span>
                              <span>{b.name}</span>
                              {b.phone && <span dir="ltr" className="text-slate-500">{displayPhone(b.phone)}</span>}
                              <span className="text-slate-500">{b.service_name}</span>
                              <span className="ms-auto font-semibold text-slate-600">{BOOKING_LABELS[b.status]}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="card p-5">
        <button type="button" onClick={() => setShowAds((v) => !v)} aria-expanded={showAds} className="flex w-full items-center justify-between text-sm font-bold">
          الإعلانات
          <span className="text-[11px] font-semibold text-brand">{showAds ? 'إخفاء' : 'فتح'}</span>
        </button>
        {showAds && (
          <div className="mt-3">
            <WashAdsAdmin washes={rows} />
          </div>
        )}
      </section>

      <section className="card p-5">
        <button type="button" onClick={() => setShowPlans((v) => !v)} aria-expanded={showPlans} className="flex w-full items-center justify-between text-sm font-bold">
          الباقات والإعدادات
          <span className="text-[11px] font-semibold text-brand">{showPlans ? 'إخفاء' : 'فتح'}</span>
        </button>
        {showPlans && (
          <div className="mt-3">
            <WashPlansAdmin />
          </div>
        )}
      </section>
    </div>
  );
}
