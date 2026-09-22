'use client';

import { num } from '@/lib/num';
import { usePlatformStats } from '@/lib/usePlatformStats';
import { useSiteStats } from '@/lib/useSiteStats';
import { WASH } from '@/lib/wash';
import { CarIcon, FuelIcon, MessageIcon, StoreIcon } from './icons';
import { AppStoreBadge, PlayBadge } from './StoreBadges';

/** الصفحةُ التعريفيّة — ما يراه زائرُ muhta.online على الويب.
 *
 *  ── القرار ───────────────────────────────────────────────────────────────
 *
 *  «هل بالإمكان أن يدخل زائرُ الموقع على صفحةٍ تعريفيّةٍ بدل التطبيق الفعليّ،
 *  وفيها عددُ الزائرين والمستخدمين الحاليّين وروابطُ التحميل؟» — صاحبُ
 *  المنصّة، واختار: **كلُّ زائرِ ويب**، ومن معه التطبيقُ يدخله مباشرةً.
 *
 *  وقيست قبل البناء: ٢٢٬١٨٣ جهازاً مثبِّتاً (أندرويد وآيفون) مقابل **ستّة**
 *  أجهزةِ ويبٍ للإشعارات، و٧٠٢ مشتركاً على الويب من ١٩٬٥٩٣. فالويبُ ليس
 *  جمهورَ المنصّة، وهو يصلح بوّابةً تسوّق للتطبيق أكثرَ ممّا يصلح تطبيقاً ثانياً.
 *
 *  ── ولا بابَ منها إلى التطبيق ────────────────────────────────────────────
 *
 *  كان فيها زرٌّ يفتح التطبيقَ في المتصفّح، فأُلغي بطلبٍ صريح: «أريد أوجّه
 *  الناسَ على تحميل التطبيق». وثمنُه معلومٌ وقيل — سبعمئةٌ وشتّة مشتركين على
 *  الويب يفقدون مدخلَهم من هنا. ولا يُغلق البابُ كلُّه: `?app=1` و`?view`
 *  يدخلان، والروابطُ العميقة (`/schedule`، `/station/…`) تعمل كما هي.
 *
 *  ── والأرقامُ حيّةٌ لا مكتوبة ────────────────────────────────────────────
 *
 *  الزياراتُ من `useSiteStats`، وبقيّةُ الأرقام — ومنها «استخدموا التطبيق
 *  اليوم» — من `platform_stats` في القاعدة. وعددٌ ثابتٌ في مكوّنٍ يشيخ في أسبوعٍ ويصير كذبةً لا يعلم بها
 *  أحد — وهذه الصفحةُ تُقنع صاحبَ محطةٍ أو معلِناً، ورقمٌ كاذبٌ فيها أسوأُ من
 *  لا رقم. فما لم يصل يُخفى سطرُه ولا يُعرض صفراً. */
export function Landing() {
  const { visits } = useSiteStats();
  const stats = usePlatformStats();

  return (
    <main className="mx-auto max-w-md px-4 pb-12">
      {/* ── الرأس ─────────────────────────────────────────────────────── */}
      <header className="rounded-b-3xl bg-gradient-to-b from-brand-700 to-brand px-5 pb-7 pt-9 text-center text-white shadow-lift">
        {/* شعارُ المنصّة الحقيقيُّ — لا أيقونةُ مضخّةٍ عامّة.
          *
          * «هنا ضع شعار المحطة التقنية الأصلي» — صاحبُ المنصّة. والأيقونةُ
          * العامّةُ تقول «وقود»، والشعارُ يقول **«هذه هي»** — وهو ما يعرفه
          * الناسُ من أيقونة التطبيق على هواتفهم وشاشة البدء، فتتّصل الصفحةُ
          * بما رأوه قبلها.
          *
          * و`icon-192` لا `icon-512`: ستّةٌ وستّون كيلوبايت مقابل تسعةٍ
          * وثلاثين وثلاثمئة، وهو يُعرض في ثمانين بكسلاً — والصفحةُ أوّلُ ما
          * يُفتح على بيانات هاتفٍ عراقيّ. وهو المستعملُ في سبعة مواضعَ أخرى
          * من الموقع، فيأتي من الخزن جاهزاً في أكثر الفتحات.
          *
          * و`alt` فارغةٌ عمداً: الاسمُ مكتوبٌ في العنوان تحته، ووصفُه هنا
          * يجعل قارئَ الشاشة يقوله مرّتين. */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={80}
          height={80}
          className="mx-auto h-20 w-20 rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,.22)]"
        />
        <h1 className="mt-3 text-2xl font-extrabold">المحطة التقنية</h1>
        <p className="mt-1 text-sm font-bold text-white/90">التقنية حق للجميع</p>
        <p className="mx-auto mt-3 max-w-xs text-[13px] leading-relaxed text-white/85">
          أين يتوفّر الوقود اليوم في الأنبار؟ — أصحابُ المحطات يُعلنون بأنفسهم،
          وأنت تختار مدينتك ونوع وقودك مرّةً واحدة، فيصلك إشعارٌ فور توفّره.
        </p>

        {/* ── «استخدموا التطبيق اليوم» بدل «متصلٌ الآن» ─────────────────
          *
          * «المتصلون الآن» عددُ نوافذِ الويب المفتوحةِ هذه اللحظة. وقد صارت
          * هذه الصفحةُ تعريفيّةً لا يجلس فيها أحد، فالرقمُ يقف عند واحد —
          * ورقمٌ يقول «١» في صفحةٍ تُقنع بأنّ للمنصّة ناساً يعمل ضدّ نفسه.
          *
          * والنقطةُ النابضةُ تبقى: العددُ **اليومَ**، حيٌّ يتغيّر، لا مجموعٌ
          * ساكنٌ منذ الانطلاق.
          *
          * وحتى يصل يُعرض «—» لا صفرٌ: صفرٌ يُقرأ خبراً — «لا أحدَ استعمله
          * اليوم» — وهو أسوأُ ما تقوله صفحةٌ غرضُها الإقناع. */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/15 py-3">
            <p className="flex items-center justify-center gap-1.5 text-2xl font-black leading-none tabular-nums">
              <span className="inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" />
              {num(stats?.appsToday || null)}
            </p>
            <p className="mt-1 text-[11px] font-bold text-white/80">استخدموا التطبيق اليوم</p>
          </div>
          <div className="rounded-2xl bg-white/15 py-3">
            <p className="text-2xl font-black leading-none tabular-nums">{num(visits)}</p>
            <p className="mt-1 text-[11px] font-bold text-white/80">زائراً منذ الانطلاق</p>
          </div>
        </div>
      </header>

      {/* ── أرقامُ المنصّة ────────────────────────────────────────────────
        *
        * وتُخفى كلُّها حتى تصل: صفرٌ يُقرأ خبراً — «لا محطات» — وهو أسوأُ من
        * فراغٍ يملأُه الرقمُ بعد نصف ثانية. */}
      {stats && (
        <section className="mt-4 grid grid-cols-3 gap-2">
          {[
            { v: stats.stations, label: 'محطة معتمدة' },
            { v: stats.subscribers, label: 'مشترك' },
            { v: stats.cities, label: 'مدينة مخدومة' },
          ].map((s) => (
            <div key={s.label} className="card p-3 text-center">
              <p className="text-lg font-extrabold leading-none tabular-nums text-brand-700">
                {num(s.v)}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">{s.label}</p>
            </div>
          ))}
        </section>
      )}

      {/* ── التحميل: المقصودُ الأوّلُ من الصفحة ───────────────────────── */}
      <section className="card mt-4 p-5">
        <h2 className="text-center text-base font-extrabold text-slate-800">حمّل التطبيق</h2>
        <p className="mt-1 text-center text-xs text-slate-500">
          مجاناً — بدون حساب، وبدون إعلانات مزعجة
        </p>
        {/* الشارتانِ بشعاري المتجرين الحقيقيّين — انظر `StoreBadges`. */}
        <div className="mt-4 flex gap-2.5">
          <PlayBadge />
          <AppStoreBadge />
        </div>

        {/* ── ولا بابَ إلى التطبيق في المتصفّح ─────────────────────────────
          *
          * كان هنا زرُّ «تصفّح المحطات الآن بلا تحميل». وأُلغي بطلبٍ صريح:
          * «هذه الميزة ألغِها، أريد أوجّه الناسَ على تحميل التطبيق».
          *
          * وثمنُه معلومٌ وقيل: سبعمئةٌ وشتّة مشتركين على الويب يفقدون مدخلَهم
          * من الصفحة الرئيسة. ولا يُغلق البابُ كلُّه — `?app=1` و`?view`
          * يدخلان، والروابطُ العميقة (`/schedule`، `/station/…`، `/dori`)
          * تعمل كما هي — لكنّ الصفحةَ لا تدلّ عليه.
          */}
      </section>

      {/* ── بوتا تيليجرام ────────────────────────────────────────────── */}
      <section className="card mt-4 p-5">
        <div className="flex items-center gap-2">
          <MessageIcon className="h-5 w-5 text-slate-400" />
          <h2 className="text-base font-bold">من تيليجرام مباشرةً</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          لمن لا يريد تحميل تطبيق — البوتُ يعمل داخل تيليجرام.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a
            href="https://t.me/muhtaonlinebot"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-50 text-xs font-bold text-brand-800"
          >
            <FuelIcon className="h-4 w-4" />
            بوت الوقود
          </a>
          <a
            href={`https://t.me/${WASH.bot}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-50 text-xs font-bold text-brand-800"
          >
            <CarIcon className="h-4 w-4" />
            بوت المغاسل
          </a>
        </div>
      </section>

      {/* ── بابُ أصحاب المحطات والمغاسل ──────────────────────────────── */}
      <section className="card mt-4 border-brand-100 p-5">
        <div className="flex items-center gap-2">
          <StoreIcon className="h-5 w-5 text-brand" />
          <h2 className="text-base font-bold">صاحبُ محطةٍ أو مغسلة؟</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          سجّل مجاناً لتظهر لمن يبحث عنك، وحدّث توفّرَ وقودك بضغطةٍ واحدة.
        </p>
        <div className="mt-3 space-y-2">
          <a href="/register/" className="btn-ghost w-full text-sm">
            <FuelIcon className="h-4 w-4" />
            سجّل محطة وقود — مجاناً
          </a>
          <a href="/wash/register/" className="btn-ghost w-full text-sm">
            <CarIcon className="h-4 w-4" />
            سجّل مغسلة سيارات
          </a>
        </div>
      </section>

      <div className="mt-5 flex items-center justify-center gap-4 text-[12px] font-semibold text-slate-500">
        <a href="/about/">من نحن</a>
        <span className="text-slate-300">·</span>
        <a href="/privacy/">الخصوصية</a>
        <span className="text-slate-300">·</span>
        <a href="/news/">الأخبار</a>
      </div>
    </main>
  );
}
