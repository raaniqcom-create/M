'use client';

import { APP_STORE_URL, PLAY_STORE_URL } from '@/lib/stores';

/** شارتا المتجرين بشعاريهما الحقيقيّين.
 *
 *  ── لماذا لا أيقونةً عامّة ───────────────────────────────────────────────
 *
 *  «ضع شعاراً حقيقيّاً لجوجل بلاي وآيفون» — صاحبُ المنصّة. وكانت الصفحةُ تعرض
 *  رسمَ تفّاحةٍ خطّيّاً ورسمَ روبوتٍ من طقم أيقونات الموقع. وهما يقولان
 *  «أندرويد» و«آبل»، ولا يقولان **«هذا تطبيقٌ منشورٌ في المتجر»** — وتلك هي
 *  الرسالةُ كلُّها في صفحةٍ غرضُها التحميل.
 *
 *  ── وكيف بُنيت ──────────────────────────────────────────────────────────
 *
 *  الشعارانِ مرسومانِ هنا مساراتِ SVG — لا صورتانِ تُحمَّلان من خادمٍ آخر:
 *  الموقعُ تصديرٌ ساكن، والربطُ الساخنُ بأصول جوجل وآبل يخالف إرشادَيهما
 *  ويسقط يوم يتبدّل مسارُهما.
 *
 *  والنصُّ HTML لا SVG كي يتشكّل العربيُّ بخطّ الصفحة نفسِه — ونصٌّ داخل
 *  `<text>` في SVG يصل مقطّعاً على متصفّحٍ لا يحمل الخطّ.
 *
 *  والصياغةُ صياغةُ الشارتين الرسميّتين معرَّبةً كما تُصدرهما آبل وجوجل
 *  بالعربيّة. ومن أراد الملفّاتِ الرسميّةَ بعينها يُنزّلها من صفحتَي العلامة
 *  ويضعها في `public/`، فتحلّ محلّ هذا بسطرين. */

const Frame = ({
  href,
  children,
  label,
}: {
  href: string;
  children: React.ReactNode;
  label: string;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={label}
    className="flex min-h-[54px] flex-1 items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-white transition-transform duration-150 active:scale-[0.98]"
  >
    {children}
  </a>
);

/** شعارُ Google Play — المثلّثُ بألوانه الأربعة. */
export function PlayBadge() {
  return (
    <Frame href={PLAY_STORE_URL} label="حمّل التطبيق من Google Play">
      <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7 shrink-0">
        <path d="M3.06 3.004a1.5 1.5 0 0 0-.06.43v17.132c0 .16.02.312.06.43l8.94-8.996-8.94-8.996z" fill="#00c3ff" />
        <path d="M4.47 2.514c-.587-.33-1.207-.08-1.41.49l8.94 8.996 3.3-3.3-10.83-6.186z" fill="#00d365" />
        <path d="M3.06 20.996c.203.57.823.82 1.41.49l10.83-6.186-3.3-3.3-8.94 8.996z" fill="#ff3a44" />
        <path d="m15.3 15.3-3.3-3.3 3.3-3.3 3.87 2.19c.9.51.9 1.71 0 2.22l-3.87 2.19z" fill="#ffd500" />
      </svg>
      <span className="min-w-0 text-start leading-tight">
        <span className="block text-[9.5px] font-medium text-white/75">احصل عليه من</span>
        <span className="block text-[15px] font-bold">Google Play</span>
      </span>
    </Frame>
  );
}

/** شعارُ App Store — علامةُ آبل. */
export function AppStoreBadge() {
  return (
    <Frame href={APP_STORE_URL} label="حمّل التطبيق من App Store">
      <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7 shrink-0" fill="currentColor">
        <path d="M17.05 12.54c-.03-2.62 2.14-3.87 2.23-3.93-1.21-1.78-3.1-2.02-3.78-2.05-1.61-.16-3.14.95-3.95.95-.82 0-2.07-.92-3.4-.9-1.75.03-3.37 1.02-4.27 2.59-1.81 3.15-.46 7.82 1.31 10.37.86 1.26 1.89 2.66 3.24 2.61 1.3-.05 1.8-.84 3.37-.84s2.02.84 3.4.82c1.4-.03 2.29-1.28 3.14-2.54.99-1.45 1.4-2.86 1.42-2.93-.03-.01-2.72-1.04-2.75-4.14z" />
        <path d="M14.9 4.9c.72-.87 1.2-2.09 1.07-3.3-1.04.05-2.29.69-3.03 1.56-.67.78-1.25 2.01-1.1 3.2 1.16.09 2.34-.59 3.06-1.46z" />
      </svg>
      <span className="min-w-0 text-start leading-tight">
        <span className="block text-[9.5px] font-medium text-white/75">تنزيل من</span>
        <span className="block text-[15px] font-bold">App&nbsp;Store</span>
      </span>
    </Frame>
  );
}
