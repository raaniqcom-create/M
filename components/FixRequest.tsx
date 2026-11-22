'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  ASKS, MODE_NOTE, STATE_TEXT, iqd, loadAvailability, loadPricing,
  loadServices, loadVehicles, vehicleLabel,
  type FixAvailability, type FixPricing, type FixService, type FixVehicle,
} from '@/lib/fix';
import { useFixConfig, FixAdminBar } from './FixGate';
import { FixAuth } from './FixAuth';
import { FixIcon } from './FixIcon';
import { Sheet } from './Sheet';
import {
  AlertTriangleIcon, CheckIcon, CrosshairIcon, MapPinIcon, SpinnerIcon, VehicleIcon,
} from './icons';

const MapPicker = dynamic(() => import('./MapPicker'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-xl bg-brand-50">
      <SpinnerIcon className="h-5 w-5 text-brand" />
    </div>
  ),
});

type Coords = { lat: number; lng: number } | null;

/** مفتاحُ منعِ التكرار: يُولَّد مرّةً لكلّ محاولة ويبقى عبر إعادة الضغط.
 *
 *  شبكةٌ عراقيّةٌ تتقطّع، وإصبعٌ يضغط مرّتين — والنتيجةُ طلبان وسطحتان
 *  (AC-20). فالمفتاحُ يُولَّد عند فتح الشاشة، والقاعدةُ ترفض الثاني بهدوء
 *  وتُرجع الأوّل. */
function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function FixRequest() {
  const cfg = useFixConfig();
  const router = useRouter();

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [services, setServices] = useState<FixService[] | null>(null);
  const [vehicles, setVehicles] = useState<FixVehicle[]>([]);
  const [avail, setAvail] = useState<Map<string, FixAvailability>>(new Map());
  const [price, setPrice] = useState<FixPricing | null>(null);

  const [slug, setSlug] = useState('');
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState<Coords>(null);
  const [precision, setPrecision] = useState<'gps' | 'pin' | 'none'>('none');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [quickCar, setQuickCar] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [injuries, setInjuries] = useState(false);

  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idem] = useState(newKey);

  // ── المدخلاتُ من الرابط: البطاقةُ في الرئيسية تحمل الخدمةَ والمدينة ──
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setSlug(q.get('s') ?? '');
    const c = q.get('c') ?? '';
    setCity(c || (() => { try { return localStorage.getItem('fix.city') ?? ''; } catch { return ''; } })());
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: sess }, s] = await Promise.all([supabase.auth.getSession(), loadServices()]);
      if (!alive) return;
      setServices(s);
      setSignedIn(!!sess.session);
      if (sess.session) loadVehicles().then((v) => alive && setVehicles(v));
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (city) loadAvailability(city).then((m) => alive && setAvail(m));
    return () => { alive = false; };
  }, [city]);

  useEffect(() => {
    let alive = true;
    if (slug && city) loadPricing(slug, city).then((p) => alive && setPrice(p));
    else setPrice(null);
    return () => { alive = false; };
  }, [slug, city]);

  const service = useMemo(() => (services ?? []).find((s) => s.slug === slug) ?? null, [services, slug]);
  const road = useMemo(() => (services ?? []).filter((s) => s.category === 'road'), [services]);
  const state = avail.get(slug)?.state ?? 'none';
  const needsDropoff = ['tow_city', 'tow_intercity', 'accident_tow'].includes(slug);
  const defaultCar = vehicles.find((v) => v.is_default) ?? vehicles[0];

  useEffect(() => {
    if (!vehicleId && defaultCar) setVehicleId(defaultCar.id);
  }, [defaultCar, vehicleId]);

  function locate() {
    if (!navigator.geolocation) return setError('جهازك ما يدعم تحديد الموقع — ثبّت الدبوس بيدك');
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setPrecision('gps');
        setLocating(false);
      },
      () => {
        setLocating(false);
        // AC-04: رفضُ الإذن لا يوقف الطلب — البابُ الثاني مفتوحٌ دائماً.
        setError('ما قدرنا نجيب موقعك. ثبّت الدبوس على الخريطة أو اكتب العنوان.');
        setShowMap(true);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  /** ما ينقص قبل الإرسال — تُعرض كلُّها دفعةً لا واحدةً واحدة. */
  const missing = useMemo(() => {
    const m: string[] = [];
    if (!slug) m.push('اختار الخدمة');
    if (!city) m.push('حدّد المدينة');
    if (!coords && !area.trim()) m.push('حدّد مكانك أو اكتب العنوان');
    if (needsDropoff && !dropoff.trim()) m.push('وين ننزّل السيارة');
    if (!vehicleId && !quickCar.trim()) m.push('اختار سيارتك');
    return m;
  }, [slug, city, coords, area, needsDropoff, dropoff, vehicleId, quickCar]);

  async function send() {
    setBusy(true);
    setError(null);
    const chosen = vehicles.find((v) => v.id === vehicleId);
    const { data, error: e } = await supabase.rpc('fix_create', {
      p: {
        service: slug,
        city,
        area_text: area.trim() || null,
        landmark: landmark.trim() || null,
        instructions: instructions.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        loc_precision: coords ? precision : 'none',
        dropoff_text: dropoff.trim() || null,
        vehicle_id: vehicleId || null,
        vehicle_text: chosen ? vehicleLabel(chosen) : quickCar.trim() || null,
        answers,
        notes: notes.trim() || null,
        injuries,
        idem,
      },
    });
    if (e) {
      setBusy(false);
      setReview(false);
      return setError(e.message);
    }
    const id = Array.isArray(data) ? data[0]?.id : null;
    router.replace(id ? `/fix/mine/?r=${id}` : '/fix/mine/');
  }

  if (signedIn === null || services === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-32 pt-4">
      <FixAdminBar />

      <header className="mb-4 flex items-center gap-2">
        <a href="/fix/" className="btn-ghost h-9 px-3 text-xs">رجوع</a>
        <h1 className="text-lg font-extrabold text-slate-900">اطلب مساعدة</h1>
      </header>

      {/* ── ١ · الخدمة ── */}
      <Block n="1" title="شنو تحتاج؟">
        <div className="grid grid-cols-3 gap-2">
          {road.map((s) => {
            const on = s.slug === slug;
            return (
              <button
                key={s.slug}
                type="button"
                onClick={() => setSlug(s.slug)}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center ${
                  on ? 'border-brand bg-brand-50' : 'border-slate-200 bg-white'
                }`}
              >
                <FixIcon name={s.icon} className={`h-5 w-5 ${on ? 'text-brand' : 'text-slate-400'}`} />
                <span className={`text-[11px] font-bold leading-tight ${on ? 'text-brand-800' : 'text-slate-700'}`}>
                  {s.title}
                </span>
              </button>
            );
          })}
        </div>
        {service ? (
          <p className="mt-2 text-[11.5px] text-slate-500">
            {service.hint ? `${service.hint} · ` : ''}
            {MODE_NOTE[service.mode]}
          </p>
        ) : null}
      </Block>

      {/* ── التغطية: الحقيقةُ قبل أن يملأ الاستمارة ── */}
      {slug && city ? (
        state === 'none' ? (
          <div className="card mt-3 border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-extrabold text-slate-800">
              هالخدمة مو متوفرة بمنطقتك حالياً
            </h3>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
              ماكو مزوّد معتمد لـ«{service?.title}» بـ{city} لهسّه. ما نقبل طلب
              ما نكدر ننفّذه.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="/fix/" className="btn-ghost h-9 px-3 text-xs">جرّب خدمة ثانية</a>
              {cfg.supportPhone ? (
                <a href={`tel:${cfg.supportPhone}`} className="btn-primary h-9 px-3 text-xs">
                  احچي ويّا الدعم
                </a>
              ) : null}
            </div>
          </div>
        ) : (
          <p
            className={`mt-3 rounded-xl px-3 py-2 text-[11.5px] font-semibold ${
              state === 'now' ? 'bg-brand-50 text-brand-800' : 'bg-amber-50 text-amber-900'
            }`}
          >
            {state === 'now'
              ? `${STATE_TEXT.now} بـ${city}`
              : `المزوّدين بـ${city} خارج دوامهم هسّه — نسجّل طلبك ونتابعه وياهم`}
          </p>
        )
      ) : null}

      {state !== 'none' && slug ? (
        <>
          {/* ── ٢ · المكان ── */}
          <Block n="2" title="وين واقف هسه؟">
            <div className="flex gap-2">
              <button type="button" onClick={locate} disabled={locating} className="btn-ghost flex-1 text-xs">
                {locating ? <SpinnerIcon className="h-4 w-4" /> : <CrosshairIcon className="h-4 w-4" />}
                موقعي الحالي
              </button>
              <button type="button" onClick={() => setShowMap((v) => !v)} className="btn-ghost flex-1 text-xs">
                <MapPinIcon className="h-4 w-4" />
                {showMap ? 'إخفاء الخريطة' : 'ثبّت على الخريطة'}
              </button>
            </div>

            {coords ? (
              <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-700">
                <CheckIcon className="h-4 w-4" />
                {precision === 'gps' ? 'أخذنا موقعك من الجهاز' : 'ثبّتت الدبوس'}
              </p>
            ) : null}

            {showMap ? (
              <div className="mt-2 overflow-hidden rounded-xl">
                <MapPicker
                  coords={coords}
                  onPick={(c) => {
                    setCoords(c);
                    setPrecision('pin');
                  }}
                />
              </div>
            ) : null}

            <label className="label mt-3" htmlFor="fix-area">المنطقة أو العنوان</label>
            <input
              id="fix-area"
              className="field"
              placeholder="مثلاً: حي الضباط، قرب الجسر"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />

            <label className="label mt-3" htmlFor="fix-mark">أقرب معلم</label>
            <input
              id="fix-mark"
              className="field"
              placeholder="محطة وقود، سيطرة، مدرسة…"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
            />

            {needsDropoff ? (
              <>
                <label className="label mt-3" htmlFor="fix-drop">وين ننزّل السيارة؟</label>
                <input
                  id="fix-drop"
                  className="field"
                  placeholder="كراج، ورشة، أو بيتك"
                  value={dropoff}
                  onChange={(e) => setDropoff(e.target.value)}
                />
              </>
            ) : null}

            <label className="label mt-3" htmlFor="fix-how">تعليمات الوصول</label>
            <input
              id="fix-how"
              className="field"
              placeholder="اختياري — مثلاً: الشارع مسدود من جهة الجسر"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Block>

          {/* ── ٣ · السيارة ── */}
          <Block n="3" title="اختار سيارتك">
            {vehicles.length ? (
              <div className="flex flex-wrap gap-2">
                {vehicles.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => { setVehicleId(v.id); setQuickCar(''); }}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                      vehicleId === v.id
                        ? 'border-brand bg-brand-50 text-brand-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <VehicleIcon className="h-4 w-4" />
                    {vehicleLabel(v)}
                  </button>
                ))}
              </div>
            ) : null}
            <label className="label mt-3" htmlFor="fix-car">
              {vehicles.length ? 'أو اكتبها بسرعة' : 'سيارتك'}
            </label>
            <input
              id="fix-car"
              className="field"
              placeholder="مثلاً: كيا سيراتو 2014 — أو اكتب «ما أعرف»"
              value={quickCar}
              onChange={(e) => { setQuickCar(e.target.value); if (e.target.value) setVehicleId(''); }}
            />
            {signedIn ? (
              <a href="/fix/cars/" className="mt-2 block text-[11px] font-semibold text-brand-700">
                احفظ سياراتك حتى ما تكتبها كل مرة
              </a>
            ) : null}
          </Block>

          {/* ── ٤ · العطل ── */}
          <Block n="4" title="شنو صار بالسيارة؟">
            {(service?.asks ?? [])
              .filter((k) => k !== 'dropoff' && ASKS[k])
              .map((k) => {
                const ask = ASKS[k];
                return (
                  <div key={k} className="mb-3">
                    <span className="label">{ask.label}</span>
                    {ask.kind === 'yesno' ? (
                      <div className="flex gap-2">
                        {[['yes', 'إي'], ['no', 'لا']].map(([val, txt]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setAnswers((a) => ({ ...a, [k]: val }));
                              if (k === 'injuries') setInjuries(val === 'yes');
                            }}
                            className={`min-h-[44px] flex-1 rounded-xl border text-sm font-bold ${
                              answers[k] === val
                                ? 'border-brand bg-brand-50 text-brand-800'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {txt}
                          </button>
                        ))}
                      </div>
                    ) : ask.kind === 'choice' ? (
                      <div className="flex flex-wrap gap-2">
                        {(ask.choices ?? []).map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setAnswers((a) => ({ ...a, [k]: c.value }))}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                              answers[k] === c.value
                                ? 'border-brand bg-brand-50 text-brand-800'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <input
                        className="field"
                        placeholder={ask.hint ?? ''}
                        value={answers[k] ?? ''}
                        onChange={(e) => setAnswers((a) => ({ ...a, [k]: e.target.value }))}
                      />
                    )}
                  </div>
                );
              })}

            {/* AC-22: إصاباتٌ ⇒ الطوارئُ أوّلاً، والتطبيقُ ليس جهةَ إنقاذ. */}
            {injuries ? (
              <div className="mb-3 rounded-xl bg-rose-50 p-3">
                <p className="flex items-start gap-2 text-[11.5px] font-bold leading-relaxed text-rose-900">
                  <AlertTriangleIcon className="mt-px h-4 w-4 shrink-0" />
                  <span>
                    إذا أكو إصابات، اتصل بالإسعاف (122) أو الشرطة (104) أول.
                    المحطة التقنية تنقل السيارة — ما تقدم إسعاف.
                  </span>
                </p>
              </div>
            ) : null}

            <label className="label" htmlFor="fix-notes">ملاحظات</label>
            <textarea
              id="fix-notes"
              className="field min-h-[80px] py-2"
              placeholder="أي شي يفيد الفني يعرفه"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Block>

          {/* ── ٥ · الكلفة: ما نعرفه فقط ── */}
          <Block n="5" title="الكلفة">
            {price ? (
              <dl className="space-y-1.5 text-xs text-slate-700">
                {price.base_iqd != null ? <Row k="أجرة البدء" v={iqd(price.base_iqd)} /> : null}
                {price.per_km_iqd != null ? <Row k="كل كيلومتر" v={iqd(price.per_km_iqd)} /> : null}
                {price.callout_iqd != null ? <Row k="أجرة الكشف" v={iqd(price.callout_iqd)} /> : null}
                {price.night_iqd != null ? <Row k="إضافة ليلية" v={iqd(price.night_iqd)} /> : null}
                {price.note ? <p className="pt-1 text-[11px] text-slate-500">{price.note}</p> : null}
              </dl>
            ) : (
              <p className="rounded-xl bg-slate-50 px-3 py-3 text-[11.5px] leading-relaxed text-slate-600">
                الأجرة تنحسب بعد ما يشوف الفني الحالة. راح يدزّلك عرض سعر مفصّل،
                وما ينفّذ شي إلا بعد ما توافق عليه.
              </p>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              الدفع نقداً عند الفني. أي كلفة زيادة تحتاج موافقتك من التطبيق.
            </p>
          </Block>

          {/* ── ٦ · الحساب ── */}
          {!signedIn ? (
            <div className="mt-4">
              <FixAuth onDone={() => { setSignedIn(true); void loadVehicles().then(setVehicles); }} />
            </div>
          ) : null}
        </>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p>
      ) : null}

      {/* ── الزرُّ ثابتٌ أسفلَ الشاشة: الطلبُ في عطلٍ على الطريق لا يُمرَّر ── */}
      {state !== 'none' && slug && signedIn ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto max-w-md">
            {missing.length ? (
              <p className="mb-2 text-center text-[11px] font-semibold text-amber-800">
                ناقص: {missing.join('، ')}
              </p>
            ) : null}
            <button
              type="button"
              disabled={!!missing.length}
              onClick={() => setReview(true)}
              className="btn-primary w-full py-3.5 text-base"
            >
              راجع وأرسل
            </button>
          </div>
        </div>
      ) : null}

      {/* ── المراجعةُ والتأكيدُ الصريح (بند ٦.٤ خطوة ٧) ── */}
      <Sheet open={review} onClose={() => !busy && setReview(false)} title="راجع طلبك">
        <dl className="space-y-2 text-xs">
          <Row k="الخدمة" v={service?.title ?? ''} />
          <Row k="المدينة" v={city} />
          <Row k="المكان" v={area || (coords ? 'دبوس على الخريطة' : '—')} />
          {needsDropoff ? <Row k="مكان الإنزال" v={dropoff} /> : null}
          <Row
            k="السيارة"
            v={vehicles.find((v) => v.id === vehicleId) ? vehicleLabel(vehicles.find((v) => v.id === vehicleId)) : quickCar}
          />
          <Row k="الكلفة" v={price?.base_iqd != null ? `تبدأ من ${iqd(price.base_iqd)}` : 'بعد الكشف — بعرض سعر توافق عليه'} />
          <Row k="الدفع" v="نقداً عند الفني" />
        </dl>
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
          بإرسالك الطلب توافق على أن المحطة التقنية توصّلك بمزوّد معتمد، وأن
          الاتفاق على التنفيذ والسعر يتم بعرض سعر تشوفه قبل ما توافق.
        </p>
        <button type="button" disabled={busy} onClick={() => void send()} className="btn-primary mt-4 w-full">
          {busy ? <SpinnerIcon className="h-5 w-5" /> : null}
          {busy ? 'نرسل…' : 'أرسل الطلب'}
        </button>
      </Sheet>
    </main>
  );
}

function Block({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="card mt-4 p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-800">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ k, v }: { k: string; v: string | undefined }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{k}</dt>
      <dd className="text-left font-semibold text-slate-800">{v || '—'}</dd>
    </div>
  );
}


