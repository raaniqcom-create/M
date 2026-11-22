import type { Metadata } from 'next';

/** «الصيانة التقنية» — قسمٌ لم يُعلَن بعد: لا فهرسة حتى يُرفع `fix_enabled`.
 *
 *  والعلمُ في القاعدة لا هنا، فلا يستطيع هذا الملفُّ قراءتَه وقتَ البناء
 *  (تصديرٌ ساكن). فتبقى `robots` مغلقةً حتى يُعلَن القسمُ ويُفتح بترحيلٍ
 *  يبدّل هذا السطر — خطوةٌ صغيرةٌ مقصودة: الفهرسةُ قرارٌ يُتّخذ مرّةً. */
export const metadata: Metadata = {
  title: 'الصيانة التقنية | المحطة التقنية',
  robots: { index: false, follow: false },
};

export default function FixLayout({ children }: { children: React.ReactNode }) {
  return children;
}
