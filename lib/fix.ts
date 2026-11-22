import { supabase } from './supabase';

/** «الصيانة التقنية» — فزعةُ الطريق وورشُ الأنبار.
 *
 *  قسمٌ ثالثٌ بعد الوقود والمغاسل، ومسارُه `/fix` وجداولُه `fix_*`.
 *  وهذا الملفُّ هو كلُّ ما تعرفه الواجهةُ عنه: الأنواعُ والنصوصُ والنداءات.
 *
 *  ── ولا يستورد من `lib/wash.ts` شيئاً ──────────────────────────────────
 *
 *  القسمان منفصلان، والاستيرادُ بينهما يجرّ حزمةَ المغاسل كلَّها إلى صفحةٍ
 *  لا تعرضها. وما تكرّر هنا سطرٌ واحد (`iqd`) — وتكرارُ سطرٍ أرخصُ من
 *  ستّمئة سطرٍ تُحمَّل بلا داعٍ على بياناتٍ عراقيّة.
 */

/** دينارٌ بفاصلة. أرقامٌ لاتينيّةٌ كبقيّة المنصّة (انظر `lib/num.ts`). */
export const iqd = (n: number): string => `${n.toLocaleString('en-US')} د.ع`;

// ── الأعلام ───────────────────────────────────────────────────────────────
//
// تُقرأ من `app_config` عبر `fix_flag`. والافتراضُ **مطفأ**: ميزةٌ لم يصل
// جوابُها بعد تبقى مخفيّةً، لا تومض ثمّ تختفي.
export type FixFlag =
  | 'fix_enabled'
  | 'fix_emergency_enabled'
  | 'fix_workshop_enabled'
  | 'fix_auto_dispatch'
  | 'fix_subscriptions'
  | 'fix_online_payments'
  | 'fix_live_tracking';

export interface FixConfig {
  flags: Record<FixFlag, boolean>;
  offerMinutes: number;
  supportPhone: string;
  /** مدنٌ فتحتها الإدارةُ صراحةً. فارغةٌ = لم تُفتح مدينةٌ بعد. */
  cities: string[];
}

const FLAG_KEYS: FixFlag[] = [
  'fix_enabled',
  'fix_emergency_enabled',
  'fix_workshop_enabled',
  'fix_auto_dispatch',
  'fix_subscriptions',
  'fix_online_payments',
  'fix_live_tracking',
];

export const OFF: FixConfig = {
  flags: Object.fromEntries(FLAG_KEYS.map((k) => [k, false])) as Record<FixFlag, boolean>,
  offerMinutes: 7,
  supportPhone: '',
  cities: [],
};

/** يقرأ الإعدادات بدالّة `fix_config` لا من `app_config` مباشرةً.
 *
 *  **والقراءةُ المباشرةُ كانت تصمت لا تسقط.** `app_config` محروسٌ بـRLS بلا
 *  سياسةٍ تفتحه للزائر، فالنداءُ يردّ `200 []` — لا خطأَ يُمسَك ولا صفَّ
 *  يُقرأ. والنتيجةُ أنّ الإدارةَ ترفع العلمَ ولا يتبدّل شيءٌ عند الناس،
 *  والسببُ صامتٌ تماماً. فالدالّةُ `security definer` تردّ ما يجب أن يُعلَن
 *  ولا تفتح الجدول — وهو ما يفعله `wash_config()` في القسم الآخر. */
export async function loadConfig(): Promise<FixConfig> {
  const { data, error } = await supabase.rpc('fix_config');
  if (error || !data) return OFF;
  const c = data as Record<string, unknown>;
  const on = (k: string) => c[k] === true;
  return {
    flags: {
      fix_enabled: on('enabled'),
      fix_emergency_enabled: on('emergency'),
      fix_workshop_enabled: on('workshop'),
      fix_auto_dispatch: on('auto_dispatch'),
      fix_subscriptions: on('subscriptions'),
      fix_online_payments: on('online_payments'),
      fix_live_tracking: on('live_tracking'),
    },
    offerMinutes: Number(c.offer_minutes ?? 7) || 7,
    supportPhone: String(c.support_phone ?? '').trim(),
    cities: String(c.cities ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  };
}

// ── الكتالوج ──────────────────────────────────────────────────────────────

export type FixCategory = 'road' | 'workshop';
export type FixMode = 'instant' | 'booking' | 'quote';

export interface FixService {
  slug: string;
  title: string;
  hint: string | null;
  category: FixCategory;
  mode: FixMode;
  asks: string[];
  icon: string;
  active: boolean;
  sort: number;
}

export async function loadServices(): Promise<FixService[]> {
  const { data } = await supabase
    .from('fix_services')
    .select('slug,title,hint,category,mode,asks,icon,active,sort')
    .eq('active', true)
    .order('sort');
  return (data as FixService[] | null) ?? [];
}

/** ما تقوله البطاقةُ عن طريقة التنفيذ — صراحةً لا ضمناً. */
export const MODE_NOTE: Record<FixMode, string> = {
  instant: 'فزعة — يوصلك مزوّد',
  booking: 'بموعد',
  quote: 'كشف ثم عرض سعر',
};

// ── التوفّر ───────────────────────────────────────────────────────────────
//
// **ثلاثُ حالاتٍ لا اثنتان.** «ماكو مزوّد» غيرُ «خارج الدوام»، والخلطُ بينهما
// يجعل العميلَ ينتظر من لن يأتي. والحسابُ في القاعدة (`fix_availability`)
// من مزوّدٍ معتمدٍ مغطٍّ حاضرٍ ضمن مناوبته — لا من جدولٍ مكتوبٍ باليد.

export type FixState = 'now' | 'offshift' | 'none';

export interface FixAvailability {
  service: string;
  state: FixState;
  providers: number;
}

export const STATE_TEXT: Record<FixState, string> = {
  now: 'متوفّرة هسّه',
  offshift: 'خارج الدوام — نسجّل طلبك',
  none: 'ماكو مزوّد بمنطقتك',
};

export const STATE_TONE: Record<FixState, string> = {
  now: 'bg-brand-50 text-brand-700 border-brand-100',
  offshift: 'bg-amber-50 text-amber-800 border-amber-100',
  none: 'bg-slate-100 text-slate-500 border-slate-200',
};

export async function loadAvailability(city: string): Promise<Map<string, FixAvailability>> {
  if (!city) return new Map();
  const { data } = await supabase.rpc('fix_availability', { p_city: city });
  const rows = (data as FixAvailability[] | null) ?? [];
  return new Map(rows.map((r) => [r.service, r]));
}

// ── التسعيرة ──────────────────────────────────────────────────────────────
//
// **والغيابُ ليس صفراً.** جدولُ `fix_pricing` يبدأ فارغاً عمداً: الأسعارُ
// قرارٌ إداريٌّ (بند ٢٠). فما لم يوجد صفٌّ تقول الشاشةُ «الأجرة تُحسب بعد
// الكشف» — ولا تكتب رقماً لم تقله الإدارة.

export interface FixPricing {
  service: string;
  city: string | null;
  zone: string;
  base_iqd: number | null;
  per_km_iqd: number | null;
  callout_iqd: number | null;
  night_iqd: number | null;
  note: string | null;
}

/** تسعيرةُ المدينة إن وُجدت، وإلّا تسعيرةُ «كلّ المدن»، وإلّا لا شيء. */
export async function loadPricing(service: string, city: string): Promise<FixPricing | null> {
  const { data } = await supabase
    .from('fix_pricing')
    .select('service,city,zone,base_iqd,per_km_iqd,callout_iqd,night_iqd,note')
    .eq('service', service)
    .eq('active', true)
    .in('city', [city])
    .limit(1);
  if (data?.length) return data[0] as FixPricing;
  const { data: any_ } = await supabase
    .from('fix_pricing')
    .select('service,city,zone,base_iqd,per_km_iqd,callout_iqd,night_iqd,note')
    .eq('service', service)
    .eq('active', true)
    .is('city', null)
    .limit(1);
  return (any_?.[0] as FixPricing | undefined) ?? null;
}

// ── حالاتُ الطلب ──────────────────────────────────────────────────────────

export type FixStatus =
  | 'draft' | 'submitted' | 'triaging' | 'searching' | 'offered' | 'accepted'
  | 'en_route' | 'arrived' | 'in_progress' | 'awaiting_quote' | 'awaiting_customer'
  | 'awaiting_extra' | 'awaiting_parts' | 'completed' | 'closed' | 'cancelled'
  | 'unavailable' | 'disputed' | 'resolved';

/** نصُّ الحالة كما يقرؤها صاحبُ السيارة — لا كما سُمّيت في القاعدة. */
export const STATUS_TEXT: Record<FixStatus, string> = {
  draft: 'مسوّدة',
  submitted: 'وصل طلبك',
  triaging: 'نراجع طلبك',
  searching: 'ندوّر على مزوّد',
  offered: 'عرضناه على مزوّد',
  accepted: 'تم قبول طلبك',
  en_route: 'الفني بالطريق إلك',
  arrived: 'الفني وصل',
  in_progress: 'الشغل جارٍ',
  awaiting_quote: 'ننتظر عرض السعر',
  awaiting_customer: 'الفني دزّلك عرض سعر — راجعه',
  awaiting_extra: 'يحتاج موافقتك على كلفة إضافية',
  awaiting_parts: 'ننتظر قطع غيار',
  completed: 'خلص الشغل',
  closed: 'مغلق',
  cancelled: 'ملغي',
  unavailable: 'ماكو مزوّد متاح',
  disputed: 'فيه اعتراض',
  resolved: 'تمّت المعالجة',
};

export const STATUS_TONE: Record<FixStatus, 'live' | 'wait' | 'done' | 'dead'> = {
  draft: 'wait', submitted: 'wait', triaging: 'wait', searching: 'wait',
  offered: 'wait', awaiting_quote: 'wait', awaiting_parts: 'wait',
  accepted: 'live', en_route: 'live', arrived: 'live', in_progress: 'live',
  awaiting_customer: 'live', awaiting_extra: 'live',
  completed: 'done', closed: 'done', resolved: 'done',
  cancelled: 'dead', unavailable: 'dead', disputed: 'dead',
};

export const TONE_CLASS: Record<'live' | 'wait' | 'done' | 'dead', string> = {
  live: 'bg-brand-50 text-brand-700 ring-brand-100',
  wait: 'bg-amber-50 text-amber-800 ring-amber-100',
  done: 'bg-slate-100 text-slate-600 ring-slate-200',
  dead: 'bg-rose-50 text-rose-700 ring-rose-100',
};

/** ما زال الطلبُ يتحرّك؟ يُستعمل للفرز ولفتح التتبّع تلقائيّاً. */
export const OPEN_STATUSES: FixStatus[] = [
  'submitted', 'triaging', 'searching', 'offered', 'accepted', 'en_route',
  'arrived', 'in_progress', 'awaiting_quote', 'awaiting_customer',
  'awaiting_extra', 'awaiting_parts',
];
export const isOpen = (s: FixStatus): boolean => OPEN_STATUSES.includes(s);

/** تبويباتُ «طلباتي» (بند ٦.٦). */
export const TABS: { key: string; label: string; match: (s: FixStatus) => boolean }[] = [
  { key: 'all', label: 'الكل', match: () => true },
  { key: 'open', label: 'شغّالة', match: (s) => isOpen(s) },
  { key: 'wait', label: 'تنتظر موافقتك', match: (s) => s === 'awaiting_customer' || s === 'awaiting_extra' },
  { key: 'done', label: 'مكتملة', match: (s) => s === 'completed' || s === 'closed' || s === 'resolved' },
  { key: 'dead', label: 'ملغاة', match: (s) => s === 'cancelled' || s === 'unavailable' },
];

/** خطُّ الطلب الزمنيُّ كما يُعرض — المراحلُ الكبرى لا كلُّ انتقال. */
export const TIMELINE: { key: string; label: string; covers: FixStatus[] }[] = [
  { key: 'sent', label: 'وصل طلبك', covers: ['submitted', 'triaging', 'awaiting_quote', 'awaiting_customer'] },
  { key: 'match', label: 'دوّرنا على مزوّد', covers: ['searching', 'offered'] },
  { key: 'accepted', label: 'قبل المزوّد', covers: ['accepted'] },
  { key: 'road', label: 'بالطريق', covers: ['en_route', 'arrived'] },
  { key: 'work', label: 'الشغل جارٍ', covers: ['in_progress', 'awaiting_extra', 'awaiting_parts'] },
  { key: 'done', label: 'خلص', covers: ['completed', 'closed', 'resolved'] },
];

export function timelineIndex(status: FixStatus): number {
  const i = TIMELINE.findIndex((t) => t.covers.includes(status));
  return i < 0 ? 0 : i;
}

// ── المركبات ──────────────────────────────────────────────────────────────

export interface FixVehicle {
  id: string;
  nickname: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  color: string | null;
  plate_gov: string | null;
  plate_no: string | null;
  fuel_type: string | null;
  class: string;
  is_default: boolean;
  notes: string | null;
}

export const VEHICLE_CLASS: Record<string, string> = {
  sedan: 'صالون',
  suv: 'دفع رباعي',
  pickup: 'بيك أب',
  van: 'فان',
  truck: 'حمل',
  unknown: 'ما أعرف',
};

/** اسمُ السيارة كما يُكتب في الطلب — ولقطةٌ تبقى لو حُذفت المركبة. */
export function vehicleLabel(v: Partial<FixVehicle> | null | undefined): string {
  if (!v) return '';
  const parts = [v.make, v.model, v.year ? String(v.year) : null].filter(Boolean);
  const base = parts.length ? parts.join(' ') : VEHICLE_CLASS[v.class ?? 'unknown'];
  return v.nickname ? `${v.nickname} — ${base}` : base;
}

/** اللوحةُ مقنّعةٌ في العرض: آخرُ رقمين يكفيان للتعرّف (بند ٦.٧). */
export function maskPlate(gov: string | null, no: string | null): string {
  if (!no) return gov ?? '';
  const tail = no.slice(-2);
  return `${gov ?? ''} ••${tail}`.trim();
}

export async function loadVehicles(): Promise<FixVehicle[]> {
  const { data } = await supabase
    .from('fix_vehicles')
    .select('*')
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });
  return (data as FixVehicle[] | null) ?? [];
}

// ── الطلبات ───────────────────────────────────────────────────────────────

export interface FixRequest {
  id: string;
  human_ref: string;
  status: FixStatus;
  service: string;
  service_title: string;
  category: FixCategory;
  mode: FixMode;
  city: string;
  district: string | null;
  area_text: string | null;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
  loc_precision: string;
  dropoff_text: string | null;
  dropoff_city: string | null;
  vehicle_text: string | null;
  vehicle_id: string | null;
  notes: string | null;
  answers: Record<string, unknown>;
  injuries: boolean;
  total_iqd: number | null;
  paid_method: string | null;
  rating: number | null;
  review: string | null;
  cancel_reason: string | null;
  created_at: string;
  submitted_at: string | null;
  closed_at: string | null;
  contact_phone: string | null;
  provider_id: string | null;
  provider_name: string | null;
  provider_phone: string | null;
  provider_rating: number | null;
}

export async function loadMyRequests(): Promise<FixRequest[]> {
  const { data } = await supabase
    .from('fix_my_requests')
    .select('*')
    .order('created_at', { ascending: false });
  return (data as FixRequest[] | null) ?? [];
}

export interface FixQuote {
  id: string;
  version: number;
  breakdown: { label: string; amount_iqd: number }[];
  total_iqd: number;
  note: string | null;
  status: string;
  created_at: string;
  author_role: string;
}

export async function loadQuotes(requestId: string): Promise<FixQuote[]> {
  const { data } = await supabase
    .from('fix_quotes')
    .select('id,version,breakdown,total_iqd,note,status,created_at,author_role')
    .eq('request_id', requestId)
    .order('version', { ascending: false });
  return (data as FixQuote[] | null) ?? [];
}

export interface FixEvent {
  to_status: FixStatus;
  actor_role: string;
  reason: string | null;
  at: string;
}

export async function loadEvents(requestId: string): Promise<FixEvent[]> {
  const { data } = await supabase
    .from('fix_events')
    .select('to_status,actor_role,reason,at')
    .eq('request_id', requestId)
    .order('at');
  return (data as FixEvent[] | null) ?? [];
}

// ── المزوّد ───────────────────────────────────────────────────────────────

export interface FixProvider {
  id: string;
  owner_id: string;
  name: string;
  kind: string;
  city: string;
  address: string | null;
  phone: string;
  opens_at: string;
  closes_at: string;
  is_24h: boolean;
  availability: 'online' | 'busy' | 'offline';
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  admin_note: string | null;
  jobs_done: number;
  rating_sum: number;
  rating_n: number;
  created_at: string;
}

export const PROVIDER_KIND: Record<string, string> = {
  tow: 'سطحة',
  mobile: 'فني متنقّل',
  workshop: 'ورشة',
  mixed: 'سطحة وورشة',
};

export const PROVIDER_STATUS: Record<string, string> = {
  pending: 'بانتظار الاعتماد',
  approved: 'معتمد',
  rejected: 'مرفوض',
  suspended: 'موقوف',
};

export const AVAILABILITY: Record<string, string> = {
  online: 'متوفّر',
  busy: 'مشغول',
  offline: 'خارج الخدمة',
};

export function providerRating(p: Pick<FixProvider, 'rating_sum' | 'rating_n'>): string {
  return p.rating_n > 0 ? (p.rating_sum / p.rating_n).toFixed(1) : '—';
}

export async function loadMyProvider(): Promise<FixProvider | null> {
  const { data } = await supabase.from('fix_providers').select('*').limit(1).maybeSingle();
  return (data as FixProvider | null) ?? null;
}

export interface FixOffer {
  offer_id: string;
  offer_status: string;
  expires_at: string;
  offered_at: string;
  request_id: string;
  human_ref: string;
  status: FixStatus;
  service: string;
  service_title: string;
  category: FixCategory;
  city: string;
  district: string | null;
  area_text: string | null;
  landmark: string | null;
  road_name: string | null;
  direction: string | null;
  injuries: boolean;
  priority: number;
  vehicle_text: string | null;
  notes: string | null;
  answers: Record<string, unknown>;
  created_at: string;
  total_iqd: number | null;
  lat: number | null;
  lng: number | null;
  instructions: string | null;
  contact_phone: string | null;
  dropoff_text: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  dropoff_city: string | null;
}

export async function loadProviderQueue(): Promise<FixOffer[]> {
  const { data } = await supabase
    .from('fix_provider_queue')
    .select('*')
    .order('offered_at', { ascending: false });
  return (data as FixOffer[] | null) ?? [];
}

// ── نصوصُ الحقول الإضافيّة (fix_services.asks) ────────────────────────────
//
// كلُّ مفتاحٍ هنا يقابل مفتاحاً في عمود `asks`. وما لا نصَّ له لا يُعرض —
// فإضافةُ حقلٍ في القاعدة لا تكسر الشاشة، تبقى صامتةً حتّى يُكتب نصُّها.
export interface Ask {
  label: string;
  kind: 'text' | 'yesno' | 'choice';
  hint?: string;
  choices?: { value: string; label: string }[];
}

export const ASKS: Record<string, Ask> = {
  dropoff: { label: 'وين ننزّل السيارة؟', kind: 'text', hint: 'كراج، ورشة، أو بيتك' },
  drivable: { label: 'السيارة تمشي؟', kind: 'yesno' },
  vehicle_class: {
    label: 'نوع السيارة',
    kind: 'choice',
    choices: Object.entries(VEHICLE_CLASS).map(([value, label]) => ({ value, label })),
  },
  spare_available: { label: 'عندك إطار احتياطي؟', kind: 'yesno' },
  tire_size: { label: 'مقاس الإطار', kind: 'text', hint: 'إذا تعرفه' },
  battery_spec: { label: 'نوع البطارية', kind: 'text', hint: 'إذا تعرفه' },
  fuel_type: {
    label: 'نوع الوقود',
    kind: 'choice',
    choices: [
      { value: 'gasoline', label: 'بنزين' },
      { value: 'diesel', label: 'كاز' },
    ],
  },
  fuel_litres: { label: 'كم لتر؟', kind: 'text' },
  ownership_proof: {
    label: 'السيارة إلك؟',
    kind: 'yesno',
    hint: 'نحتاج إثبات ملكية عند الوصول',
  },
  symptoms: { label: 'شنو صار بالسيارة؟', kind: 'text', hint: 'اوصفلنا العطل' },
  injuries: { label: 'أكو إصابات؟', kind: 'yesno' },
};

// ── أدواتٌ صغيرة ──────────────────────────────────────────────────────────

/** «قبل ٣ دقائق» — وقتٌ نسبيٌّ قصير. */
export function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'هسّه';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  return `قبل ${Math.round(h / 24)} يوم`;
}

/** تاريخٌ بتوقيت بغداد وأرقامٍ لاتينيّة. */
export function baghdadTime(iso: string): string {
  return new Date(iso).toLocaleString('ar-IQ-u-nu-latn', {
    timeZone: 'Asia/Baghdad',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** رابطُ ملاحةٍ إلى نقطة — خرائطُ غوغل تفتح في التطبيق إن كان مثبّتاً. */
export function navLink(lat: number | null, lng: number | null): string | null {
  if (lat == null || lng == null) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
