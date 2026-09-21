'use client';

import { useEffect, useState } from 'react';
import { FuelIcon, MapPinIcon, BellRingIcon } from './icons';
import { WashUIIcon } from './WashUIIcon';
import { supabase } from '@/lib/supabase';
import { num } from '@/lib/num';

// Three slides in one identical green card, and only the registration one was
// tappable. So a visitor who tapped while it read «فعّل التنبيهات» got nothing,
// and the same tap five seconds earlier put him on the station-owner form —
// which is a large part of why citizens kept registering stations they do not
// own. Every slide that makes a promise now has somewhere to take it.
const SLIDES = [
  {
    icon: BellRingIcon,
    title: 'نبّهني عند توفّر الوقود',
    body: 'اختر مدينتك ونوع وقودك — بلا حساب',
    href: '/alerts',
  },
  {
    icon: MapPinIcon,
    title: 'شارك بحالة الازدحام',
    body: 'من صفحة المحطة — ضغطة تساعد بقية المستخدمين',
    href: null,
  },
  {
    // "صاحب محطة؟" first: the question sorts the reader before the imperative
    // does. /login was the wrong door here — an owner without an account tapped
    // "register" and landed on a sign-in form for a password he never had.
    icon: FuelIcon,
    title: 'صاحب محطة؟ سجّلها مجاناً',
    body: 'اعرض توفر الوقود لديك لآلاف المستخدمين',
    href: '/register',
  },
];

/** كم ثانيةً تبقى الشريحةُ قبل التالية. والإعلانُ يبقى أطول: هو وحدَه الذي
 *  يحمل رقماً يُقرأ، والرقمُ يحتاج نظرةً ثانية. */
const DWELL = 5000;
const WASH_DWELL = 8000;

/** «عندك محطة غسل سيارات؟» — إعلانُ المغاسل، ولحساب الإدارة وحدَه الآن.
 *
 *  ── ولماذا الإدارةُ وحدَها ───────────────────────────────────────────────
 *
 *  «الان لحساب الادارة فقط» — صاحبُ المنصّة. فهو يراه حيّاً في مكانه قبل أن
 *  يصل أربعةَ عشرَ ألفَ زائر. وفتحُه للجميع سطرٌ واحدٌ حين يقول.
 *
 *  ── والرقمُ رأسٌ واحدٌ لكلّ مدنه ──────────────────────────────────────────
 *
 *  «عدد المشتركين في المدن التي هو فيها» — فكلُّ مدنِ القارئ في نداءٍ واحد،
 *  و`watchers_in_cities` تعدّ `distinct address` على الشرط كلِّه دفعةً واحدة.
 *
 *  **وجمعُ المدن كان سيكذب.** من اشترك بالرمادي والفلوجة يُعدّ مرّتين، ومن
 *  اختار «كلَّ المدن» يُعدّ في كلّ عمود — فمدينتان فيهما ٦١٩ و٤٠٢ لا تعنيان
 *  ١٠٢١ رأساً. وكانت هذه الشريحةُ تتفادى ذلك بأخذ **أقوى مدينةٍ وحدَها**،
 *  وهو صادقٌ لكنّه ينقص ما طُلب: الرقمُ لمدنه كلِّها.
 *
 *  وهو العددُ نفسُه الذي يَعِد به دليلُ المغاسل (`watchers_by_city` بالشرط
 *  نفسِه) — رقمانِ مختلفان لوعدٍ واحدٍ كذبةٌ لا تُكتشف إلّا بعد التسجيل.
 *
 *  وإن لم يصل الرقمُ — لا مدينةَ مختارة، أو ردّت القاعدةُ خطأً — فالشريحةُ
 *  تُعرض بنصٍّ عامّ ولا تُخفى: الدعوةُ هي المقصودُ، والرقمُ زيادةٌ فيها. */
function useWashReach(cities: string[] | null, on: boolean) {
  const [reach, setReach] = useState<number | null>(null);

  useEffect(() => {
    if (!on || !cities?.length) return;
    let alive = true;
    // `.catch` لا يصحّ على `PostgrestBuilder` وحدَه: يردّ `PromiseLike` لا
    // `Promise`، والخطأُ يُقرأ من `error` في الرد. و`Promise.resolve` تلفّه
    // لالتقاط ما يسقط دون رد — انقطاعُ شبكةٍ أثناء النداء.
    void Promise.resolve(supabase.rpc('watchers_in_cities', { p_cities: cities }))
      .then(({ data, error }) => {
        if (!alive || error) return;
        const v = Number(data);
        if (Number.isFinite(v) && v > 0) setReach(v);
      })
      .catch(() => {
        /* الدعوةُ تبقى بنصٍّ عامّ */
      });
    return () => {
      alive = false;
    };
  }, [on, cities?.join('|')]);

  return reach;
}

/** الرقمُ يعدّ إلى قيمته بدل أن يظهر بها — «يظهر العدد بشكل بارز ومميز».
 *
 *  والعينُ تلتقط ما يتحرّك قبل ما يَثبت، فهذا هو ما يجعله بارزاً أكثرَ من
 *  حجمه. والمدّةُ ثابتةٌ لا تتبع الرقم: ٦١٩ و٤٬٢٠٠ ينتهيان معاً، وإلّا صار
 *  الرقمُ الكبيرُ عدّاً طويلاً مملّاً.
 *
 *  ومن أطفأ الحركةَ في نظامه يرى القيمةَ كاملةً من أوّل لحظة — لا عدَّ ولا
 *  انتظار. */
function useCountUp(target: number | null, ms = 1100): number | null {
  const [v, setV] = useState<number | null>(null);

  useEffect(() => {
    if (target === null) return setV(null);
    const still =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      // تباطؤٌ في الآخر: العدُّ الخطّيُّ يقف فجأةً، وهذا يستقرّ.
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return v;
}

/** «في الرمادي» · «في الرمادي والفلوجة» · «في مدنك الأربع» — وأربعُ مدنٍ
 *  مسمّاةً تُقصّ في شريطٍ عرضُه أربعمئة. */
function citiesLabel(cities: string[] | null): string {
  if (!cities?.length) return 'في مدنك';
  if (cities.length === 1) return `في ${cities[0]}`;
  if (cities.length === 2) return `في ${cities[0]} و${cities[1]}`;
  return `في ${cities.length} مدن`;
}

export function PromoStrip({
  inHeader = false,
  admin = false,
  cities = null,
}: {
  inHeader?: boolean;
  /** إعلانُ المغاسل — لحساب الإدارة وحدَه الآن. */
  admin?: boolean;
  /** مدنُ القارئ المختارة، لحساب مدى الإعلان. */
  cities?: string[] | null;
}) {
  const [index, setIndex] = useState(0);
  const reach = useWashReach(cities, admin);
  const shown = useCountUp(reach);

  const count = admin ? SLIDES.length + 1 : SLIDES.length;

  // **والإعلانُ أوّلُ ما يُرى** — «اريد اول اعلان يكون اعلان المغسلة». فهو
  // الموضعُ صفر، والثلاثُ القديمةُ تليه. ولذلك يُطرح واحدٌ عند قراءة `SLIDES`.
  //
  // **والقصُّ في الرسم لا في أثرٍ بعده.** `admin` تُحسم بعد جولتين على الشبكة،
  // فتصير `false` والمؤشّرُ واقفٌ على موضعٍ لا شريحةَ له. وأثرٌ يُعيد الصفرَ
  // يجري **بعد** الرسم، فالسقوطُ يقع قبله: كشفه البناءُ برسمٍ مسبقٍ أسقط
  // الصفحةَ الرئيسة كلَّها. فالمؤشّرُ يُقصّ هنا.
  const at = index % count;
  const isWash = admin && at === 0;
  const slideAt = admin ? at - 1 : at;

  useEffect(() => {
    const id = setTimeout(() => setIndex((i) => (i + 1) % count), isWash ? WASH_DWELL : DWELL);
    return () => clearTimeout(id);
  }, [index, count, isWash]);

  const dots = (
    <div className="mr-auto flex gap-1">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 rounded-full transition-all duration-300 ${
            i === at ? 'w-4 bg-white' : 'w-1.5 bg-white/40'
          }`}
        />
      ))}
    </div>
  );

  if (isWash) {
    return (
      <a href="/wash/register/" aria-label="عندك محطة غسل سيارات؟ سجّلها">
        <div
          className={`wash-promo flex items-center gap-2.5 text-white shadow-lift ${
            inHeader ? 'rounded-lg px-2.5 py-2' : 'rounded-2xl p-4'
          }`}
        >
          {/* الفقاعاتُ أوّلاً في الترتيب كي تبقى خلف الحرف بلا z-index. */}
          <span className="wash-bubble h-1.5 w-1.5" style={{ insetInlineStart: '16%', animationDelay: '0s' }} aria-hidden />
          <span className="wash-bubble h-2.5 w-2.5" style={{ insetInlineStart: '38%', animationDelay: '0.9s' }} aria-hidden />
          <span className="wash-bubble h-2 w-2" style={{ insetInlineStart: '58%', animationDelay: '1.8s' }} aria-hidden />
          <span className="wash-bubble h-3 w-3" style={{ insetInlineStart: '80%', animationDelay: '2.5s' }} aria-hidden />

          <span
            className={`relative flex shrink-0 items-center justify-center rounded-xl bg-white/20 ${
              inHeader ? 'h-8 w-8' : 'h-10 w-10'
            }`}
          >
            <WashUIIcon name="drop" size={inHeader ? 16 : 20} />
          </span>

          <div className="relative min-w-0 flex-1">
            <p className={`truncate font-bold ${inHeader ? 'text-[12.5px]' : 'text-sm'}`}>
              عندك محطة غسل سيارات؟
            </p>
            <p className={`truncate text-white/90 ${inHeader ? 'text-[10.5px]' : 'text-xs'}`}>
              {reach ? `سجّلها ليراها ${citiesLabel(cities)}` : 'سجّلها واعرضها لمشتركي مدينتك'}
            </p>
          </div>

          {/* **الرقمُ لوحٌ قائمٌ بذاته، لا كلمةٌ في جملة.** «يظهر العدد بشكل
              بارز ومميز» — فأبيضُ صلبٌ على الكهرمانيّ، وهو النقيضُ الوحيدُ
              في البطاقة كلِّها، ورقمُه أكبرُ من كلّ حرفٍ فيها. ولا يُرسم قبل
              أن يصل: لوحٌ فارغٌ ثمّ يمتلئ قفزةٌ في رأس الصفحة. */}
          {reach !== null && (
            <span
              className={`wash-count relative flex shrink-0 flex-col items-center justify-center rounded-lg bg-white leading-none text-amber-700 ${
                inHeader ? 'px-2 py-[3px]' : 'px-3 py-1.5'
              }`}
            >
              <b className={`font-black tabular-nums ${inHeader ? 'text-[15px]' : 'text-xl'}`}>
                {num(shown ?? reach)}
              </b>
              <small className={`font-bold text-amber-600/80 ${inHeader ? 'text-[8px]' : 'text-[10px]'}`}>
                مشترك
              </small>
            </span>
          )}

          {dots}
        </div>
      </a>
    );
  }

  const slide = SLIDES[slideAt];
  const Icon = slide.icon;

  const content = (
    <div
      className={`flex items-center gap-3 text-white ${
        inHeader
          ? 'rounded-lg bg-white/15 px-3 py-2'
          : 'rounded-2xl bg-gradient-to-l from-brand-700 to-brand p-4 shadow-lift'
      }`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl bg-white/15 ${inHeader ? 'h-8 w-8' : 'h-10 w-10'}`}
      >
        <Icon className={inHeader ? 'h-4 w-4' : 'h-5 w-5'} />
      </span>
      <div key={slideAt} className="animate-fade-slide min-w-0">
        <p className={`truncate font-bold ${inHeader ? 'text-[12.5px]' : 'text-sm'}`}>{slide.title}</p>
        <p className={`truncate text-white/80 ${inHeader ? 'text-[11px]' : 'text-xs'}`}>{slide.body}</p>
      </div>
      {dots}
    </div>
  );

  return slide.href ? (
    <a href={slide.href} aria-label={slide.title}>
      {content}
    </a>
  ) : (
    content
  );
}
