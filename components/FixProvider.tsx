'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ANBAR_CITIES } from '@/lib/cities';
import {
  AVAILABILITY, PROVIDER_KIND, PROVIDER_STATUS, ago, baghdadTime, iqd,
  loadMyProvider, loadProviderQueue, loadServices, navLink, providerRating,
  type FixOffer, type FixProvider as Provider, type FixService,
} from '@/lib/fix';
import { FixAuth } from './FixAuth';
import { StatusBadge } from './FixHome';
import { Sheet } from './Sheet';
import {
  AlertTriangleIcon, CheckIcon, ClockIcon, NavigationIcon, PhoneIcon, SpinnerIcon,
  StarIcon, XIcon,
} from './icons';

const CITY_NAMES = ANBAR_CITIES.map((c) => c.name);

// ═══ تسجيلُ المزوّد ════════════════════════════════════════════════════════
//
// لا يظهر المزوّدُ للناس قبل اعتمادِ الإدارة (بند ٨.١). والنموذجُ يقول ذلك
// صراحةً في أوّله، لا بعد أن يملأ كلَّ شيء.

export function FixJoin() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [mine, setMine] = useState<Provider | null>(null);
  const [services, setServices] = useState<FixService[]>([]);

  const [name, setName] = useState('');
  const [kind, setKind] = useState('tow');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [is24h, setIs24h] = useState(true);
  const [opens, setOpens] = useState('08:00');
  const [closes, setCloses] = useState('20:00');
  const [cover, setCover] = useState<Record<string, Set<string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: sess }, svc] = await Promise.all([supabase.auth.getSession(), loadServices()]);
      if (!alive) return;
      setServices(svc);
      setSignedIn(!!sess.session);
      if (sess.session) {
        const p = await loadMyProvider();
        if (alive && p) setMine(p);
      }
    })();
    return () => { alive = false; };
  }, []);

  const toggle = (c: string, slug: string) =>
    setCover((prev) => {
      const next = { ...prev };
      const set = new Set(next[c] ?? []);
      if (set.has(slug)) set.delete(slug);
      else set.add(slug);
      next[c] = set;
      return next;
    });

  async function submit() {
    if (name.trim().length < 2) return setError('اكتب اسم المنشأة أو اسمك');
    if (!/^07\d{9}$/.test(phone)) return setError('رقم عراقي يبدأ بـ07 وطوله 11 رقم');
    if (!city) return setError('اختار مدينتك');
    const pairs = Object.entries(cover).flatMap(([c, set]) => [...set].map((s) => [c, s] as const));
    if (!pairs.length) return setError('حدّد مدينة وحدة على الأقل وخدمة تخدمها بيها');

    setBusy(true);
    setError(null);
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user.id;
    if (!uid) { setBusy(false); return setError('سجّل دخولك أول'); }

    const { data, error: e } = await supabase
      .from('fix_providers')
      .insert({
        owner_id: uid, name: name.trim(), kind, city, phone,
        address: address.trim() || null,
        is_24h: is24h, opens_at: opens, closes_at: closes,
      })
      .select('id')
      .single();
    if (e || !data) { setBusy(false); return setError(e?.message ?? 'تعذّر التسجيل'); }

    const { error: ce } = await supabase
      .from('fix_coverage')
      .insert(pairs.map(([c, s]) => ({ provider_id: data.id, city: c, service: s })));
    setBusy(false);
    if (ce) return setError(ce.message);
    router.replace('/fix/provider/');
  }

  if (signedIn === null) {
    return <div className="flex min-h-[60vh] items-center justify-center"><SpinnerIcon className="h-7 w-7 text-brand" /></div>;
  }

  if (mine) {
    return (
      <main className="mx-auto max-w-md px-4 pb-10 pt-4">
        <h1 className="text-lg font-extrabold text-slate-900">عندك تسجيل سابق</h1>
        <p className="mt-2 text-xs text-slate-600">{mine.name} — {PROVIDER_STATUS[mine.status]}</p>
        <a href="/fix/provider/" className="btn-primary mt-4 w-full">افتح لوحتك</a>
      </main>
    );
  }

  const road = services.filter((s) => s.category === 'road');

  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-4">
      <header className="mb-3">
        <h1 className="text-lg font-extrabold text-slate-900">سجّل كمزوّد خدمة</h1>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          سطحة، فني متنقّل، أو ورشة. تسجيلك ينراجع من الإدارة قبل ما يوصلك أي
          طلب — ما نعرض مزوّد ما تحققنا منه.
        </p>
      </header>

      {!signedIn ? (
        <FixAuth note="رقمك هو حسابك، وبيه توصلك الطلبات." onDone={() => setSignedIn(true)} />
      ) : (
        <>
          <section className="card p-4">
            <L>اسم المنشأة أو اسمك</L>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="سطحة أبو محمد" />

            <L className="mt-3">نوع الخدمة</L>
            <div className="flex flex-wrap gap-2">
              {Object.entries(PROVIDER_KIND).map(([k, label]) => (
                <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{label}</Chip>
              ))}
            </div>

            <L className="mt-3">مدينتك</L>
            <select className="field" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">اختار…</option>
              {CITY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <L className="mt-3">رقم الهاتف</L>
            <input
              className="field" type="tel" inputMode="numeric" dir="ltr" placeholder="07XXXXXXXXX"
              value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
            />

            <L className="mt-3">العنوان</L>
            <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="اختياري — مقر الورشة إذا أكو" />
          </section>

          <section className="card mt-3 p-4">
            <h2 className="mb-2 text-sm font-extrabold text-slate-800">دوامك</h2>
            <p className="mb-2 text-[11px] leading-relaxed text-slate-500">
              خارج دوامك ما توصلك طلبات. اكتب دوامك الحقيقي — نعرضه للناس كما هو.
            </p>
            <div className="flex gap-2">
              <Chip on={is24h} onClick={() => setIs24h(true)}>24 ساعة</Chip>
              <Chip on={!is24h} onClick={() => setIs24h(false)}>دوام محدّد</Chip>
            </div>
            {!is24h ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><L>من</L><input type="time" className="field" value={opens} onChange={(e) => setOpens(e.target.value)} /></div>
                <div><L>إلى</L><input type="time" className="field" value={closes} onChange={(e) => setCloses(e.target.value)} /></div>
              </div>
            ) : null}
          </section>

          <section className="card mt-3 p-4">
            <h2 className="mb-1 text-sm font-extrabold text-slate-800">وين تخدم وشنو تخدم؟</h2>
            <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
              اختار المدن اللي توصلها والخدمات اللي تقدر تنفذها بكل مدينة.
            </p>
            {CITY_NAMES.slice(0, 16).map((c) => {
              const set = cover[c] ?? new Set<string>();
              return (
                <details key={c} className="border-t border-slate-100 py-2 first:border-t-0">
                  <summary className="flex cursor-pointer items-center justify-between text-xs font-bold text-slate-700">
                    <span>{c}</span>
                    <span className={set.size ? 'text-brand-700' : 'text-slate-400'}>
                      {set.size ? `${set.size} خدمة` : 'ماكو'}
                    </span>
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {road.map((s) => (
                      <Chip key={s.slug} on={set.has(s.slug)} onClick={() => toggle(c, s.slug)} small>
                        {s.title}
                      </Chip>
                    ))}
                  </div>
                </details>
              );
            })}
          </section>

          {error ? <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p> : null}

          <button type="button" disabled={busy} onClick={() => void submit()} className="btn-primary mt-4 w-full">
            {busy ? <SpinnerIcon className="h-5 w-5" /> : null}
            أرسل طلب التسجيل
          </button>
        </>
      )}
    </main>
  );
}

// ═══ لوحةُ المزوّد ═════════════════════════════════════════════════════════

export function FixProviderScreen() {
  const [mine, setMine] = useState<Provider | null | 'none'>(null);
  const [queue, setQueue] = useState<FixOffer[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quoteFor, setQuoteFor] = useState<FixOffer | null>(null);

  const refresh = useCallback(async () => {
    const [p, q] = await Promise.all([loadMyProvider(), loadProviderQueue()]);
    setMine(p ?? 'none');
    setQueue(q);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  // الطلباتُ تصل بلا إشعارٍ بعد (المرحلةُ الأولى)، فالشاشةُ تسأل كلَّ ٢٠ ثانية
  // ما دامت مفتوحة. ولا تُدّعى «لحظيّة» في أيّ نصّ.
  useEffect(() => {
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  if (mine === null) {
    return <div className="flex min-h-[60vh] items-center justify-center"><SpinnerIcon className="h-7 w-7 text-brand" /></div>;
  }

  if (mine === 'none') {
    return (
      <main className="mx-auto max-w-md px-4 pb-10 pt-6 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">ماكو مزوّد على هذا الحساب</h1>
        <a href="/fix/join/" className="btn-primary mt-4 w-full">سجّل كمزوّد</a>
      </main>
    );
  }

  const p = mine;
  const offers = queue.filter((o) => o.offer_status === 'offered');
  const live = queue.filter(
    (o) => o.offer_status === 'accepted' &&
      ['accepted', 'en_route', 'arrived', 'in_progress', 'awaiting_extra', 'awaiting_parts'].includes(o.status)
  );
  const past = queue.filter((o) => ['completed', 'closed', 'resolved', 'cancelled'].includes(o.status));

  async function run(key: string, fn: () => Called) {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) return setError(e.message);
    await refresh();
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-4">
      <header className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">{p.name}</h1>
          <p className="text-[11.5px] text-slate-500">
            {PROVIDER_KIND[p.kind]} · {p.city} · {p.jobs_done} شغلة
            {p.rating_n ? ` · ${providerRating(p)} ★` : ''}
          </p>
        </div>
        <a href="/fix/" className="btn-ghost h-9 px-3 text-xs">القسم</a>
      </header>

      {p.status !== 'approved' ? (
        <div className="card border-amber-200 bg-amber-50 p-4">
          <p className="flex items-start gap-2 text-xs font-bold leading-relaxed text-amber-900">
            <AlertTriangleIcon className="mt-px h-4 w-4 shrink-0" />
            <span>
              حسابك {PROVIDER_STATUS[p.status]}. ما توصلك طلبات لحد ما تعتمدك
              الإدارة.
              {p.admin_note ? ` — ${p.admin_note}` : ''}
            </span>
          </p>
        </div>
      ) : (
        <section className="card p-3">
          <p className="mb-2 text-xs font-bold text-slate-700">حالتك هسّه</p>
          <div className="flex gap-2">
            {Object.entries(AVAILABILITY).map(([k, label]) => (
              <button
                key={k}
                type="button"
                disabled={busy === 'avail'}
                onClick={() => void run('avail', () => supabase.rpc('fix_set_availability', { p_state: k }))}
                className={`min-h-[44px] flex-1 rounded-xl border text-xs font-bold ${
                  p.availability === k
                    ? k === 'online'
                      ? 'border-brand bg-brand-50 text-brand-800'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {p.is_24h ? 'دوامك: 24 ساعة' : `دوامك: ${p.opens_at.slice(0, 5)} – ${p.closes_at.slice(0, 5)}`}
            {' — '}خارج الدوام ما توصلك طلبات حتى لو كنت «متوفّر».
          </p>
        </section>
      )}

      {error ? <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p> : null}

      {/* ── عروضٌ تنتظر جوابك ── */}
      {offers.length ? (
        <Group title={`طلبات جديدة (${offers.length})`}>
          {offers.map((o) => (
            <article key={o.offer_id} className="card border-brand-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-800">{o.service_title}</span>
                <span className="flex items-center gap-1 text-[11px] font-bold text-amber-800">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {left(o.expires_at)}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-slate-600">
                {o.city}
                {o.area_text ? ` · ${o.area_text}` : ''}
                {o.landmark ? ` · قرب ${o.landmark}` : ''}
              </p>
              {o.vehicle_text ? <p className="text-[11.5px] text-slate-500">{o.vehicle_text}</p> : null}
              {o.notes ? <p className="mt-1 text-[11.5px] text-slate-500">«{o.notes}»</p> : null}
              {o.injuries ? (
                <p className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-800">
                  فيه إصابات — تعامل بحذر
                </p>
              ) : null}
              <p className="mt-1 text-[10.5px] text-slate-400">
                الموقع الدقيق والرقم يبينون بعد ما تقبل
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void run(o.offer_id, () => supabase.rpc('fix_claim', { p_offer: o.offer_id }))}
                  className="btn-primary h-10 flex-1 text-xs"
                >
                  {busy === o.offer_id ? <SpinnerIcon className="h-4 w-4" /> : <CheckIcon className="h-4 w-4" />}
                  أقبل
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void run(o.offer_id, () => supabase.rpc('fix_decline', { p_offer: o.offer_id, p_reason: 'مشغول' }))}
                  className="btn-ghost h-10 flex-1 text-xs"
                >
                  <XIcon className="h-4 w-4" />
                  ما أقدر
                </button>
              </div>
            </article>
          ))}
        </Group>
      ) : null}

      {/* ── شغلٌ جارٍ ── */}
      {live.length ? (
        <Group title={`شغل جارٍ (${live.length})`}>
          {live.map((o) => (
            <article key={o.offer_id} className="card p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-800">{o.service_title}</span>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-1 text-[11.5px] text-slate-600">
                {o.human_ref} · {o.city}
                {o.area_text ? ` · ${o.area_text}` : ''}
              </p>
              {o.dropoff_text ? (
                <p className="text-[11.5px] text-slate-600">الإنزال: {o.dropoff_text}</p>
              ) : null}
              {o.instructions ? <p className="text-[11.5px] text-slate-500">«{o.instructions}»</p> : null}

              <div className="mt-2 flex gap-2">
                {o.contact_phone ? (
                  <a href={`tel:${o.contact_phone}`} className="btn-ghost h-9 flex-1 text-xs">
                    <PhoneIcon className="h-4 w-4" />
                    اتصل
                  </a>
                ) : null}
                {navLink(o.lat, o.lng) ? (
                  <a href={navLink(o.lat, o.lng) as string} target="_blank" rel="noopener noreferrer" className="btn-ghost h-9 flex-1 text-xs">
                    <NavigationIcon className="h-4 w-4" />
                    الطريق
                  </a>
                ) : null}
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {next(o.status).map((n) => (
                  <button
                    key={n.to}
                    type="button"
                    disabled={!!busy}
                    onClick={() => void run(o.offer_id + n.to, () => supabase.rpc('fix_advance', { p_request: o.request_id, p_to: n.to }))}
                    className="btn-primary h-9 flex-1 px-2 text-xs"
                  >
                    {n.label}
                  </button>
                ))}
                {['arrived', 'in_progress'].includes(o.status) ? (
                  <button type="button" onClick={() => setQuoteFor(o)} className="btn-ghost h-9 w-full text-xs">
                    دزّ عرض سعر
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </Group>
      ) : null}

      {!offers.length && !live.length && p.status === 'approved' ? (
        <p className="card mt-4 p-6 text-center text-xs text-slate-500">
          ماكو طلبات هسّه. خلّي حالتك «متوفّر» حتى توصلك.
        </p>
      ) : null}

      {past.length ? (
        <Group title="سابقة">
          {past.slice(0, 10).map((o) => (
            <div key={o.offer_id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0">
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-slate-700">{o.service_title}</span>
                <span className="block text-[11px] text-slate-400">{o.human_ref} · {ago(o.created_at)}</span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-slate-600">
                {o.total_iqd != null ? iqd(o.total_iqd) : '—'}
              </span>
            </div>
          ))}
        </Group>
      ) : null}

      <QuoteSheet offer={quoteFor} onClose={() => setQuoteFor(null)} onDone={refresh} />
    </main>
  );
}

/** عرضُ سعرٍ مفصَّل. والمجموعُ يحسبه الخادمُ لا هذه الشاشة. */
function QuoteSheet({
  offer, onClose, onDone,
}: { offer: FixOffer | null; onClose: () => void; onDone: () => Promise<void> }) {
  const [lines, setLines] = useState([{ label: '', amount: '' }]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (offer) { setLines([{ label: '', amount: '' }]); setNote(''); setError(null); }
  }, [offer]);

  if (!offer) return null;

  // نسخةٌ محلّيّةٌ بعد الحارس: `offer` خاصّيّةٌ قد تتبدّل، فلا يبقى
  // تضييقُ النوع داخل الإغلاق.
  const o = offer;
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

  async function send() {
    const clean = lines
      .filter((l) => l.label.trim() && /^\d+$/.test(l.amount))
      .map((l) => ({ label: l.label.trim(), amount_iqd: Number(l.amount) }));
    if (!clean.length) return setError('اكتب بند واحد على الأقل بمبلغ صحيح بالدينار');
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc('fix_quote_add', {
      p_request: o.request_id,
      p_breakdown: clean,
      p_note: note.trim() || null,
    });
    setBusy(false);
    if (e) return setError(e.message);
    await onDone();
    onClose();
  }

  return (
    <Sheet open onClose={() => !busy && onClose()} title="عرض سعر" hint={offer.human_ref}>
      <p className="mb-3 text-[11.5px] leading-relaxed text-slate-600">
        فصّل الكلفة بنود. الزبون يشوفها ويوافق قبل ما تشتغل — ما نقبل مبلغ
        واحد بلا تفصيل.
      </p>
      {lines.map((l, i) => (
        <div key={i} className="mb-2 flex gap-2">
          <input
            className="field flex-1"
            placeholder="البند — مثلاً أجرة السطحة"
            value={l.label}
            onChange={(e) => setLines(lines.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))}
          />
          <input
            className="field w-28"
            inputMode="numeric"
            dir="ltr"
            placeholder="25000"
            value={l.amount}
            onChange={(e) =>
              setLines(lines.map((x, n) => (n === i ? { ...x, amount: e.target.value.replace(/\D/g, '') } : x)))
            }
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => setLines([...lines, { label: '', amount: '' }])}
        className="min-h-[40px] text-xs font-semibold text-brand-700"
      >
        + بند ثاني
      </button>

      <input className="field mt-2" placeholder="ملاحظة للزبون (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />

      <p className="mt-3 flex justify-between text-sm font-extrabold text-slate-800">
        <span>المجموع</span>
        <span>{iqd(total)}</span>
      </p>

      {error ? <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p> : null}

      <button type="button" disabled={busy} onClick={() => void send()} className="btn-primary mt-3 w-full">
        {busy ? <SpinnerIcon className="h-5 w-5" /> : null}
        دزّه للزبون
      </button>
    </Sheet>
  );
}

/** نتيجةُ نداءٍ على Supabase. و`PromiseLike` لا `Promise`: باني
 *  PostgREST ينتظَر بـ`await` ولا يحمل `catch`/`finally`، فتوقيعُ
 *  `Promise` يردّه المدقّقُ وإن كان النداءُ صحيحاً. */
type Called = PromiseLike<{ error: { message: string } | null }>;

/** الخطوةُ التالية المسموحة — مرآةُ جدول الانتقالات في `fix_advance`. */
function next(status: string): { to: string; label: string }[] {
  if (status === 'accepted') return [{ to: 'en_route', label: 'انطلقت' }];
  if (status === 'en_route') return [{ to: 'arrived', label: 'وصلت' }];
  if (status === 'arrived') return [{ to: 'in_progress', label: 'بديت الشغل' }];
  if (status === 'in_progress') return [{ to: 'completed', label: 'خلصت' }];
  if (status === 'awaiting_parts') return [{ to: 'in_progress', label: 'رجعت للشغل' }];
  return [];
}

function left(iso: string): string {
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  return m > 0 ? `${m} دقيقة` : 'انتهت المهلة';
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-sm font-extrabold text-slate-800">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function L({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={`label ${className}`}>{children}</span>;
}

function Chip({
  on, onClick, children, small,
}: { on: boolean; onClick: () => void; children: React.ReactNode; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border font-bold ${small ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'} ${
        on ? 'border-brand bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-700'
      }`}
    >
      {children}
    </button>
  );
}
