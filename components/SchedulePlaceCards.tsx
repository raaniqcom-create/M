'use client';

import { useEffect, useMemo, useState } from 'react';
import { SkelCards } from './Skeleton';
import {
  applyOverrides,
  baghdadDate,
  buildBoard,
  loadBoardStations,
  loadOverrides,
  loadSchedule,
  type BoardRow,
} from '@/lib/scheduleData';
import { PRODUCT_LABELS, PRODUCT_ORDER } from '@/lib/products';
import { placeHref, shortAddress } from '@/lib/scheduleRoute';
import type { FuelProduct } from '@/types/database';

/** محطاتُ جدول التوزيع التي ليست على المنصّة — بطاقاتٌ بين بطاقات المحطات.
 *
 *  «اريد ظهور المحطات الموجودة بالجدول لنفس المدينة لكن بلون برتقالي كاشارة
 *   انها غير موجودة بالمنصة» — صاحبُ المنصّة، ٢ تشرين الأوّل ٢٠٢٦.
 *
 *  ── واللونُ يقول ما لا يقوله الموضع ─────────────────────────────────────
 *
 *  هذه البطاقاتُ تقف في القائمة نفسِها التي فيها محطاتٌ أكّدت وقودَها بنفسها،
 *  والقارئُ يمسح القائمةَ بعينه ولا يقرأ كلَّ سطر. فالفرقُ يجب أن يُرى قبل أن
 *  يُقرأ: برتقاليٌّ كامل — حافّةً وأرضيّةً وشارة — لا أخضرُ ولا أبيض.
 *
 *  **وبرتقاليٌّ لا كهرمانيّ**: الكهرمانيُّ (`amber`) لونُ شارة «متوقّع» في
 *  بطاقات المحطات وفي قسم «يصلها الوقود لاحقاً». ولو أخذته هذه لَقُرئت
 *  «محطةٌ مسجّلةٌ يصلها لاحقاً» — وهو بعينه ما لا نقوله.
 *
 *  ── والجملةُ تُكتب ولا يُكتفى باللون ───────────────────────────────────
 *
 *  لونٌ وحدَه لا يصل من لا يميّز الألوان، ولا من يقرأ بقارئ شاشة. فالسطرُ
 *  «المحطة غير موجودة في المنصة» مكتوبٌ في كلّ بطاقة، فوقَ الاسم لا تحته:
 *  التحفّظُ قبل الدعوى لا بعدها.
 *
 *  ── وما لا يدخل ────────────────────────────────────────────────────────
 *
 *  **المسجّلة**: `buildBoard` تدمج صفَّ الجدول في بطاقة صاحبها حين يُطابَق،
 *  فيصير `source: 'station'`. فلا يبقى هنا إلا ما لا بطاقةَ له أصلاً.
 *  **والموسوم** (مولّدات · خطّ تصدير): حمولةٌ لا تصير وقوداً في خزّان سيّارة،
 *  وبطاقةٌ في قائمة «أين أُعبّئ» دعوةٌ إلى الذهاب.
 *  **و«نفد»**: علامةُ المشغّل تقول إنّه انتهى، وبطاقةٌ برتقاليّةٌ تحته تدعو
 *  إلى طريقٍ لا وقودَ في آخره.
 *  **والغد**: هذه قائمةُ «الآن»، وجدولُ الغد له شاشتُه وصفحتُه.
 *
 *  ── ولا نداءَ جديداً على الشبكة ────────────────────────────────────────
 *
 *  `loadSchedule` و`loadOverrides` و`loadBoardStations` كلُّها محفوظةٌ بوعدٍ
 *  واحدٍ لكلّ يوم في `lib/scheduleData.ts`. و`TomorrowScreen` مركَّبةٌ في
 *  `app/layout.tsx` فتطلبها في كلّ فتحةِ صفحة — فنداءُ هذه الشاشةِ يلتحق
 *  بوعدٍ قائمٍ ولا يفتح ثانياً. */

/** محطةٌ واحدة: صفوفُها مجموعة، فمحطةٌ يصلها وقودان بطاقةٌ لا بطاقتان. */
interface Place {
  key: string;
  name: string;
  city: string | null;
  address: string | null;
  href: string;
  products: FuelProduct[];
}

function toPlaces(rows: BoardRow[]): Place[] {
  const map = new Map<string, Place>();
  for (const r of rows) {
    if (r.source !== 'channel') continue; // مسجّلةٌ لها بطاقتُها
    if (r.purpose) continue; // مولّداتٌ أو خطُّ تصدير
    if (r.state === 'out') continue; // علامةُ المشغّل: انتهى
    const key = `${r.name}|${r.city ?? ''}`;
    const had = map.get(key);
    if (had) {
      if (!had.products.includes(r.product)) had.products.push(r.product);
      continue;
    }
    map.set(key, {
      key,
      name: r.name,
      city: r.city,
      address: shortAddress(r),
      href: placeHref(r),
      products: [r.product],
    });
  }
  // وترتيبُ الوقود ترتيبُ `PRODUCT_ORDER` نفسُه في كلّ سطحٍ من المنصّة.
  for (const p of map.values()) {
    p.products.sort((a, b) => PRODUCT_ORDER.indexOf(a) - PRODUCT_ORDER.indexOf(b));
  }
  return [...map.values()];
}

export function SchedulePlaceCards({
  cities,
  product,
  query,
}: {
  /** مدنُ القارئ — و`null` تعني الأنبارَ كلَّها (زرُّ «اعرض كل الأنبار»). */
  cities: string[] | null;
  /** المنتجُ المضغوط في شريط التصفية، إن ضُغط. */
  product: FuelProduct | null;
  query: string;
}) {
  const [rows, setRows] = useState<BoardRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const day = baghdadDate();
        const schedule = await loadSchedule();
        // ولا يُدفع استعلامُ المحطات إن لم يكن ليومنا صفٌّ أصلاً.
        if (!schedule.some((r) => r.for_date === day)) {
          if (alive) setRows([]);
          return;
        }
        const stations = await loadBoardStations(day, schedule);
        const built = applyOverrides(
          buildBoard(schedule, stations, day),
          await loadOverrides(),
          day
        );
        if (alive) setRows(built);
      } catch {
        // الجدولُ زيادةٌ على القائمة لا شرطٌ لها: فشلُ جلبه يُخفي هذه البطاقات
        // ولا يمسّ بطاقاتِ المحطات فوقها.
        if (alive) setRows([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const places = useMemo(() => {
    if (!rows) return [];
    const q = query.trim();
    return toPlaces(rows).filter((p) => {
      if (cities && (!p.city || !cities.includes(p.city))) return false;
      if (product && !p.products.includes(product)) return false;
      if (q && !(p.name.includes(q) || (p.city ?? '').includes(q) || (p.address ?? '').includes(q)))
        return false;
      return true;
    });
  }, [rows, cities, product, query]);

  if (rows === null) return <SkelCards n={4} />;
  if (!places.length) return null;

  return (
    <section aria-label="محطات من جدول التوزيع غير مسجّلة في المنصّة" className="space-y-3">
      {places.map((p) => (
        <article
          key={p.key}
          className="rounded-2xl border border-orange-200 bg-orange-50/70 p-3 shadow-soft"
        >
          {/* التحفّظُ فوقَ الاسم: من قرأ الاسمَ أوّلاً قرأه محطةً كغيرها. */}
          <p className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-orange-700">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-orange-500" />
            المحطة غير موجودة في المنصة
          </p>

          <h3 className="mt-1 text-[14px] font-extrabold leading-snug text-orange-900">{p.name}</h3>

          <ul className="mt-1.5 flex flex-wrap gap-1">
            {p.products.map((k) => (
              <li
                key={k}
                className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800"
              >
                {PRODUCT_LABELS[k]}
              </li>
            ))}
          </ul>

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[11.5px] font-bold text-orange-900/70">
              {p.city}
              {p.address ? <span className="font-normal"> · {p.address}</span> : null}
            </p>
            <a
              href={p.href}
              className="shrink-0 rounded-lg border border-orange-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-orange-800"
            >
              العنوان الكامل
            </a>
          </div>

          {/* ولا يُدَّعى توفّرٌ: الجدولُ يقول «يصلها»، ولا أحدَ أكّد أنّه الآن. */}
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-orange-900/60">
            أُعلن وقودُها في جدول التوزيع اليوم، ولا نعلم أنّه متاحٌ الآن — لا أحدَ أكّده.
          </p>
        </article>
      ))}
    </section>
  );
}
