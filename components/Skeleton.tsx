/** هياكلُ التحميل — شكلُ الصفحة قبل أن تصل بياناتُها.
 *
 *  كلُّ هيكلٍ يطابق ما سيحلّ محلَّه: الحشوُ والصفوفُ والارتفاع، فلا يقفز شيءٌ
 *  حين تصل. واللمعةُ واحدةٌ (`.skel` في globals.css) وتسكن لمن أطفأ الحركة.
 *
 *  ويُعرض في التحميل الأوّل وحدَه؛ وما فشل يقول ذلك بزرّ `RetryButton`. */
import type { ReactNode } from 'react';

function Loading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label="جارٍ التحميل" className={className}>
      {children}
    </div>
  );
}

const S = ({ className }: { className: string }) => <span aria-hidden className={`skel ${className}`} />;
const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
/** عرضٌ يتبدّل من سطرٍ إلى سطر — أسطرٌ متساويةٌ تُقرأ جدولاً لا نصّاً. */
const W = ['w-3/5', 'w-2/5', 'w-1/2'];

/** بطاقةُ المحطة — `StationCard`. */
export function SkelStations({ n = 5 }: { n?: number }) {
  return (
    <Loading className="space-y-3">
      {times(n, (i) => (
        <div key={i} className="card p-3">
          <div className="flex h-[21px] items-center justify-between">
            <S className={`h-4 ${W[i % 3]}`} />
            <S className="h-4 w-12 rounded-full" />
          </div>
          <div className="flex h-[18px] items-center justify-between">
            <S className="h-3 w-1/2" />
            <S className="h-3 w-20" />
          </div>
          <div className="mt-2 flex h-[50px] flex-wrap content-between gap-x-1">
            {['w-14', 'w-24', 'w-20', 'w-28', 'w-16'].map((w) => (
              <S key={w} className={`h-[23px] ${w}`} />
            ))}
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5">
            {times(3, (k) => (
              <S key={k} className="h-[34px]" />
            ))}
          </div>
        </div>
      ))}
    </Loading>
  );
}

/** شريطُ الحالات — `StoryStrip`: يُحجز مكانُه كي لا يدفع القائمةَ حين يصل. */
export function SkelStories() {
  return (
    <Loading className="mb-3 flex h-[84px] gap-3 pt-1">
      {times(4, (i) => (
        <div key={i} className="flex flex-col items-center">
          <S className="h-[60px] w-[60px] !rounded-full" />
          <S className="mt-1.5 h-2.5 w-12" />
        </div>
      ))}
    </Loading>
  );
}

/** صفوفُ قائمة: عنوانٌ وسطرٌ تحته. `boxed` لكلّ صفٍّ إطارُه، وإلّا خطٌّ بينها. */
export function SkelRows({ n = 4, boxed = false, className = '' }: { n?: number; boxed?: boolean; className?: string }) {
  return (
    <Loading className={`${boxed ? 'space-y-2' : 'divide-y divide-slate-100'} ${className}`}>
      {times(n, (i) => (
        <div key={i} className={boxed ? 'rounded-xl border border-slate-100 bg-white p-3' : 'py-2.5'}>
          <S className={`h-3.5 ${W[i % 3]}`} />
          <S className="mt-2 h-3 w-4/5" />
        </div>
      ))}
    </Loading>
  );
}

/** بطاقاتٌ منفصلة: عنوانٌ و`lines` أسطر. */
export function SkelCards({ n = 3, lines = 2, className = 'space-y-3' }: { n?: number; lines?: number; className?: string }) {
  return (
    <Loading className={className}>
      {times(n, (i) => (
        <div key={i} className="card p-4">
          <S className={`h-4 ${W[i % 3]}`} />
          {times(lines, (k) => (
            <S key={k} className={`mt-2.5 h-3 ${k === lines - 1 ? 'w-3/5' : 'w-full'}`} />
          ))}
        </div>
      ))}
    </Loading>
  );
}

/** مربّعاتُ أرقام — ثلاثةٌ في الصفّ. */
export function SkelStats({ n = 3 }: { n?: number }) {
  return (
    <Loading className="grid grid-cols-3 gap-2">
      {times(n, (i) => (
        <S key={i} className="h-[52px] rounded-xl" />
      ))}
    </Loading>
  );
}

/** مكانُ الخريطة — الارتفاعُ من صاحبها. */
export function SkelMap({ className }: { className: string }) {
  return (
    <Loading>
      <S className={`!rounded-2xl !bg-brand-50 ${className}`} />
    </Loading>
  );
}

/** لوحةٌ: رأسٌ، وشبكةُ أيقوناتٍ أربعٌ في الصفّ (`IconGrid`)، وبطاقات. */
export function SkelPanel() {
  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-6">
      <Loading>
        <div className="flex h-11 items-center justify-between">
          <div className="flex-1">
            <S className="h-4 w-2/5" />
            <S className="mt-2 h-3 w-3/5" />
          </div>
          <S className="h-11 w-11 rounded-xl" />
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {times(8, (i) => (
            <S key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      </Loading>
      <SkelCards className="mt-4 space-y-3" />
    </main>
  );
}

/** صفحةٌ بعنوانٍ فوق قائمةِ بطاقات. */
export function SkelListPage({ n = 4 }: { n?: number }) {
  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-4">
      <Loading>
        <S className="h-6 w-2/5" />
        <S className="mt-3 h-11 rounded-xl" />
      </Loading>
      <SkelCards n={n} className="mt-3 space-y-3" />
    </main>
  );
}

/** صفحةٌ تبدأ بصورة: صفحةُ المغسلة. */
export function SkelPhotoPage() {
  return (
    <main className="mx-auto max-w-md px-4 pb-28 pt-3">
      <Loading>
        <S className="aspect-video !rounded-2xl" />
      </Loading>
      <SkelCards n={2} lines={4} className="mt-3 space-y-3" />
    </main>
  );
}

/** زرُّ إعادة المحاولة. بلا `onClick` يعيد تحميلَ الصفحة. */
export function RetryButton({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick ?? (() => window.location.reload())}
      className="btn-ghost mx-auto mt-3 px-6"
    >
      إعادة المحاولة
    </button>
  );
}
