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
 *  ── والرقمُ حقيقيٌّ لا وعد ───────────────────────────────────────────────
 *
 *  «لعدد الاشخاص المشتركون بمدينته و المدن المهتم بها» — فالرقمُ يُجلب من
 *  `watchers_by_city`، وهي تعدّ مشتركي المدينة **ومن اختار كلَّ المدن معهم**
 *  (لأنّه ينتظر خبرَ الأنبار كلِّها). وهو الرقمُ نفسُه الذي يراه صاحبُ المغسلة
 *  في دليل المغاسل — رقمانِ مختلفان لوعدٍ واحدٍ كذبةٌ لا تُكتشف إلّا بعد
 *  التسجيل.
 *
 *  وإن لم يصل الرقمُ — لا مدينةَ مختارة، أو ردّت القاعدةُ خطأً — فالشريحةُ
 *  تُعرض بنصٍّ عامّ ولا تُخفى: الدعوةُ هي المقصودُ، والرقمُ زيادةٌ فيها. */
function useWashReach(cities: string[] | null, on: boolean) {
  const [best, setBest] = useState<{ city: string; watchers: number } | null>(null);

  useEffect(() => {
    if (!on || !cities?.length) return;
    let alive = true;
    // `.catch` لا يصحّ هنا: `PostgrestBuilder` يردّ `PromiseLike` لا `Promise`،
    // فالخطأُ يُقرأ من `error` في الرد. و`Promise.resolve` تلفّه لالتقاط ما
    // يسقط دون رد — انقطاعُ شبكةٍ أثناء النداء.
    void Promise.resolve(supabase.rpc('watchers_by_city', { p_cities: cities }))
      .then(({ data, error }) => {
        if (!alive || error || !Array.isArray(data)) return;
        // أقوى مدينةٍ عنده لا مجموعَها: الشخصُ الواحد قد يشترك بمدينتين،
        // فالجمعُ يضاعفه — ورقمٌ منفوخٌ في إعلانٍ يُكتشف يوم يُسجّل.
        const top = (data as { city: string; watchers: number }[])
          .filter((r) => r && r.watchers > 0)
          .sort((a, b) => b.watchers - a.watchers)[0];
        if (top) setBest({ city: top.city, watchers: top.watchers });
      })
      .catch(() => {
        /* الدعوةُ تبقى بنصٍّ عامّ */
      });
    return () => {
      alive = false;
    };
  }, [on, cities?.join('|')]);

  return best;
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

  const count = admin ? SLIDES.length + 1 : SLIDES.length;

  // **والقصُّ في الرسم لا في أثرٍ بعده.** `admin` تُحسم بعد جولتين على الشبكة،
  // فتصير `false` والمؤشّرُ واقفٌ على شريحة الإعلان — و`SLIDES[3]` لا وجودَ
  // لها. وأثرٌ يُعيد الصفرَ يجري **بعد** الرسم، فالسقوطُ يقع قبله: كشفه
  // البناءُ برسمٍ مسبقٍ سقط كلَّ الصفحة الرئيسة. فالمؤشّرُ يُقصّ هنا.
  const at = index % count;
  const isWash = admin && at === SLIDES.length;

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
    const body = reach
      ? `سجّلها واعرضها لـ ${num(reach.watchers)} مشتركاً في ${reach.city}`
      : 'سجّلها واعرضها لمشتركي مدينتك';
    return (
      <a href="/wash/register/" aria-label="عندك محطة غسل سيارات؟ سجّلها">
        <div
          className={`wash-promo flex items-center gap-3 text-white shadow-lift ${
            inHeader ? 'rounded-lg px-3 py-2' : 'rounded-2xl p-4'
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
            <p className={`flex items-center gap-1.5 font-bold ${inHeader ? 'text-[12.5px]' : 'text-sm'}`}>
              <span className="truncate">عندك محطة غسل سيارات؟</span>
              <span className="wash-new shrink-0 rounded-full bg-white px-1.5 py-[1px] text-[9px] font-extrabold text-amber-700">
                جديد
              </span>
            </p>
            <p className={`truncate text-white/90 ${inHeader ? 'text-[11px]' : 'text-xs'}`}>{body}</p>
          </div>

          {dots}
        </div>
      </a>
    );
  }

  const slide = SLIDES[at];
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
      <div key={at} className="animate-fade-slide min-w-0">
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
