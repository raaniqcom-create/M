'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  STATUS_TEXT, TABS, TIMELINE, ago, baghdadTime, iqd, isOpen, loadEvents,
  loadMyRequests, loadQuotes, navLink, timelineIndex,
  type FixEvent, type FixQuote, type FixRequest,
} from '@/lib/fix';
import { FixAuth } from './FixAuth';
import { StatusBadge } from './FixHome';
import { FixIcon } from './FixIcon';
import { Sheet } from './Sheet';
import {
  CheckIcon, ChevronLeftIcon, ListIcon, NavigationIcon, PhoneIcon, SpinnerIcon, StarIcon,
} from './icons';

/** «طلباتي» — القائمةُ والتتبّع في صفحةٍ واحدة.
 *
 *  ── ولماذا `?r=` لا `/fix/[id]` ────────────────────────────────────────
 *
 *  المشروعُ تصديرٌ ساكن (`output: 'export'`) و`dynamicParams = false`: كلُّ
 *  مسارٍ متغيّرٍ يحتاج `generateStaticParams` وقتَ البناء. وصفحاتُ المحطات
 *  تستطيع ذلك لأنّها معروفةٌ مسبقاً، وطلبُ مواطنٍ لا يُعرف. فالمعرّفُ في
 *  المَعلمة — وهو ما يفعله `/wash/booking` بعينه.
 */
export function FixMine() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [rows, setRows] = useState<FixRequest[] | null>(null);
  const [tab, setTab] = useState('all');
  const [open, setOpen] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const r = await loadMyRequests();
    setRows(r);
    return r;
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(!!data.session);
      if (data.session) await refresh();
      else setRows([]);
      const q = new URLSearchParams(window.location.search);
      if (q.get('r')) setOpen(q.get('r'));
    })();
    return () => { alive = false; };
  }, [refresh]);

  // طلبٌ شغّالٌ يتبدّل عند المزوّد لا عندنا — فتُعاد القراءةُ كلَّ نصف دقيقة
  // ما دامت الشاشةُ مفتوحةً وفيها طلبٌ حيّ. ولا شيءَ يُحدَّث إن كان الكلُّ مغلقاً.
  useEffect(() => {
    if (!rows?.some((r) => isOpen(r.status))) return;
    const t = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(t);
  }, [rows, refresh]);

  if (signedIn === null || rows === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-md px-4 pb-10 pt-4">
        <Head />
        <FixAuth note="سجّل حتى تشوف طلباتك وتتابعها." onDone={() => { setSignedIn(true); void refresh(); }} />
      </main>
    );
  }

  const match = TABS.find((t) => t.key === tab) ?? TABS[0];
  const shown = rows.filter((r) => match.match(r.status));
  const current = open ? rows.find((r) => r.id === open) ?? null : null;

  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-4">
      <Head />

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => {
          const n = rows.filter((r) => t.match(r.status)).length;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                tab === t.key ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {t.label}
              {n ? <span className="mr-1 opacity-70">{n}</span> : null}
            </button>
          );
        })}
      </div>

      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setOpen(r.id)}
                className="card flex w-full items-center gap-3 p-3 text-right"
              >
                <span className="rounded-xl bg-brand-50 p-2 text-brand">
                  <FixIcon name={iconFor(r.service)} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-slate-800">{r.service_title}</span>
                    <StatusBadge status={r.status} />
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    {r.human_ref} · {r.city} · {ago(r.created_at)}
                    {r.total_iqd != null ? ` · ${iqd(r.total_iqd)}` : ''}
                  </span>
                </span>
                <ChevronLeftIcon className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card p-6 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-slate-100 p-4 text-slate-400">
            <ListIcon className="h-8 w-8" />
          </div>
          <p className="mt-3 text-sm font-bold text-slate-700">بعد ما عندك طلبات صيانة</p>
          <a href="/fix/" className="btn-primary mt-4 w-full">تصفّح الخدمات</a>
        </div>
      )}

      <Detail
        request={current}
        onClose={() => {
          setOpen(null);
          // الرابطُ يُنظَّف كي لا تُفتح الورقةُ ثانيةً عند الرجوع.
          window.history.replaceState(null, '', '/fix/mine/');
        }}
        onChanged={refresh}
      />
    </main>
  );
}

function iconFor(slug: string): string {
  if (slug.startsWith('tow') || slug === 'accident_tow') return 'tow';
  if (slug.startsWith('battery')) return 'battery';
  if (slug === 'tire') return 'tire';
  if (slug === 'fuel_delivery') return 'fuel';
  if (slug === 'lockout') return 'key';
  if (slug.includes('electric')) return 'spark';
  return 'wrench';
}

function Detail({
  request, onClose, onChanged,
}: {
  request: FixRequest | null;
  onClose: () => void;
  onChanged: () => Promise<FixRequest[]>;
}) {
  const [quotes, setQuotes] = useState<FixQuote[]>([]);
  const [events, setEvents] = useState<FixEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState(0);

  const id = request?.id ?? null;
  useEffect(() => {
    if (!id) return;
    void Promise.all([loadQuotes(id), loadEvents(id)]).then(([q, e]) => {
      setQuotes(q);
      setEvents(e);
    });
  }, [id, request?.status]);

  if (!request) return null;

  const r = request;
  const pending = quotes.find((q) => q.status === 'pending');
  const step = timelineIndex(r.status);
  const dead = ['cancelled', 'unavailable'].includes(r.status);

  async function act(fn: () => Called) {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) return setError(e.message);
    await onChanged();
  }

  return (
    <Sheet open onClose={() => !busy && onClose()} title={r.service_title} hint={r.human_ref}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <StatusBadge status={r.status} />
        <span className="text-[11px] text-slate-500">{baghdadTime(r.created_at)}</span>
      </div>

      {/* ── الخطُّ الزمنيّ ── */}
      {!dead ? (
        <ol className="mb-4 space-y-0">
          {TIMELINE.map((t, i) => {
            const done = i < step;
            const now = i === step;
            return (
              <li key={t.key} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      done ? 'bg-brand text-white' : now ? 'bg-brand-100 text-brand-800 ring-2 ring-brand' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {done ? <CheckIcon className="h-3 w-3" /> : i + 1}
                  </span>
                  {i < TIMELINE.length - 1 ? (
                    <span className={`w-px flex-1 ${done ? 'bg-brand' : 'bg-slate-200'}`} />
                  ) : null}
                </span>
                <span className={`pb-3 text-xs ${now ? 'font-bold text-slate-800' : done ? 'text-slate-600' : 'text-slate-400'}`}>
                  {t.label}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mb-4 rounded-xl bg-rose-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-rose-900">
          {STATUS_TEXT[r.status]}
          {r.cancel_reason ? ` — ${r.cancel_reason}` : ''}
        </p>
      )}

      {/* ── المزوّد ── */}
      {r.provider_name ? (
        <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50 p-3">
          <p className="text-xs font-extrabold text-brand-900">{r.provider_name}</p>
          {r.provider_rating ? (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-brand-700">
              <StarIcon className="h-3 w-3" />
              {r.provider_rating}
            </p>
          ) : null}
          {r.provider_phone ? (
            <a href={`tel:${r.provider_phone}`} className="btn-primary mt-2 h-9 w-full text-xs">
              <PhoneIcon className="h-4 w-4" />
              اتصل بالفني
            </a>
          ) : null}
        </div>
      ) : null}

      {/* ── عرضُ السعر المعلّق: الموافقةُ صريحةٌ أو لا شيء ── */}
      {pending ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-extrabold text-amber-900">
            الفني دزّلك عرض سعر — راجعه قبل ما توافق
          </p>
          <dl className="mt-2 space-y-1 text-[11.5px] text-amber-900">
            {pending.breakdown.map((b, i) => (
              <div key={i} className="flex justify-between gap-3">
                <dt>{b.label}</dt>
                <dd className="font-semibold">{iqd(b.amount_iqd)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-amber-200 pt-1 font-extrabold">
              <dt>المجموع</dt>
              <dd>{iqd(pending.total_iqd)}</dd>
            </div>
          </dl>
          {pending.note ? <p className="mt-1.5 text-[11px] text-amber-800">{pending.note}</p> : null}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => supabase.rpc('fix_quote_answer', { p_quote: pending.id, p_approve: true }))}
              className="btn-primary h-9 flex-1 text-xs"
            >
              أوافق
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => supabase.rpc('fix_quote_answer', { p_quote: pending.id, p_approve: false }))}
              className="btn-ghost h-9 flex-1 text-xs"
            >
              ما أوافق
            </button>
          </div>
        </div>
      ) : null}

      {/* ── التفاصيل ── */}
      <dl className="space-y-1.5 text-[11.5px]">
        <D k="المدينة" v={r.city} />
        <D k="المكان" v={r.area_text || (r.lat ? 'دبوس على الخريطة' : null)} />
        <D k="أقرب معلم" v={r.landmark} />
        {r.dropoff_text ? <D k="مكان الإنزال" v={r.dropoff_text} /> : null}
        <D k="السيارة" v={r.vehicle_text} />
        <D k="ملاحظاتك" v={r.notes} />
        {r.total_iqd != null ? <D k="المبلغ المتفق عليه" v={iqd(r.total_iqd)} /> : null}
      </dl>

      {navLink(r.lat, r.lng) ? (
        <a
          href={navLink(r.lat, r.lng) as string}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost mt-3 w-full text-xs"
        >
          <NavigationIcon className="h-4 w-4" />
          افتح الموقع بالخرائط
        </a>
      ) : null}

      {/* ── التقييم بعد الإنجاز ── */}
      {r.status === 'completed' && r.rating == null ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <p className="text-xs font-bold text-slate-800">خلص الشغل؟ قيّم تجربتك</p>
          <div className="mt-2 flex justify-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                aria-label={`${n} نجوم`}
                className="p-1"
              >
                <StarIcon className={`h-7 w-7 ${n <= rating ? 'text-amber-400' : 'text-slate-300'}`} />
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || !rating}
            onClick={() =>
              void act(async () => {
                const res = await supabase.rpc('fix_rate', { p_request: r.id, p_rating: rating });
                if (!res.error) await supabase.rpc('fix_advance', { p_request: r.id, p_to: 'closed' });
                return res;
              })
            }
            className="btn-primary mt-2 w-full text-xs"
          >
            أرسل التقييم
          </button>
        </div>
      ) : null}

      {r.rating ? (
        <p className="mt-3 flex items-center gap-1 text-[11.5px] text-slate-600">
          <StarIcon className="h-4 w-4 text-amber-400" />
          قيّمت هذا الطلب {r.rating} من 5
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p>
      ) : null}

      {/* ── الإلغاء: متاحٌ ما دام الشغلُ ما بدأ ── */}
      {['submitted', 'triaging', 'searching', 'offered', 'awaiting_customer', 'accepted', 'en_route'].includes(r.status) ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void act(() => supabase.rpc('fix_advance', { p_request: r.id, p_to: 'cancelled', p_reason: 'ألغاه صاحب الطلب' }))}
          className="mt-4 min-h-[44px] w-full text-xs font-semibold text-rose-700"
        >
          {busy ? '…' : 'ألغِ الطلب'}
        </button>
      ) : null}

      {/* ── السجلُّ كاملٌ لمن يريده ── */}
      {events.length ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">
            سجل الطلب ({events.length})
          </summary>
          <ol className="mt-2 space-y-1 text-[11px] text-slate-500">
            {events.map((e, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{STATUS_TEXT[e.to_status] ?? e.to_status}</span>
                <span className="shrink-0 tabular-nums">{baghdadTime(e.at)}</span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </Sheet>
  );
}

/** نتيجةُ نداءٍ على Supabase. و`PromiseLike` لا `Promise`: باني
 *  PostgREST ينتظَر بـ`await` ولا يحمل `catch`/`finally`، فتوقيعُ
 *  `Promise` يردّه المدقّقُ وإن كان النداءُ صحيحاً. */
type Called = PromiseLike<{ error: { message: string } | null }>;

function Head() {
  return (
    <header className="mb-4 flex items-center gap-2">
      <a href="/fix/" className="btn-ghost h-9 px-3 text-xs">رجوع</a>
      <h1 className="text-lg font-extrabold text-slate-900">طلباتي</h1>
    </header>
  );
}

function D({ k, v }: { k: string; v: string | null | undefined }) {
  if (!v) return null;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{k}</dt>
      <dd className="text-left font-semibold text-slate-800">{v}</dd>
    </div>
  );
}
