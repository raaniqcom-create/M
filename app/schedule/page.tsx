'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { ScheduleBoard } from '@/components/ScheduleBoard';
import { SpinnerIcon, FuelIcon } from '@/components/icons';
import { readFailure, withDeadline } from '@/lib/fn';
import { readChoice } from '@/lib/alerts';
import {
  baghdadDate,
  boardDate,
  resolveBoardDay,
  applyOverrides,
  buildBoard,
  groupBoard,
  isBoardOff,
  loadBoardStations,
  loadOverrides,
  loadSchedule,
  type BoardGroup,
} from '@/lib/scheduleData';

// ليفلت يلمس `window` عند الاستيراد، فلا يُرسم على الخادم — نمطُ `app/page.tsx`.
const ScheduleMap = dynamic(() => import('@/components/ScheduleMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[55vh] items-center justify-center rounded-2xl bg-brand-50">
      <SpinnerIcon className="h-6 w-6 text-brand" />
    </div>
  ),
});

/** صفحةُ جدول الوقود.
 *
 *  صفحةٌ لا مرشِّح: الجدولُ كائنٌ آخر لا حالةٌ أخرى للقائمة — له يومٌ ووقودٌ
 *  ومحطاتٌ قد لا تكون على المنصّة أصلاً. ولو حُشر في الرئيسة لَنازع سؤالَها.
 *
 *  ── ومصدران لا مصدر ─────────────────────────────────────────────────────
 *
 *  ما يُنشر من تلغرام، وما تعلنه محطاتُ المنصّة في لوحاتها. والثاني كان
 *  مكتوباً في القاعدة منذ زمنٍ ولا يقرؤه هذا الجدول. */
export default function SchedulePage() {
  const [groups, setGroups] = useState<BoardGroup[] | null>(null);
  const [off, setOff] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // يومُ الانقلاب هو المبدأ، واليومُ المعروض يُحسم بعد قراءة المنشور — انظر
  // `resolveBoardDay`. والتابعُ للانقلاب هو تبعيّةُ الأثر، لا المعروض: وإلا
  // أعاد `setDay` تشغيلَ الأثر بنفسه.
  const flip = boardDate();
  const [day, setDay] = useState(flip);
  /** الجدولُ يجيب «أيُّها»، والخريطةُ تجيب «أين». */
  const [view, setView] = useState<'list' | 'map'>('list');

  useEffect(() => {
    void (async () => {
      try {
        // نداءان خفيفان متتاليان — والترتيبُ لازم: محطاتُ اللوحة تُنتقى بمدن
        // الجدول ومربوطاتِه، فلا تُعرف قبله. ولا المحطاتُ كلُّها بحال.
        //
        // وبمهلةٍ على كلٍّ: بلا هذه المهلة بقيت الصفحةُ على مغزلٍ لا ينتهي في
        // جهازٍ بعينه — صورةُ شاشةٍ من صاحب المنصّة الساعةَ ١٣:١٥ — بينما
        // الخادمُ يجيب في نصف ثانيةٍ من جهازٍ آخر في اللحظة نفسِها. ومهلةُ
        // العميل في `lib/supabase.ts` لا تبلغ ما يعلَق قبل الشبكة.
        // الجدولُ أوّلاً، ثمّ محطاتُه: الثانيةُ تحتاج مدنَ الأوّل ومربوطاتِه.
        const schedule = await withDeadline(loadSchedule(), 15000);
        const shown = resolveBoardDay(schedule);
        setDay(shown);
        const stations = await withDeadline(loadBoardStations(shown, schedule), 15000);
        const marks = await loadOverrides();
        setOff(isBoardOff(marks, shown));
        const rows = applyOverrides(buildBoard(schedule, stations, shown), marks, shown);
        setGroups(groupBoard(rows, readChoice()?.cities ?? []));
      } catch (e) {
        // والفشلُ ليس فراغاً: «لا جدولَ بعد» و«تعذّر الجلب» خبران مختلفان،
        // وخلطُهما يجعل انقطاعَ الشبكة يبدو خبراً عن الوقود.
        setFailed(readFailure(e));
      }
    })();
  }, [flip]);

  const title = day === baghdadDate() ? 'محطات اليوم' : 'محطات غداً';

  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-6">
      <a href="/" className="mb-5 flex items-center justify-center gap-2 text-brand">
        <FuelIcon className="h-6 w-6" />
        <span className="text-lg font-extrabold">المحطة التقنية</span>
      </a>

      {/* العنوانُ يتبع الساعة: بعد التاسعة مساءً «غداً»، وما دونها «اليوم».
          فمن يفتحها ظهراً لا يقرأ عنواناً عن يومٍ لم يأتِ والوقودُ يصل الآن. */}
      <h1 className="text-center text-xl font-extrabold">{title}</h1>
      <p className="mt-1 text-center text-[12px] leading-relaxed text-slate-500">
        أين يصل الوقود — قبل أن يصل
      </p>

      <div className="mt-5">
        {failed && (
          <div className="card p-6 text-center">
            <p className="text-sm text-slate-600">{failed}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-ghost mt-4 px-6"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {!failed && groups === null && (
          <div className="flex justify-center py-10">
            <SpinnerIcon className="h-6 w-6 text-brand" />
          </div>
        )}

        {/* ── والقائمةُ أوّلاً دائماً ──────────────────────────────────────
            من فتح `/schedule` يبحث عن اسم منطقته لا عن بقعةٍ على بلاطة.
            والخريطةُ تجيب سؤالاً ثانياً — «وأين هي؟» — وأكثرُ صفوف الجدول
            محطاتٌ لا صفحةَ لها، فالسؤالُ الثاني بلا جوابٍ بدونها.

            والزرُّ يُخفى حين لا صفوف: حالتا «لا جدولَ بعد» و«أُوقف» تبقيان
            على شكلهما، ولا يُعرض تبديلٌ بين فارغين. */}
        {groups && groups.length > 0 && (
          <div className="mb-3 flex gap-1 rounded-xl bg-slate-100 p-1">
            {(['list', 'map'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`flex-1 rounded-lg py-1.5 text-[12px] font-extrabold ${
                  view === v ? 'bg-white text-brand-900 shadow-soft' : 'text-slate-500'
                }`}
              >
                {v === 'list' ? 'الجدول' : 'الخريطة'}
              </button>
            ))}
          </div>
        )}

        {groups && view === 'map' && <ScheduleMap rows={groups.flatMap((g) => g.rows)} />}
        {groups && view === 'list' && <ScheduleBoard groups={groups} day={day} off={off} />}
      </div>

      <a href="/" className="btn-ghost mt-6 w-full text-center">
        العودة إلى المحطات
      </a>
    </main>
  );
}
