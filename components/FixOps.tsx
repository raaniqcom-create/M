'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ANBAR_CITIES } from '@/lib/cities';
import {
  PROVIDER_KIND, PROVIDER_STATUS, STATUS_TEXT, ago, baghdadTime, iqd, loadServices,
  navLink, providerRating, type FixProvider, type FixService,
} from '@/lib/fix';
import { StatusBadge } from './FixHome';
import { Sheet } from './Sheet';
import {
  AlertTriangleIcon, CheckIcon, NavigationIcon, PhoneIcon, SpinnerIcon, XIcon,
} from './icons';

const CITY_NAMES = ANBAR_CITIES.map((c) => c.name);

interface OpsRow {
  id: string; human_ref: string; status: string; service: string; service_title: string;
  city: string; area_text: string | null; landmark: string | null; road_name: string | null;
  lat: number | null; lng: number | null; instructions: string | null;
  dropoff_text: string | null; vehicle_text: string | null; notes: string | null;
  injuries: boolean; priority: number; contact_phone: string | null; total_iqd: number | null;
  provider_id: string | null; provider_name: string | null; provider_phone: string | null;
  created_at: string; age_min: number; offers_n: number; declined_n: number;
}

interface Candidate {
  provider_id: string; name: string; phone: string; kind: string;
  availability: string; on_shift: boolean; rating: number | null;
  jobs_done: number; open_jobs: number;
}

const OPEN = ['submitted', 'triaging', 'searching', 'offered', 'awaiting_quote', 'awaiting_customer'];
const RUNNING = ['accepted', 'en_route', 'arrived', 'in_progress', 'awaiting_extra', 'awaiting_parts'];

/** غرفةُ العمليّات ولوحةُ إدارة الصيانة.
 *
 *  ── والإسنادُ يدويٌّ في هذه المرحلة، وهذا اختيارٌ لا نقص ────────────────
 *
 *  الوثيقةُ تطلب «غرفة عمليات وإسناد يدوي **قابل للاعتماد عليها**، وإسناد
 *  آلي بسيط إن كانت البيانات متوفرة» (المرحلةُ الأولى، بند ٥). والبياناتُ
 *  التي يحتاجها الإسنادُ الآليّ — زمنُ وصولٍ حقيقيٌّ من مصدرِ خرائط — غيرُ
 *  متوفّرةٍ بعد. فالعلمُ `fix_auto_dispatch` مطفأ، والمنسّقُ هو من يسند،
 *  ويرى أمامه ما يبني عليه القرار: الحضورُ والمناوبةُ والشغلُ المفتوح.
 */
export function FixOps() {
  const [tab, setTab] = useState<'ops' | 'providers' | 'cover' | 'price' | 'cfg'>('ops');
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [rows, setRows] = useState<OpsRow[] | null>(null);
  const [providers, setProviders] = useState<FixProvider[]>([]);
  const [services, setServices] = useState<FixService[]>([]);
  const [filter, setFilter] = useState<'open' | 'running' | 'all'>('open');
  const [city, setCity] = useState('');
  const [assign, setAssign] = useState<OpsRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [s, r, p, svc] = await Promise.all([
      supabase.rpc('fix_ops_stats'),
      supabase.from('fix_ops_queue').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('fix_providers').select('*').order('created_at', { ascending: false }),
      loadServices(),
    ]);
    setStats((s.data as Record<string, number>) ?? null);
    setRows((r.data as OpsRow[] | null) ?? []);
    setProviders((p.data as FixProvider[] | null) ?? []);
    setServices(svc);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => void refresh(), 25_000);
    return () => clearInterval(t);
  }, [refresh]);

  const shown = useMemo(() => {
    const list = (rows ?? []).filter((r) =>
      filter === 'open' ? OPEN.includes(r.status) : filter === 'running' ? RUNNING.includes(r.status) : true
    );
    return city ? list.filter((r) => r.city === city) : list;
  }, [rows, filter, city]);

  if (rows === null) {
    return <div className="flex min-h-[60vh] items-center justify-center"><SpinnerIcon className="h-7 w-7 text-brand" /></div>;
  }

  const TABS = [
    ['ops', 'العمليات'], ['providers', 'المزوّدون'], ['cover', 'المدن'],
    ['price', 'الأسعار'], ['cfg', 'الإعدادات'],
  ] as const;

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-lg font-extrabold text-slate-900">الصيانة — غرفة العمليات</h1>
        <a href="/admin" className="btn-ghost h-9 px-3 text-xs">لوحة الإدارة</a>
      </header>

      {stats ? (
        <div className="mb-3 grid grid-cols-4 gap-2">
          <Stat label="مفتوح" value={stats.open} warn={stats.open > 0} />
          <Stat label="جارٍ" value={stats.running} />
          <Stat label="متأخّر" value={stats.stuck} warn={stats.stuck > 0} />
          <Stat label="مزوّد متصل" value={stats.online} />
        </div>
      ) : null}

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
              tab === k ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {label}
            {k === 'providers' && stats?.pending_providers ? (
              <span className="mr-1 rounded-full bg-rose-500 px-1.5 text-[10px] text-white">
                {stats.pending_providers}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {error ? <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p> : null}

      {tab === 'ops' ? (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {([['open', 'مفتوحة'], ['running', 'جارية'], ['all', 'الكل']] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  filter === k ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {l}
              </button>
            ))}
            <select
              className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              <option value="">كل المدن</option>
              {CITY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {shown.length ? (
            <ul className="space-y-2">
              {shown.map((r) => (
                <li key={r.id} className="card p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                        {r.service_title}
                        {r.injuries ? <AlertTriangleIcon className="h-4 w-4 text-rose-600" /> : null}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {r.human_ref} · {r.city}
                        {r.area_text ? ` · ${r.area_text}` : ''} · {ago(r.created_at)}
                      </p>
                    </div>
                    <StatusBadge status={r.status as never} />
                  </div>

                  {r.vehicle_text ? <p className="mt-1 text-[11.5px] text-slate-600">{r.vehicle_text}</p> : null}
                  {r.dropoff_text ? <p className="text-[11.5px] text-slate-600">الإنزال: {r.dropoff_text}</p> : null}
                  {r.notes ? <p className="text-[11.5px] text-slate-500">«{r.notes}»</p> : null}

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    {r.provider_name ? <span className="font-semibold text-brand-700">{r.provider_name}</span> : null}
                    {r.offers_n ? <span>{r.offers_n} عرض</span> : null}
                    {r.declined_n ? <span className="text-amber-700">{r.declined_n} رفض</span> : null}
                    {OPEN.includes(r.status) && r.age_min > 15 ? (
                      <span className="rounded-full bg-rose-50 px-1.5 font-bold text-rose-700">
                        متأخّر {r.age_min} دقيقة
                      </span>
                    ) : null}
                    {r.total_iqd != null ? <span>{iqd(r.total_iqd)}</span> : null}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.contact_phone ? (
                      <a href={`tel:${r.contact_phone}`} className="btn-ghost h-8 px-2.5 text-[11px]">
                        <PhoneIcon className="h-3.5 w-3.5" />
                        الزبون
                      </a>
                    ) : null}
                    {r.provider_phone ? (
                      <a href={`tel:${r.provider_phone}`} className="btn-ghost h-8 px-2.5 text-[11px]">
                        <PhoneIcon className="h-3.5 w-3.5" />
                        المزوّد
                      </a>
                    ) : null}
                    {navLink(r.lat, r.lng) ? (
                      <a href={navLink(r.lat, r.lng) as string} target="_blank" rel="noopener noreferrer" className="btn-ghost h-8 px-2.5 text-[11px]">
                        <NavigationIcon className="h-3.5 w-3.5" />
                        الموقع
                      </a>
                    ) : null}
                    {['submitted', 'triaging', 'searching', 'offered'].includes(r.status) ? (
                      <button type="button" onClick={() => setAssign(r)} className="btn-primary h-8 px-3 text-[11px]">
                        أسنِد
                      </button>
                    ) : null}
                    {['submitted', 'triaging'].includes(r.status) ? (
                      <Act label="للبحث" onDone={refresh} onError={setError}
                           fn={() => supabase.rpc('fix_advance', { p_request: r.id, p_to: 'searching' })} />
                    ) : null}
                    {RUNNING.includes(r.status) ? (
                      <Act label="سحب وإعادة إسناد" onDone={refresh} onError={setError}
                           fn={() => supabase.rpc('fix_advance', { p_request: r.id, p_to: 'searching', p_reason: 'سحبته العمليات' })} />
                    ) : null}
                    {OPEN.includes(r.status) ? (
                      <Act label="ماكو مزوّد" tone="warn" onDone={refresh} onError={setError}
                           fn={() => supabase.rpc('fix_advance', { p_request: r.id, p_to: 'unavailable', p_reason: 'ماكو مزوّد متاح' })} />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card p-6 text-center text-xs text-slate-500">ماكو طلبات بهذا الفلتر</p>
          )}
        </>
      ) : null}

      {tab === 'providers' ? (
        <ul className="space-y-2">
          {providers.length ? providers.map((p) => (
            <li key={p.id} className="card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-slate-800">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {PROVIDER_KIND[p.kind]} · {p.city} · {p.phone}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {p.jobs_done} شغلة
                    {p.rating_n ? ` · ${providerRating(p)} ★ (${p.rating_n})` : ''}
                    {' · '}{p.is_24h ? '24 ساعة' : `${p.opens_at.slice(0, 5)}–${p.closes_at.slice(0, 5)}`}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    p.status === 'approved' ? 'bg-brand-50 text-brand-700'
                      : p.status === 'pending' ? 'bg-amber-50 text-amber-800'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {PROVIDER_STATUS[p.status]}
                </span>
              </div>
              <Coverage providerId={p.id} services={services} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.status !== 'approved' ? (
                  <Act label="اعتمد" onDone={refresh} onError={setError}
                       fn={() => supabase.rpc('fix_set_provider', { p_id: p.id, p_status: 'approved' })} />
                ) : null}
                {p.status !== 'suspended' ? (
                  <Act label="علّق" tone="warn" onDone={refresh} onError={setError}
                       fn={() => supabase.rpc('fix_set_provider', { p_id: p.id, p_status: 'suspended' })} />
                ) : null}
                {p.status === 'pending' ? (
                  <Act label="ارفض" tone="warn" onDone={refresh} onError={setError}
                       fn={() => supabase.rpc('fix_set_provider', { p_id: p.id, p_status: 'rejected' })} />
                ) : null}
                <a href={`tel:${p.phone}`} className="btn-ghost h-8 px-2.5 text-[11px]">
                  <PhoneIcon className="h-3.5 w-3.5" /> اتصل
                </a>
              </div>
            </li>
          )) : (
            <p className="card p-6 text-center text-xs text-slate-500">
              ماكو مزوّدين بعد. رابط التسجيل: <span className="font-mono">/fix/join/</span>
            </p>
          )}
        </ul>
      ) : null}

      {tab === 'cover' ? <Cities onError={setError} /> : null}
      {tab === 'price' ? <Pricing services={services} onError={setError} /> : null}
      {tab === 'cfg' ? <Flags onError={setError} /> : null}

      <AssignSheet row={assign} onClose={() => setAssign(null)} onDone={refresh} />
    </main>
  );
}

/** إسنادٌ يدويّ. والمرشَّحون من القاعدة — معتمدون ومغطّون لهذه المدينة
 *  والخدمة — فلا يُعرض على المنسّق من لا يصلح أصلاً (AC-08، AC-29). */
function AssignSheet({
  row, onClose, onDone,
}: { row: OpsRow | null; onClose: () => void; onDone: () => Promise<void> }) {
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!row) return setCands(null);
    setError(null);
    void supabase.rpc('fix_candidates', { p_request: row.id })
      .then(({ data }) => setCands((data as Candidate[] | null) ?? []));
  }, [row]);

  if (!row) return null;

  async function offer(id: string) {
    setBusy(id);
    setError(null);
    // الطلبُ يُنقل إلى البحث أوّلاً إن لم يكن فيه — `fix_offer` تتكفّل بذلك.
    const { error: e } = await supabase.rpc('fix_offer', { p_request: row!.id, p_provider: id });
    setBusy(null);
    if (e) return setError(e.message);
    await onDone();
    onClose();
  }

  return (
    <Sheet open onClose={() => !busy && onClose()} title="أسنِد الطلب" hint={row.human_ref}>
      {cands === null ? (
        <div className="flex justify-center py-6"><SpinnerIcon className="h-6 w-6 text-brand" /></div>
      ) : cands.length ? (
        <ul className="space-y-2">
          {cands.map((c) => (
            <li key={c.provider_id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-bold text-slate-800">{c.name}</span>
                <span className="block text-[11px] text-slate-500">
                  {PROVIDER_KIND[c.kind]} · {c.availability === 'online' ? 'متوفّر' : c.availability === 'busy' ? 'مشغول' : 'خارج الخدمة'}
                  {c.on_shift ? '' : ' · خارج الدوام'}
                  {c.rating ? ` · ${c.rating}★` : ''}
                  {c.open_jobs ? ` · ${c.open_jobs} شغل مفتوح` : ''}
                </span>
              </span>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => void offer(c.provider_id)}
                className="btn-primary h-9 shrink-0 px-3 text-xs"
              >
                {busy === c.provider_id ? <SpinnerIcon className="h-4 w-4" /> : 'اعرض عليه'}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-amber-50 px-3 py-3 text-[11.5px] leading-relaxed text-amber-900">
          ماكو مزوّد معتمد يغطّي «{row.service_title}» بـ{row.city}. سجّل مزوّد
          بهذه المدينة أو خلّي الطلب «ماكو مزوّد» حتى يعرف الزبون.
        </p>
      )}
      {error ? <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p> : null}
    </Sheet>
  );
}

/** تغطيةُ مزوّدٍ — تُقرأ وتُعدَّل من اللوحة. */
function Coverage({ providerId, services }: { providerId: string; services: FixService[] }) {
  const [rows, setRows] = useState<{ city: string; service: string }[] | null>(null);
  useEffect(() => {
    void supabase.from('fix_coverage').select('city,service').eq('provider_id', providerId).eq('enabled', true)
      .then(({ data }) => setRows(data ?? []));
  }, [providerId]);
  if (!rows?.length) {
    return <p className="mt-1.5 text-[11px] text-amber-700">ماكو تغطية مسجّلة — ما راح يوصله طلب</p>;
  }
  const byCity = new Map<string, string[]>();
  for (const r of rows) byCity.set(r.city, [...(byCity.get(r.city) ?? []), r.service]);
  const title = (s: string) => services.find((x) => x.slug === s)?.title ?? s;
  return (
    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
      {[...byCity.entries()].map(([c, list]) => `${c}: ${list.map(title).join('، ')}`).join(' — ')}
    </p>
  );
}

/** المدنُ المفتوحةُ للجمهور. مفتاحٌ واحدٌ في `app_config` (`fix_cities`). */
function Cities({ onError }: { onError: (s: string | null) => void }) {
  const [open, setOpen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.rpc('fix_config').then(({ data }) =>
      setOpen(String((data as Record<string, unknown> | null)?.cities ?? '')
        .split(',').map((x) => x.trim()).filter(Boolean))
    );
  }, []);

  async function save(list: string[]) {
    setBusy(true);
    onError(null);
    const { error } = await supabase.rpc('fix_set_config', { p_key: 'fix_cities', p_value: list.join(',') });
    setBusy(false);
    if (error) return onError(error.message);
    setOpen(list);
  }

  if (!open) return <div className="flex justify-center py-6"><SpinnerIcon className="h-6 w-6 text-brand" /></div>;

  return (
    <section className="card p-4">
      <h2 className="text-sm font-extrabold text-slate-800">المدن المفتوحة للناس</h2>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        المدينة المقفلة ما تظهر بالقسم أصلاً. افتح مدينة بس لمّا يكون بيها
        مزوّد معتمد — الناس تشوف الخدمة وتتوقع تنفيذها.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {CITY_NAMES.map((c) => {
          const on = open.includes(c);
          return (
            <button
              key={c}
              type="button"
              disabled={busy}
              onClick={() => void save(on ? open.filter((x) => x !== c) : [...open, c])}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                on ? 'border-brand bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {on ? <CheckIcon className="ml-1 inline h-3 w-3" /> : null}
              {c}
            </button>
          );
        })}
      </div>
      {!open.length ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          ماكو مدينة مفتوحة — القسم يعرض «بعدنا ما فتحنا أي مدينة» لكل زائر.
        </p>
      ) : null}
    </section>
  );
}

/** التسعيرة — تُدخَل هنا، ولا تُخترع في الشيفرة (بند ٢٠). */
function Pricing({ services, onError }: { services: FixService[]; onError: (s: string | null) => void }) {
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [form, setForm] = useState({ service: '', city: '', base: '', km: '', callout: '', night: '', note: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void supabase.from('fix_pricing').select('*').order('service')
      .then(({ data }) => setRows(data ?? []));
  }, []);
  useEffect(load, [load]);

  async function add() {
    if (!form.service) return onError('اختار الخدمة');
    setBusy(true);
    onError(null);
    const n = (v: string) => (v.trim() === '' ? null : Number(v));
    const { error } = await supabase.from('fix_pricing').upsert(
      {
        service: form.service,
        city: form.city || null,
        zone: 'city',
        base_iqd: n(form.base), per_km_iqd: n(form.km),
        callout_iqd: n(form.callout), night_iqd: n(form.night),
        note: form.note.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'service,city,zone' }
    );
    setBusy(false);
    if (error) return onError(error.message);
    setForm({ service: '', city: '', base: '', km: '', callout: '', night: '', note: '' });
    load();
  }

  return (
    <section className="card p-4">
      <h2 className="text-sm font-extrabold text-slate-800">التسعيرة</h2>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        خدمة بلا تسعيرة تعرض للزبون «الأجرة تنحسب بعد الكشف» — وهذا صحيح
        وواضح. ما تنكتب أرقام إلا منك.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <select className="field col-span-2" value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })}>
          <option value="">الخدمة…</option>
          {services.map((s) => <option key={s.slug} value={s.slug}>{s.title}</option>)}
        </select>
        <select className="field col-span-2" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}>
          <option value="">كل المدن</option>
          {CITY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {([['base', 'أجرة البدء'], ['km', 'كل كم'], ['callout', 'أجرة الكشف'], ['night', 'إضافة ليلية']] as const).map(
          ([k, label]) => (
            <div key={k}>
              <span className="label">{label}</span>
              <input
                className="field" inputMode="numeric" dir="ltr" placeholder="بالدينار"
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/\D/g, '') })}
              />
            </div>
          )
        )}
        <input className="field col-span-2" placeholder="ملاحظة تظهر للزبون" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </div>
      <button type="button" disabled={busy} onClick={() => void add()} className="btn-primary mt-3 w-full text-xs">
        {busy ? <SpinnerIcon className="h-4 w-4" /> : null}
        احفظ التسعيرة
      </button>

      {rows?.length ? (
        <ul className="mt-4 space-y-1.5 text-[11.5px]">
          {rows.map((r) => (
            <li key={String(r.id)} className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5">
              <span className="text-slate-700">
                {services.find((s) => s.slug === r.service)?.title ?? String(r.service)}
                <span className="text-slate-400"> · {r.city ? String(r.city) : 'كل المدن'}</span>
              </span>
              <span className="flex items-center gap-2 text-slate-600">
                {r.base_iqd != null ? iqd(Number(r.base_iqd)) : '—'}
                <button
                  type="button"
                  aria-label="حذف"
                  onClick={async () => {
                    await supabase.from('fix_pricing').delete().eq('id', String(r.id));
                    load();
                  }}
                  className="text-slate-400"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[11px] text-slate-400">ماكو تسعيرة مدخلة.</p>
      )}
    </section>
  );
}

const FLAG_LABELS: [string, string, string][] = [
  ['fix_enabled', 'القسم مفتوح للناس', 'يخفي الصيانة كلياً عن غير الإدارة'],
  ['fix_emergency_enabled', 'فزعة الطريق', 'سطحة، بنچر، بطارية…'],
  ['fix_workshop_enabled', 'حجز الورش', 'المرحلة الثانية — ما تفتحه قبل ما تجهز ورش معتمدة'],
  ['fix_auto_dispatch', 'إسناد آلي', 'ما يشتغل بعد — يحتاج زمن وصول حقيقي من مصدر خرائط'],
  ['fix_subscriptions', 'الباقات السنوية', 'المرحلة الثانية — تحتاج قرار سعر واسترجاع'],
  ['fix_online_payments', 'دفع إلكتروني', 'يحتاج تعاقد مع بوابة عراقية ومفاتيح'],
  ['fix_live_tracking', 'تتبّع الفني الحي', 'المرحلة الثالثة'],
];

function Flags({ onError }: { onError: (s: string | null) => void }) {
  const [vals, setVals] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  // القراءةُ بالدالّة لا من الجدول: `app_config` محروسٌ بـRLS ويردّ صفوفاً
  // صفراً بلا خطأ، فلوحةُ الأعلام كانت ستعرض كلَّ شيءٍ مطفأً وهو مشتعل.
  const load = useCallback(() => {
    void supabase.rpc('fix_config').then(({ data }) => {
      const c = (data as Record<string, unknown> | null) ?? {};
      setVals({
        fix_enabled: String(c.enabled === true),
        fix_emergency_enabled: String(c.emergency === true),
        fix_workshop_enabled: String(c.workshop === true),
        fix_auto_dispatch: String(c.auto_dispatch === true),
        fix_subscriptions: String(c.subscriptions === true),
        fix_online_payments: String(c.online_payments === true),
        fix_live_tracking: String(c.live_tracking === true),
        fix_support_phone: String(c.support_phone ?? ''),
        fix_offer_minutes: String(c.offer_minutes ?? '7'),
      });
    });
  }, []);
  useEffect(load, [load]);

  async function set(key: string, value: string) {
    setBusy(true);
    onError(null);
    const { error } = await supabase.rpc('fix_set_config', { p_key: key, p_value: value });
    setBusy(false);
    if (error) return onError(error.message);
    load();
  }

  if (!vals) return <div className="flex justify-center py-6"><SpinnerIcon className="h-6 w-6 text-brand" /></div>;

  return (
    <section className="card p-4">
      <h2 className="text-sm font-extrabold text-slate-800">أعلام الميزات</h2>
      <ul className="mt-3 space-y-3">
        {FLAG_LABELS.map(([key, label, hint]) => {
          const on = vals[key] === 'true';
          return (
            <li key={key} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-800">{label}</span>
                <span className="block text-[11px] leading-relaxed text-slate-500">{hint}</span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void set(key, on ? 'false' : 'true')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                  on ? 'bg-brand text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {on ? 'مفعّل' : 'مطفأ'}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <span className="label">رقم الدعم (يظهر للناس إذا انكتب)</span>
        <input
          className="field"
          dir="ltr"
          defaultValue={vals.fix_support_phone ?? ''}
          onBlur={(e) => void set('fix_support_phone', e.target.value.trim())}
          placeholder="07XXXXXXXXX"
        />
        <span className="label mt-3">مهلة قبول المزوّد (دقائق)</span>
        <input
          className="field"
          inputMode="numeric"
          dir="ltr"
          defaultValue={vals.fix_offer_minutes ?? '7'}
          onBlur={(e) => void set('fix_offer_minutes', e.target.value.replace(/\D/g, '') || '7')}
        />
      </div>
    </section>
  );
}

/** نتيجةُ نداءٍ على Supabase. و`PromiseLike` لا `Promise`: باني
 *  PostgREST ينتظَر بـ`await` ولا يحمل `catch`/`finally`، فتوقيعُ
 *  `Promise` يردّه المدقّقُ وإن كان النداءُ صحيحاً. */
type Called = PromiseLike<{ error: { message: string } | null }>;

function Stat({ label, value, warn }: { label: string; value: number | undefined; warn?: boolean }) {
  return (
    <div className={`rounded-xl p-2 text-center ${warn ? 'bg-amber-50' : 'bg-slate-50'}`}>
      <p className={`text-lg font-extrabold tabular-nums ${warn ? 'text-amber-900' : 'text-slate-800'}`}>
        {value ?? 0}
      </p>
      <p className="text-[10.5px] text-slate-500">{label}</p>
    </div>
  );
}

function Act({
  label, fn, onDone, onError, tone,
}: {
  label: string;
  fn: () => Called;
  onDone: () => Promise<void>;
  onError: (s: string | null) => void;
  tone?: 'warn';
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        onError(null);
        const { error } = await fn();
        setBusy(false);
        if (error) return onError(error.message);
        await onDone();
      }}
      className={`h-8 rounded-xl border px-2.5 text-[11px] font-bold ${
        tone === 'warn'
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-slate-200 bg-white text-slate-700'
      }`}
    >
      {busy ? '…' : label}
    </button>
  );
}


