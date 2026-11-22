'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  STATE_TEXT, STATE_TONE, STATUS_TEXT, STATUS_TONE, TONE_CLASS,
  ago, isOpen, loadAvailability, loadMyRequests, loadServices, loadVehicles,
  type FixAvailability, type FixRequest, type FixService, type FixVehicle,
} from '@/lib/fix';
import { useFixConfig, FixAdminBar } from './FixGate';
import { FixIcon } from './FixIcon';
import { Sheet } from './Sheet';
import { ChevronLeftIcon, MapPinIcon, PlusIcon, SpinnerIcon, VehicleIcon } from './icons';

const CITY_KEY = 'fix.city';
const SEEN_KEY = 'fix.seen';

/** ثلاثُ شاشاتٍ تُقرأ مرّةً وتُتخطّى (بند ٦.٢، AC-03).
 *
 *  ولا وعدَ فيها: لا «٢٤/٧» ولا «يوصلك خلال ١٥ دقيقة» — المناوبةُ ليست
 *  مغطّاةً بعد، ووعدٌ لا يُوفى أسوأُ من صمت. */
const INTRO = [
  {
    title: 'عونك بالطريق',
    body: 'سيارتك عطلت؟ نوصّل إلك أقرب مساعدة متوفرة بمنطقتك.',
    icon: 'tow',
  },
  {
    title: 'من السطحة للورشة',
    body: 'بنچر، بطارية، كهرباء، ميكانيك… اختار الخدمة وتابع طلبك من الموبايل.',
    icon: 'wrench',
  },
  {
    title: 'السعر واضح من البداية',
    body: 'تعرف الكلفة قبل ما توافق، وتتابع شغلك خطوة بخطوة.',
    icon: 'scan',
  },
];

function Intro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = INTRO[i];
  const last = i === INTRO.length - 1;

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col px-5 pb-8 pt-6">
      <button
        type="button"
        onClick={onDone}
        className="self-start min-h-[44px] px-1 text-sm font-semibold text-slate-500"
      >
        تخطّي
      </button>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="rounded-3xl bg-brand-50 p-7 text-brand">
          <FixIcon name={step.icon} className="h-16 w-16" />
        </div>
        <h1 className="mt-7 text-2xl font-extrabold text-slate-900">{step.title}</h1>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-600">{step.body}</p>
      </div>

      <div className="mb-5 flex justify-center gap-1.5" aria-hidden="true">
        {INTRO.map((_, n) => (
          <span
            key={n}
            className={`h-1.5 rounded-full transition-all ${n === i ? 'w-6 bg-brand' : 'w-1.5 bg-brand-100'}`}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => (last ? onDone() : setI(i + 1))}
        className="btn-primary w-full"
      >
        {last ? 'ابدأ هسّه' : 'التالي'}
      </button>
    </main>
  );
}

export function FixHome() {
  const cfg = useFixConfig();
  const [intro, setIntro] = useState<boolean | null>(null);
  const [city, setCity] = useState('');
  const [picking, setPicking] = useState(false);
  const [services, setServices] = useState<FixService[] | null>(null);
  const [avail, setAvail] = useState<Map<string, FixAvailability>>(new Map());
  const [vehicles, setVehicles] = useState<FixVehicle[]>([]);
  const [requests, setRequests] = useState<FixRequest[]>([]);

  // المدنُ المفتوحةُ من الإدارة. فارغةٌ = لم تُفتح مدينةٌ بعد، ولا تُخترع
  // قائمةٌ من `ANBAR_CITIES`: وجودُ المدينة في الخريطة ليس تغطيةً.
  const cities = cfg.cities;

  useEffect(() => {
    try {
      setIntro(localStorage.getItem(SEEN_KEY) !== '1');
      const saved = localStorage.getItem(CITY_KEY) ?? '';
      setCity(cities.includes(saved) ? saved : (cities[0] ?? ''));
    } catch {
      setIntro(true);
      setCity(cities[0] ?? '');
    }
  }, [cities]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [s, v, r] = await Promise.all([loadServices(), loadVehicles(), loadMyRequests()]);
      if (!alive) return;
      setServices(s);
      setVehicles(v);
      setRequests(r);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!city) return;
    loadAvailability(city).then((m) => alive && setAvail(m));
    return () => {
      alive = false;
    };
  }, [city]);

  const pick = useCallback((c: string) => {
    setCity(c);
    setPicking(false);
    try {
      localStorage.setItem(CITY_KEY, c);
    } catch {
      /* متصفّحٌ يمنع التخزين — الاختيارُ يبقى لهذه الجلسة وحدَها */
    }
  }, []);

  const road = useMemo(() => (services ?? []).filter((s) => s.category === 'road'), [services]);
  const shop = useMemo(() => (services ?? []).filter((s) => s.category === 'workshop'), [services]);
  const live = requests.filter((r) => isOpen(r.status));

  if (intro === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }

  if (intro) {
    return (
      <Intro
        onDone={() => {
          try {
            localStorage.setItem(SEEN_KEY, '1');
          } catch {
            /* لا بأس — تُعرض مرّةً أخرى، ولا تمنع شيئاً */
          }
          setIntro(false);
        }}
      />
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-4">
      <FixAdminBar />

      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">الصيانة التقنية</h1>
          <p className="text-[11.5px] text-slate-500">فزعة طريق وورش — الأنبار</p>
        </div>
        <a href="/" className="btn-ghost h-9 px-3 text-xs">
          المحطات
        </a>
      </header>

      {/* ── لا مدينةَ مفتوحة: الحقيقةُ صريحةً بدل شبكةِ خدماتٍ لا تعمل ── */}
      {!cities.length ? (
        <section className="card mt-5 p-5 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-slate-100 p-4 text-slate-400">
            <MapPinIcon className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-base font-extrabold text-slate-800">
            بعدنا ما فتحنا أي مدينة
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            نجمع مزوّدين موثوقين بالأنبار أول. أول ما تنفتح مدينتك راح توصلك
            رسالة بالتطبيق.
          </p>
        </section>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="mt-4 flex w-full items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-right"
          >
            <MapPinIcon className="h-4 w-4 shrink-0 text-brand" />
            <span className="text-sm font-bold text-brand-800">{city || 'اختار مدينتك'}</span>
            <span className="mr-auto text-[11px] font-semibold text-brand-700">تغيير</span>
          </button>

          {/* ── الطلبُ الشغّال أوّلَ ما تقع عليه العين ── */}
          {live.length > 0 && (
            <a
              href={`/fix/mine/?r=${live[0].id}`}
              className="mt-3 flex items-center gap-3 rounded-2xl border border-brand-100 bg-white p-3 shadow-soft"
            >
              <span className="rounded-xl bg-brand-50 p-2 text-brand">
                <FixIcon name="tow" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">
                  {STATUS_TEXT[live[0].status]}
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  {live[0].service_title} · {live[0].human_ref} · {ago(live[0].created_at)}
                </span>
              </span>
              <ChevronLeftIcon className="h-4 w-4 shrink-0 text-slate-400" />
            </a>
          )}

          <a href="/fix/request/" className="btn-primary mt-3 w-full py-4 text-base">
            اطلب مساعدة
          </a>
          <p className="mt-1.5 text-center text-[11px] text-slate-500">
            سطحة، بنچر، بطارية، نفاد بانزين وأكثر
          </p>

          <Section title="فزعة الطريق">
            <Grid services={road} avail={avail} city={city} />
          </Section>

          {cfg.flags.fix_workshop_enabled ? (
            <Section title="ورش وصيانة">
              <Grid services={shop} avail={avail} city={city} />
            </Section>
          ) : (
            <Section title="ورش وصيانة">
              <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
                حجز الورش بعده قيد التجهيز — نفتحه أول ما تجهز ورش معتمدة.
              </p>
            </Section>
          )}
        </>
      )}

      {/* ── سيارتي ── */}
      <Section title="سياراتي">
        {vehicles.length ? (
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {vehicles.map((v) => (
              <a
                key={v.id}
                href="/fix/cars/"
                className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <VehicleIcon className="h-4 w-4 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">
                  {v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'سيارتي'}
                </span>
              </a>
            ))}
            <a
              href="/fix/cars/"
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-brand-200 px-3 py-2 text-xs font-bold text-brand-700"
            >
              <PlusIcon className="h-4 w-4" />
              أضف سيارة
            </a>
          </div>
        ) : (
          <a href="/fix/cars/" className="btn-ghost w-full">
            أضف سيارتك — يختصر عليك وقت الطلب
          </a>
        )}
      </Section>

      {/* ── طلباتي ── */}
      <Section title="طلباتي">
        {requests.length ? (
          <a href="/fix/mine/" className="btn-ghost w-full">
            عندك {requests.length} طلب — شوفهن
          </a>
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
            بعد ما عندك طلبات صيانة
          </p>
        )}
      </Section>

      {cfg.supportPhone ? (
        <a
          href={`tel:${cfg.supportPhone}`}
          className="mt-5 block text-center text-xs font-semibold text-brand-700"
        >
          تحتاج مساعدة؟ احچي ويّانا — {cfg.supportPhone}
        </a>
      ) : null}

      <Sheet open={picking} onClose={() => setPicking(false)} title="اختار مدينتك">
        <div className="grid grid-cols-2 gap-2">
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => pick(c)}
              className={`min-h-[44px] rounded-xl border px-3 text-sm font-bold ${
                c === city
                  ? 'border-brand bg-brand-50 text-brand-800'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2.5 text-sm font-extrabold text-slate-800">{title}</h2>
      {children}
    </section>
  );
}

/** شبكةُ الخدمات. وكلُّ بطاقةٍ تحمل حالتَها الحقيقيّة — لا بطاقةَ صامتة. */
function Grid({
  services,
  avail,
  city,
}: {
  services: FixService[];
  avail: Map<string, FixAvailability>;
  city: string;
}) {
  if (!services.length) {
    return (
      <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
        ماكو خدمات مفعّلة بهذا القسم
      </p>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2">
      {services.map((s) => {
        const a = avail.get(s.slug);
        const state = a?.state ?? 'none';
        const dead = state === 'none';
        return (
          // وبطاقةُ «ماكو مزوّد» تبقى قابلةً للفتح عمداً: الشاشةُ التالية
          // تقول له لماذا، وتعرض البدائل (بند ٦.٤) — لا بابٌ مسدودٌ صامت.
          <a
            key={s.slug}
            href={`/fix/request/?s=${s.slug}&c=${encodeURIComponent(city)}`}
            className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center ${
              dead ? 'border-slate-200 bg-slate-50' : 'border-brand-100 bg-white shadow-soft'
            }`}
          >
            <span className={`rounded-xl p-2 ${dead ? 'bg-slate-100 text-slate-400' : 'bg-brand-50 text-brand'}`}>
              <FixIcon name={s.icon} className="h-6 w-6" />
            </span>
            <span className={`text-[11.5px] font-bold leading-tight ${dead ? 'text-slate-500' : 'text-slate-800'}`}>
              {s.title}
            </span>
            <span
              className={`rounded-full border px-1.5 py-px text-[9.5px] font-semibold leading-tight ${STATE_TONE[state]}`}
            >
              {state === 'now' ? STATE_TEXT.now : state === 'offshift' ? 'بالحجز' : 'ماكو مزوّد'}
            </span>
          </a>
        );
      })}
    </div>
  );
}

/** شارةُ حالةٍ تُستعمل في «طلباتي» وفي لوحة المزوّد. */
export function StatusBadge({ status }: { status: FixRequest['status'] }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ring-1 ${TONE_CLASS[STATUS_TONE[status]]}`}
    >
      {STATUS_TEXT[status]}
    </span>
  );
}


