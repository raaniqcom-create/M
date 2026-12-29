'use client';

import { useEffect, useState } from 'react';
import { PRODUCT_LABELS } from '@/lib/products';
import { byProduct, purposeLabel } from '@/lib/board';
import { whenLabel } from '@/lib/hours';
import { plural } from '@/lib/freshness';
import { readChoice } from '@/lib/alerts';
import { PlateTurnBadge } from './PlateTurnBadge';
import { NoticeCard, loadNotice } from './ScheduleNotice';
import { placeHref, shortAddress } from '@/lib/scheduleRoute';
import { withDeadline } from '@/lib/fn';
import { isDown, readStatus } from '@/lib/status';
import {
  baghdadDate,
  boardDate,
  resolveBoardDay,
  applyOverrides,
  buildBoard,
  groupBoard,
  loadBoardStations,
  loadOverrides,
  loadSchedule,
  type BoardGroup,
} from '@/lib/scheduleData';

const SEEN = 'tomorrow-seen';
/** الدعوةُ («اختر منطقتك») تُختم بمفتاحها هي — لا بمفتاح الجدول.
 *
 *  صورةُ مستخدمٍ جديد ليلةَ ١٣ أيلول: رأى الدعوة، اختار الرمادي، عاد — ولا
 *  شيء. لأنّ الدعوةَ كانت تكتب `SEEN` فيُحسب أنّه رأى الجدول، والوعدُ
 *  «ليظهر لك ما يخصّك منه» يُقطع ولا يُوفى. */
const PROMPTED = 'tomorrow-prompted';

/** أوّلُ ما يُفتح: أين يصل الوقودُ — قبل أن يصل.
 *
 *  ── ولماذا شاشةٌ كاملةٌ لا شريط ───────────────────────────────────────────
 *
 *  هذا هو الخبرُ الوحيد في المنصّة الذي يُقال **قبل** وقوعه، وعليه يُبنى قرارُ
 *  الغد: أين يذهب المواطنُ صباحاً، وهل يخرج أصلاً. وشريطٌ في أعلى صفحةٍ يُمرَّر
 *  عليه؛ وهذا يُقرأ مرّةً ويُغلق.
 *
 *  ── واليومُ الذي تعرضه ───────────────────────────────────────────────────
 *
 *  `boardDate()` — بعد التاسعة مساءً الغد، وما دونها اليوم. وهي القاعدةُ
 *  نفسُها في `/schedule`، فلا يقرأ سطحان يومين.
 *
 *  ولها بوّابةٌ واحدة: **جدولُ الغد** لا يُعرض قبل الثامنة مساءً كي لا يفاجئ
 *  نشرٌ نهاريٌّ أحداً في وسط يومه. و**جدولُ اليوم يُعرض في أيّ ساعة** — فخبرُ
 *  اليوم لا ينفع بعد انقضائه.
 *
 *  ── ولا عدّادَ ينصرف به ──────────────────────────────────────────────────
 *
 *  كان فيها عدّادُ خمسِ ثوانٍ يُغلقها وحدَه. وقرارُ صاحب المنصّة رفعُه:
 *  الإنذارُ يُقرأ في ثانية، وهذا **جدولٌ يُقرأ بالإصبع** — وقارئٌ يبحث عن اسم
 *  منطقته لا يُنتزع منه بعدّاد. فتبقى حتى يُغلقها هو.
 *
 *  ── ومرّةً في كلّ فتحةِ تطبيق ────────────────────────────────────────────
 *
 *  `sessionStorage` بمفتاحٍ يحمل اليومَ ومناطقَه: فمن أغلق التطبيقَ وفتحه رآها،
 *  ومن تنقّل بين صفحتين لم يُحبَس مرّتين، وجدولٌ جديدٌ يُعرض ولو في الجلسة
 *  نفسِها.
 *
 *  ── والواقعُ يسبق الخبرَ عنه ─────────────────────────────────────────────
 *
 *  إن كانت المنصّةُ في صيانةٍ فلا تُعرض، وشاشةُ الصيانة `z-[90]` فوقها. */
const HOUR_FLOOR = 20;

/** منطقتان على الأكثر في الشاشة. والثالثةُ فما فوق في «الجدول كاملاً» —
 *  شاشةٌ تُملأ بستّ مناطق ليست خبراً بل حاجز. */
const MAX_GROUPS = 2;

const MARK = { arrived: '✓', expected: '', out: 'نفد' } as const;

export function TomorrowScreen() {
  const [groups, setGroups] = useState<BoardGroup[] | null>(null);
  const [day, setDay] = useState('');
  const [more, setMore] = useState(0);
  const [open, setOpen] = useState(false);
  /** لا منطقةَ مختارة — فتُعرض دعوةٌ إلى اختيارها، لا الجدولُ كلُّه. */
  const [prompt, setPrompt] = useState(false);
  /** اعتذارٌ منشورٌ يخصّ هذا القارئ — وحضورُه يطوي الجدولَ تحته. */
  const [apology, setApology] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (new URLSearchParams(window.location.search).get('live') === '1') return;
        // معاينةُ حالةٍ برابط: شاشةٌ واحدة لا يعلوها شيء.
        if (window.location.pathname.startsWith('/story-preview')) return;
        // «المغسلة التقنية» تطبيقٌ مصغّرٌ منفصل: جدولُ الوقود لا يعلوه.
        if (window.location.pathname.startsWith('/wash')) return;

        const status = await readStatus();
        if (!alive || isDown(status)) return;

        const target = boardDate();
        const hour = Number(
          new Date().toLocaleString('en-US', {
            timeZone: 'Asia/Baghdad',
            hour: '2-digit',
            hour12: false,
          })
        );
        // جدولُ الغد ينتظر المساء؛ وجدولُ اليوم لا ينتظر شيئاً.
        if (target !== baghdadDate() && hour < HOUR_FLOOR) return;

        // ── والحارسُ قبل الجلب لا بعده ────────────────────────────────────
        //
        // كان مفتاحُ «رُئيت» يحمل اليومَ **ومناطقَه**، ومناطقُها لا تُعرف إلا
        // بعد الجلب — فكان الحارسُ تحت النداء لا فوقه. وهذه الشاشةُ مركَّبةٌ
        // في `app/layout.tsx`، أي في كلّ فتحةِ صفحةٍ من كلّ مسار: فمن تصفّح
        // أربعَ صفحاتٍ جلب الجدولَ أربعَ مرّات، ورُمي ثلاثاً.
        //
        // فصار المفتاحُ اليومَ وحدَه، ويُقرأ قبل أن يُفتح اتصال. والثمنُ
        // مذكورٌ صراحةً: جدولٌ **جديد** يُنشر في أثناء الجلسة لا يفتح الشاشةَ
        // ثانيةً لمن رآها. وهو ثمنٌ مقبول — الإشعارُ يبلغه، والجدولُ في
        // `/schedule` كاملاً، مقابل استعلامين في كلّ صفحةٍ يفتحها كلُّ إنسان.
        // بلا مدنٍ يُحرَس بالدعوة، وبمدنٍ يُحرَس بالجدول — فمن اختار منطقته بعد
        // الدعوة يرى جدولَه في الفتحة التالية.
        const hasCities = !!readChoice()?.cities?.length;
        try {
          if (sessionStorage.getItem(hasCities ? SEEN : PROMPTED) === target) return;
        } catch {
          /* تصفّحٌ خاصّ — تُعرض في كلّ فتحة، وهو أهونُ من ألّا تُعرض */
        }

        // بمهلةٍ كمهلة الصفحة: هذه الشاشةُ تبتلع فشلَها بصمت، فنداءٌ عالقٌ
        // يترك `waitUntil` قائماً إلى أن تُغلق الصفحة — وهو تسريبٌ صامت.
        const schedule = await withDeadline(loadSchedule(), 15000);
        // واليومُ يُحسم بعد قراءة المنشور: الحارسان فوق يمنعان نداءً لا لزومَ
        // له، وهذا يمنع شاشةً فارغةً ليلةَ يُنشر جدولُ اليوم بعد التاسعة.
        const shown = resolveBoardDay(schedule);
        // ويُعاد فحصُ «رُئيت» على اليوم المحسوم — الأوّلُ كان على المرجَّح.
        if (shown !== target) {
          try {
            if (sessionStorage.getItem(hasCities ? SEEN : PROMPTED) === shown) return;
          } catch {
            /* تصفّحٌ خاصّ */
          }
        }
        const stations = await withDeadline(loadBoardStations(shown, schedule), 15000);
        if (!alive) return;

        const choice = readChoice();
        const myCities = new Set(choice?.cities ?? []);
        const myProducts = new Set<string>(choice?.products ?? []);

        let rows = applyOverrides(buildBoard(schedule, stations, shown), await loadOverrides(), shown);

        // ── والاعتذارُ يحجب الجدولَ لا يعلوه ──────────────────────────────
        //
        // «يفترض عند ظهور الاعتذار اختفاء جدول اليوم» — صاحبُ المنصّة. وهو
        // محقّ: الشاشةُ عنوانُها «محطات اليوم» ويقرؤها الناسُ جدولَ الغد، فلو
        // بقي الجدولُ تحت الاعتذار لَناقضه — يقول «لم يصلنا» وتحته جدولٌ كامل.
        //
        // ويُنادى هنا لا في خُطّاف: بعد حارسَي الساعة والجلسة، فلا يدفع
        // استعلاماً من لا تُفتح عنده الشاشةُ أصلاً — وهي في `app/layout.tsx`،
        // أي في كلّ فتحةِ صفحةٍ لكلّ إنسان.
        const apology = await loadNotice();
        if (!alive) return;
        // واعتذارٌ بلا جدولٍ يفتح الشاشةَ وحدَه: تلك أهمُّ ليلةٍ يُقال فيها.
        if (!rows.length && !apology) return;

        // ── والشاشةُ تتبع الإشعارَ حرفيّاً ──────────────────────────────
        //
        // إشعارُ النشر يمرّ بـ`alerts_for` فلا يصل إلا من اختار تلك المنطقة
        // وذلك الوقود. فلو ظهرت الشاشةُ للجميع لَناقضت الإشعارَ على الجهاز
        // نفسِه: مَن في القائم لا يُشعَر بجدول الرمادي ثمّ يُحبَس خلفه.
        //
        // **ومن لم يختر منطقةً لا يرى الجدولَ كلَّه** — كان يراه، فقرأ صاحبُ
        // المنصّة الفلوجةَ والرماديَ على هاتفٍ لا يعنيه منهما شيء: «كلُّ شخصٍ
        // واهتماماتُه، لا كلُّ الجدول يظهر للناس». فتُعرض له دعوةٌ إلى اختيار
        // منطقته، والجدولُ كاملاً زرٌّ لمن أراده.
        if (!myCities.size) {
          try {
            sessionStorage.setItem(PROMPTED, shown);
          } catch {
            /* تصفّحٌ خاصّ */
          }
          setDay(shown);
          setApology(apology);
          setPrompt(true);
          setOpen(true);
          return;
        }
        if (myProducts.size) rows = rows.filter((r) => myProducts.has(r.product));
        rows = rows.filter((r) => r.city && myCities.has(r.city));
        if (!rows.length && !apology) return;

        const mine = groupBoard(rows, choice?.cities ?? []);
        try {
          sessionStorage.setItem(SEEN, shown);
        } catch {
          /* تصفّحٌ خاصّ — لا يُكتب شيء، فتُعرض في الفتحة التالية أيضاً */
        }

        // والجدولُ يُطوى عند الاعتذار — لا يُحذف من الحساب: زرُّ «الجدول
        // كاملاً» يبقى، فمن أراد جدولَ اليوم بلغه بضغطة.
        setGroups(apology ? [] : mine.slice(0, MAX_GROUPS));
        setMore(apology ? 0 : mine.slice(MAX_GROUPS).reduce((n, g) => n + g.rows.length, 0));
        setDay(shown);
        setApology(apology);
        setOpen(true);
      } catch {
        /* الشاشةُ ترفٌ: فشلُ جلبها لا يُظهر خطأً لأحد */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!open) return null;

  const when = day === baghdadDate() ? 'اليوم' : 'غداً';

  if (prompt) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`محطات ${when}`}
        className="fixed inset-0 z-[84] overflow-y-auto bg-gradient-to-b from-brand via-brand-600 to-brand-700 text-center text-white"
      >
        <div className="flex min-h-full flex-col items-center justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-[calc(env(safe-area-inset-top)+2rem)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt=""
            width={56}
            height={56}
            className="rounded-[14px] shadow-[0_10px_26px_rgba(0,0,0,.32)] ring-1 ring-white/15"
            style={{ height: 56, width: 56 }}
          />
          <h1 className="mt-3 text-[17px] font-extrabold">صدر جدولُ محطات {when}</h1>
          <p className="mt-2 max-w-[19rem] text-[12.5px] leading-relaxed text-white/80">
            اختر منطقتك ليظهر لك ما يخصّك منه — ويصلك إشعارٌ كلَّما صدر جدولٌ جديد.
          </p>
          {/* ومن لم يختر منطقةً يقرؤه باسم المحافظة — الخبرُ يعنيه كما يعني غيرَه.
              و`empty:hidden` كي لا يبقى هامشٌ فارغٌ حين لا اعتذارَ منشور. */}
          <div className="mt-3 w-full max-w-[21rem] text-right empty:hidden">
            {apology && <NoticeCard dark text={apology} />}
          </div>
          <div className="mt-5 flex items-center gap-3">
            <a
              href="/alerts"
              className="rounded-full bg-white px-5 py-2.5 text-[12.5px] font-extrabold text-brand-900"
            >
              اختر منطقتي
            </a>
            <a
              href="/schedule"
              className="rounded-full bg-white/15 px-5 py-2.5 text-[12.5px] font-bold text-white"
            >
              الجدول كاملاً
            </a>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-4 text-[12px] font-bold text-white/70"
          >
            إغلاق
          </button>
        </div>
      </div>
    );
  }

  if (!groups) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`محطات ${when}`}
      className="fixed inset-0 z-[84] overflow-y-auto bg-gradient-to-b from-brand via-brand-600 to-brand-700 text-center text-white"
    >
      {/* **التوسيطُ داخل الحاوية لا عليها.**
       *
       *  كانت `justify-center` و`overflow-y-auto` على العنصر نفسِه، وهي عقدةٌ
       *  معروفة: حين يفيض المحتوى يخرج نصفُ الفائض فوق حافّة التمرير — فلا
       *  يُبلَغ بسحبٍ ولا بغيره. أي أنّ جدولاً طويلاً، أو خطَّ نظامٍ مكبَّراً، أو
       *  هاتفاً قصيراً، كان يبتلع الشعارَ وسطرَ العنوان. */}
      <div className="flex min-h-full flex-col items-center justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-[calc(env(safe-area-inset-top)+2rem)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={56}
          height={56}
          className="rounded-[14px] shadow-[0_10px_26px_rgba(0,0,0,.32)] ring-1 ring-white/15"
          style={{ height: 56, width: 56 }}
        />

        {/* والعنوانُ يتبع ما تحته: «محطات اليوم» فوق شاشةٍ بلا محطاتٍ كذبةٌ
            صغيرة. فإن طوى الاعتذارُ الجدولَ صار العنوانُ اسمَ الشيء نفسِه. */}
        <h1 className="mt-3 text-[17px] font-extrabold">
          {apology ? 'جدول التوزيع' : `محطات ${when}`}
        </h1>
        <p className="mt-0.5 text-[11.5px] text-white/70">أين يصل الوقود — قبل أن يصل</p>

        {/* ── والاعتذارُ تحت العنوان، لا تحت الجدول ───────────────────────
            «الناس اعتادت على مشاهدة الجدول هنا، اليوم يدخلون يظهر لهم جدولُ
            اليوم فقط والوقتُ تأخّر» — صاحبُ المنصّة. فهذه الشاشةُ هي البابُ:
            تعلو كلَّ صفحةٍ بعد الثامنة مساءً، ومن رأى فيها جدولَ اليوم وحدَه
            حسِب أنّ جدولَ الغد لم يُنشر لعطلٍ فينا. فيُقال له السببُ حيث
            ينظر — قبل الجدول لا بعده. */}
        <div className="mt-3 w-full max-w-[21rem] text-right empty:hidden">
          {apology && <NoticeCard dark text={apology} />}
        </div>

        <div className="mt-3 w-full max-w-[21rem] text-right">
          <PlateTurnBadge day={day} dark />
        </div>

        <div className="mt-5 w-full max-w-[21rem] space-y-3 empty:hidden">
          {groups.map((g) => (
            <section key={g.city ?? '؟'} className="rounded-2xl bg-white/12 p-3 text-right">
              <h2 className="text-[12.5px] font-extrabold">
                {g.city ?? 'منطقةٌ لم تُذكر'}
                <span className="mr-1.5 text-[10.5px] font-bold text-white/60">
                  {plural(g.rows.length, 'محطة واحدة', 'محطتان', 'محطات', 'محطة')}
                </span>
              </h2>

              {/* «الرمادي | بانزين محسن» ثمّ الاسمُ (العنوانُ المختصر) | المنصّة | العنوان الكامل
                  — اقتراحُ صاحب المنصّة (١٦ أيلول). العنوانُ في الصورة التي تُنشر،
                  والصفحةُ الكاملة لمن يفتح التطبيق. */}
              {byProduct(g.rows).map(({ product, refinery, rows }) => (
                <table key={`${product}:${refinery ?? ''}`} className="mt-1.5 w-full text-right">
                  <thead>
                    <tr>
                      <th colSpan={3} className="rounded-md bg-white/15 px-2 py-1 text-right text-[11px] font-extrabold">
                        {g.city ?? 'منطقةٌ لم تُذكر'} <span className="text-white/50">|</span> {PRODUCT_LABELS[product]}
                        {refinery && <span className="font-bold text-white/80"> · {refinery}</span>}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const address = shortAddress(r);
                      return (
                        <tr key={r.key} className="border-t border-white/10 align-top">
                          {/* الاسمُ كاملاً ولو نزل سطرين — لا قصَّ بثلاث نقاط. */}
                          <td
                            className={`py-1.5 pl-2 text-[12px] font-bold leading-snug ${
                              r.state === 'out' ? 'text-white/45 line-through' : ''
                            }`}
                          >
                            {r.name}
                            {/* العنوانُ في سطرٍ تحت الاسم: «محطة الحق» ثمّ «(شارع 60 بجانب جسر الطاش)». */}
                            {address && <span className="block text-[10.5px] font-normal leading-snug text-white/70">({address})</span>}
                            {purposeLabel(r.purpose ?? null) && (
                              <span className="mt-0.5 block w-fit rounded bg-white/20 px-1.5 py-px text-[9.5px] font-extrabold">
                                {purposeLabel(r.purpose ?? null)}
                              </span>
                            )}
                            {r.state === 'expected' && whenLabel(r.period, r.time) && (
                              <span className="mr-1.5 text-[10px] text-white/60">
                                {' '}
                                · {whenLabel(r.period, r.time)}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 pl-1 text-left align-middle">
                            {/* ومصدرُ الخبر يُقال لا يُستنتج من غياب شارة —
                                كما في لوحة الجدول. */}
                            {r.source === 'station' ? (
                              <span className="inline-block rounded-full bg-white/20 px-1.5 text-[9px] font-bold">
                                المنصّة {MARK[r.state]}
                              </span>
                            ) : (
                              <span className="inline-block rounded-full bg-white/10 px-1.5 text-[9px] font-bold text-white/75">
                                جدول التوزيع
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 text-left align-middle">
                            <a
                              href={placeHref(r)}
                              className="inline-flex min-h-[28px] items-center whitespace-nowrap rounded-md bg-white/15 px-1.5 text-[9.5px] font-extrabold text-white"
                            >
                              العنوان الكامل
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ))}
            </section>
          ))}

          {more > 0 && (
            <p className="text-[11px] text-white/70">
              و{plural(more, 'محطة أخرى', 'محطتان أخريان', 'محطات أخرى', 'محطة أخرى')} في مناطق
              أخرى — في الجدول كاملاً.
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <a
            href="/schedule"
            className="rounded-full bg-white px-5 py-2.5 text-[12.5px] font-extrabold text-brand-900"
          >
            الجدول كاملاً
          </a>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full bg-white/15 px-5 py-2.5 text-[12.5px] font-bold text-white"
          >
            إغلاق
          </button>
        </div>

        {/* التحفّظُ نفسُه الذي في الصفحة، حرفيّاً. وكانت الشاشةُ — وهي أوسعُ
            وصولاً وتبلغ من لم يقصدها — السطحَ الوحيد الذي يقول الخبرَ بلا
            تحفّظه. وجملتان مختلفتان عن الشيء نفسِه أسوأُ من جملةٍ واحدة. */}
        <p className="mt-4 max-w-[19rem] text-[10.5px] leading-relaxed text-white/60">
          جدولٌ مُعلَنٌ مسبقاً وقد يتغيّر. وما وُسم «جدول التوزيع» محطةٌ غيرُ مسجّلةٍ
          عندنا — أُعلن وقودُها ولم يؤكّد أحدٌ توفّرَه الآن.
        </p>
      </div>
    </div>
  );
}
