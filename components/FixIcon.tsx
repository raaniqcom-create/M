/** أيقوناتُ خدمات الصيانة.
 *
 *  رُسمت هنا ولم تُنسخ من المرجع البصريّ: لقطاتُ المنافس مرجعٌ وظيفيٌّ لا
 *  مادّةٌ تُؤخذ (بند ٢ من الوثيقة). وهي من عائلة أيقونات المنصّة نفسِها —
 *  خطٌّ بسُمك 1.7، أطرافٌ مدوّرة، `currentColor`، و24×24 — فتقف بجانب
 *  `components/icons.tsx` ولا تبدو غريبةً عنها.
 *
 *  والمفتاحُ عمودُ `fix_services.icon` في القاعدة. وخدمةٌ بأيقونةٍ لا رسمَ
 *  لها تأخذ المفتاحَ العامّ ولا تترك فراغاً.
 */

import type { ReactElement } from 'react';

type P = { className?: string };
const S = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** سطحة: قاطرةٌ بمنصّةٍ مائلةٍ وسيّارةٍ عليها. */
export function TowIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M2 17h3m14 0h3" />
      <circle cx="7.5" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
      <path d="M2 17v-3l7-4h4l3 3h4a2 2 0 0 1 2 2v2" />
      <path d="M9 10V7h3l2 3" />
    </svg>
  );
}

/** إطار: دائرتان متراكزتان وقضبان. */
export function TireIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.4" />
      <path d="M12 3v5.6M12 15.4V21M3 12h5.6M15.4 12H21" />
    </svg>
  );
}

/** بطارية بطرفَيها وشرارة. */
export function BatteryIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <rect x="2.5" y="8" width="19" height="11" rx="2" />
      <path d="M7 8V5.5h3V8M14 8V5.5h3V8" />
      <path d="M12.5 10.5 10 14h3l-1.5 3" />
    </svg>
  );
}

/** مضخّةُ وقود — تخصّ «نفاد وقود»، وتُميَّز عن أيقونة الوقود في القسم الآخر. */
export function JerryIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M4 7.5h9a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" />
      <path d="M6 7.5V5h5v2.5M5.5 11h6" />
      <path d="M14 10h3.2a1.8 1.8 0 0 1 1.8 1.8V17a1.6 1.6 0 0 0 3.2 0v-4.6L21 10" />
    </svg>
  );
}

/** مفتاحُ سيّارة — لخدمة فتح الباب. */
export function CarKeyIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <circle cx="8" cy="9" r="4.2" />
      <path d="M11 11.8 19 20M16.5 17.3l1.6-1.6M14.3 15.1l1.6-1.6" />
    </svg>
  );
}

/** شرارة — كهربائيّ سيّارات. */
export function SparkIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M13.5 2 4.5 13.4h6L9.8 22l9.2-11.6h-6.1L13.5 2Z" />
    </svg>
  );
}

/** مفتاحُ ربط — ميكانيكيّ. */
export function WrenchIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M15.6 3.6a5.5 5.5 0 0 0-6.9 6.9L3 16.2V21h4.8l5.7-5.7a5.5 5.5 0 0 0 6.9-6.9l-3.1 3.1-2.9-.6-.6-2.9 3.1-3.1Z" />
    </svg>
  );
}

/** محرّك. */
export function EngineIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M4 10h2V8h4l2 2h3v-2h3v3h2v5h-2v3h-5l-2-2H6v-2H4v-5Z" />
      <path d="M9 6h4" />
    </svg>
  );
}

/** عصا الجير. */
export function GearStickIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <circle cx="12" cy="4.5" r="2" />
      <path d="M12 6.5V18" />
      <path d="M7 18h10" />
      <path d="M7 18v2.5M17 18v2.5M12 18v2.5" />
    </svg>
  );
}

/** توربو — حلزون. */
export function TurboIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <circle cx="11" cy="13" r="6.5" />
      <circle cx="11" cy="13" r="2" />
      <path d="M11 6.5V3h7a3 3 0 0 1 0 6h-2.2" />
    </svg>
  );
}

/** دفع رباعيّ. */
export function FourWdIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <circle cx="5.5" cy="6" r="2.6" />
      <circle cx="18.5" cy="6" r="2.6" />
      <circle cx="5.5" cy="18" r="2.6" />
      <circle cx="18.5" cy="18" r="2.6" />
      <path d="M5.5 8.6v6.8M18.5 8.6v6.8M8.1 6h7.8M8.1 18h7.8" />
    </svg>
  );
}

/** جهازُ فحص. */
export function ScanIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <rect x="3" y="4" width="13" height="16" rx="2" />
      <path d="M6.5 8.5h6M6.5 12h6M6.5 15.5h3.5" />
      <path d="M19 9v6" />
    </svg>
  );
}

/** قطرةُ زيت. */
export function OilIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M12 3s5.5 6.3 5.5 10a5.5 5.5 0 1 1-11 0C6.5 9.3 12 3 12 3Z" />
    </svg>
  );
}

/** ندفةُ ثلج — تبريدٌ ومكيّف. */
export function SnowIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10" />
      <path d="M12 6l-2.2-2.2M12 6l2.2-2.2M12 18l-2.2 2.2M12 18l2.2 2.2" />
    </svg>
  );
}

/** تحذير — حادث. */
export function CrashIcon({ className }: P) {
  return (
    <svg {...S} className={className} aria-hidden="true">
      <path d="M10.3 3.3 1.9 18a1.7 1.7 0 0 0 1.5 2.6h17.2a1.7 1.7 0 0 0 1.5-2.6L13.7 3.3a1.7 1.7 0 0 0-3 0Z" />
      <path d="M12 9v4.5M12 17h.01" />
    </svg>
  );
}

const MAP: Record<string, (p: P) => ReactElement> = {
  tow: TowIcon,
  tire: TireIcon,
  battery: BatteryIcon,
  fuel: JerryIcon,
  key: CarKeyIcon,
  spark: SparkIcon,
  wrench: WrenchIcon,
  engine: EngineIcon,
  gear: GearStickIcon,
  turbo: TurboIcon,
  fourwd: FourWdIcon,
  scan: ScanIcon,
  oil: OilIcon,
  snow: SnowIcon,
  warning: CrashIcon,
};

/** أيقونةُ خدمةٍ بمفتاحها. ومفتاحٌ مجهولٌ يأخذ المفتاحَ العامّ. */
export function FixIcon({ name, className }: { name: string; className?: string }) {
  const C = MAP[name] ?? WrenchIcon;
  return <C className={className} />;
}
