import { PRODUCT_LABELS } from './products.ts';
import type { FuelProduct } from '@/types/database';

/** بطاقةُ Apple Wallet — محطاتُك القريبةُ على شاشة القفل.
 *
 *  ── ما تفعله البطاقةُ فعلاً ──────────────────────────────────────────────
 *
 *  **لا تُرسل إشعاراً.** iOS يراقب المواقعَ المكتوبةَ فيها **داخل الهاتف**،
 *  فإذا اقترب صاحبُه من أحدها عرض البطاقةَ على شاشة القفل بجملة `relevantText`.
 *  لا رنينَ ولا اهتزاز — معلومةٌ تنتظره حين يرفع الهاتف.
 *
 *  وهذا هو موضعُ قوّتها لا ضعفِها: **لا إذنَ موقعٍ يُطلب، ولا بطّاريّةَ
 *  تُستهلك، ولا يصلنا مكانُ أحد.** المراقبةُ كلُّها في الجهاز، ونحن لا نعرف
 *  أين هو — نعرف مدنَه التي اختارها بنفسه، ولا شيءَ غيرها.
 *
 *  ── وحدُّ العشرة ليس اختياراً ────────────────────────────────────────────
 *
 *  Apple تقبل **عشرةَ مواقعَ في البطاقة الواحدة**، لا أكثر. والرمادي وحدَها
 *  فيها ثماني عشرةَ محطة. فالاختيارُ إجباريّ، وقاعدتُه مكتوبةٌ في
 *  `pickLocations`: الأحدثُ خبراً أوّلاً، لأنّ من يقف أمام محطةٍ قيل عنها
 *  قبل ساعةٍ «فيها بانزين» يصدّقها، ومن قيل عنها أمس لا.
 *
 *  ── ولا يُكتب في البطاقة ما لا يُصدَّق ────────────────────────────────────
 *
 *  البطاقةُ تُقرأ **وصاحبُها واقفٌ أمام المضخّة**. فجملةٌ خاطئةٌ هنا أسوأُ من
 *  إشعارٍ خاطئ: هذا يُقرأ في الطريق وذاك يُقرأ بعد أن قُطع الطريق. فلا يُكتب
 *  إلّا ما يقوله `station_products_live` — متوفّرٌ، ومحطتُه معتمدةٌ ومفتوحةٌ
 *  الآن — ومعه ساعةُ آخر تحديث، صريحةً، ليحكم القارئُ بنفسه. */

/** حدُّ Apple: عشرةُ مواقعَ في البطاقة الواحدة. */
export const MAX_LOCATIONS = 10;

/** نصفُ قطر التنبيه بالأمتار — خمسُ مئة بطلب صاحب المنصّة.
 *
 *  والمنطقُ وراءها: سيّارةٌ على ستّين كم/س تقطع خمسَ مئة متر في ثلاثين ثانية،
 *  فالبطاقةُ تظهر قبل المضخّة بوقتٍ يكفي للانعطاف. ومئتان كانت تظهر بعد
 *  فواتها. */
export const NEAR_METRES = 500;

export interface PassStation {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  /** ما هو متوفّرٌ الآن — من `station_products_live` لا من الجدول الخام. */
  products: FuelProduct[];
  /** آخرُ تحديثٍ لأحدث منتجٍ فيها (ISO). */
  updated_at: string;
  /** **مصدرُ الخبر، ولا يُخلط بغيره.**
   *
   *  `live` — محطةٌ مسجّلةٌ أعلنت بنفسها أنّ الوقود عندها الآن.
   *  `scheduled` — اسمٌ في جدول التوزيع الرسميّ لليوم. مقرَّرٌ لا مؤكَّد.
   *
   *  والفرقُ بينهما ليس تفصيلاً: البطاقةُ تُقرأ وصاحبُها واقفٌ أمام المضخّة.
   *  فأن يُقال «متوفّر» عن مقرَّرٍ لم يصل بعدُ كذبةٌ يدفع ثمنَها بالوقوف في
   *  صفٍّ لا شيءَ في آخره — ويخسرها الناسُ ثقةً لا تُسترجع. */
  kind: 'live' | 'scheduled';
}

export interface PassLocation {
  latitude: number;
  longitude: number;
  relevantText: string;
}

const list = (products: FuelProduct[]): string =>
  products.map((p) => PRODUCT_LABELS[p] ?? p).join(' و');

/** الجملةُ التي تظهر على شاشة القفل. قصيرةٌ عمداً: شاشةُ القفل تقصّ.
 *
 *  والمقرَّرُ يُقال مقرَّراً: «حسب جدول اليوم» ليست زينةً بل حدُّ الوعد. */
export function relevantText(s: PassStation): string {
  if (!s.products.length) return s.name;
  const body = `${s.name} — ${list(s.products)}`;
  return s.kind === 'scheduled' ? `${body} (حسب جدول اليوم)` : body;
}

/** العشرةُ الذين يدخلون البطاقة.
 *
 *  ── ثلاثُ قواعدَ بترتيبها ────────────────────────────────────────────────
 *
 *  ١) **المؤكَّدُ قبل المقرَّر.** محطةٌ أعلنت بنفسها تسبق اسماً في الجدول،
 *     مهما تأخّر خبرُها. لأنّ خطأ «متوفّر» أغلى من فوات فرصة.
 *  ٢) **والأحدثُ خبراً داخل كلّ صنف.** خبرُ ساعةٍ يُصدَّق وخبرُ أمس لا.
 *  ٣) **ولكلّ مدينةٍ نصيبٌ محفوظ.** «كي نغطّي المحافظة كاملة» — ولو رُتّب
 *     بالأحدث وحدَه لَابتلعت الرمادي (ستٌّ وثلاثون محطة) العشرةَ كلَّها،
 *     وخرج صاحبُ الفلوجة ببطاقةٍ لا تنفعه في مدينته. فيُحجز لكلّ مدينةٍ
 *     اختارها **مقعدٌ على الأقلّ**، ثمّ تُملأ البقيّةُ بالأحدث.
 *
 *  وتُستبعد محطةٌ بلا إحداثيّاتٍ أو بلا وقود: موقعٌ يُنبّه عن لا شيءٍ هو
 *  الإزعاجُ بعينه — وهو ما بُنيت هذه الميزةُ كلُّها ضدَّه. */
export function pickLocations(
  stations: PassStation[],
  limit = MAX_LOCATIONS,
  /** مدنُ صاحب البطاقة — يُحجز لكلّ واحدةٍ مقعد. فارغةً: لا حجز. */
  cities: string[] = []
): PassLocation[] {
  const cap = Math.max(0, Math.min(limit, MAX_LOCATIONS));
  const rank = (s: PassStation) => (s.kind === 'live' ? 0 : 1);

  const eligible = stations
    .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.products.length > 0)
    .slice()
    .sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0;
    });

  const chosen: PassStation[] = [];
  const taken = new Set<string>();

  // أوّلاً: مقعدٌ لكلّ مدينةٍ اختارها، بترتيب اختياره — فأوّلُ مدنه أوّلُها حظّاً.
  for (const city of cities) {
    if (chosen.length >= cap) break;
    const first = eligible.find((s) => s.city === city && !taken.has(s.id));
    if (first) {
      chosen.push(first);
      taken.add(first.id);
    }
  }

  // ثمّ البقيّةُ بالترتيب العامّ.
  for (const s of eligible) {
    if (chosen.length >= cap) break;
    if (taken.has(s.id)) continue;
    chosen.push(s);
    taken.add(s.id);
  }

  // والعرضُ يعود إلى الترتيب العامّ: المقعدُ المحجوز يضمن الحضور لا الصدارة.
  chosen.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0;
  });

  return chosen.map((s) => ({
    latitude: s.lat,
    longitude: s.lng,
    relevantText: relevantText(s),
  }));
}

export interface PassOptions {
  passTypeIdentifier: string;
  teamIdentifier: string;
  serialNumber: string;
  authenticationToken: string;
  webServiceURL: string;
  stations: PassStation[];
  cities: string[];
  /** لحظةُ البناء — تُكتب في البطاقة ليعرف القارئُ عمرَ ما يقرأ. */
  now?: Date;
}

export interface PassJson {
  formatVersion: 1;
  passTypeIdentifier: string;
  teamIdentifier: string;
  serialNumber: string;
  organizationName: string;
  description: string;
  logoText: string;
  foregroundColor: string;
  backgroundColor: string;
  labelColor: string;
  webServiceURL: string;
  authenticationToken: string;
  maxDistance: number;
  locations: PassLocation[];
  generic: {
    headerFields: unknown[];
    primaryFields: unknown[];
    secondaryFields: unknown[];
    auxiliaryFields: unknown[];
    backFields: unknown[];
  };
}

const BAGHDAD = 'Asia/Baghdad';

function hhmm(d: Date): string {
  return d.toLocaleTimeString('en-GB', { timeZone: BAGHDAD, hour: '2-digit', minute: '2-digit' });
}

/** يبني `pass.json` كاملاً. دالّةٌ خالصةٌ بلا شبكةٍ ولا تشفير — فتُختبر. */
export function buildPass(o: PassOptions): PassJson {
  const now = o.now ?? new Date();
  const locations = pickLocations(o.stations, MAX_LOCATIONS, o.cities);
  const withFuel = o.stations.filter((s) => s.products.length > 0);

  return {
    formatVersion: 1,
    passTypeIdentifier: o.passTypeIdentifier,
    teamIdentifier: o.teamIdentifier,
    serialNumber: o.serialNumber,
    organizationName: 'المحطة التقنية',
    description: 'محطات الوقود القريبة منك',
    logoText: 'المحطة التقنية',
    // أخضرُ المنصّة نفسُه (brand) — البطاقةُ تُقرأ امتداداً للتطبيق لا شيئاً غريباً.
    backgroundColor: 'rgb(22,163,74)',
    foregroundColor: 'rgb(255,255,255)',
    labelColor: 'rgb(200,235,213)',
    webServiceURL: o.webServiceURL,
    authenticationToken: o.authenticationToken,
    maxDistance: NEAR_METRES,
    locations,
    generic: {
      headerFields: [
        { key: 'updated', label: 'آخر تحديث', value: hhmm(now) },
      ],
      primaryFields: [
        {
          key: 'count',
          label: 'محطات فيها وقودٌ الآن',
          // رقمٌ لاتينيٌّ دائماً — قاعدةُ الواجهة في هذه المنصّة.
          value: String(withFuel.length),
        },
      ],
      secondaryFields: [
        {
          key: 'cities',
          label: 'مدنك',
          value: o.cities.length ? o.cities.join(' · ') : 'كلّ المدن',
        },
      ],
      auxiliaryFields: [
        {
          key: 'watched',
          label: 'تُنبّهك عند',
          value: `${locations.length} محطة`,
        },
      ],
      backFields: [
        {
          key: 'how',
          label: 'كيف تعمل',
          value:
            'تظهر هذه البطاقة على شاشة القفل حين تقترب من محطةٍ فيها وقود. ' +
            'هاتفك وحده يعرف مكانك — لا يصلنا شيء، ولا نطلب إذن الموقع.',
        },
        {
          key: 'limit',
          label: 'لماذا عشر محطات فقط',
          value:
            'هذا حدُّ Apple للبطاقة الواحدة. نختار لك الأحدثَ خبراً في مدنك، ' +
            'وتتجدّد كلّما تغيّر الوقود.',
        },
        {
          key: 'stations',
          label: 'مؤكَّدٌ الآن',
          value: withFuel.filter((s) => s.kind === 'live').length
            ? withFuel
                .filter((s) => s.kind === 'live')
                .map((s) => `• ${s.name} (${s.city}) — ${list(s.products)}`)
                .join('\n')
            : 'لا توجد محطةٌ أعلنت وقوداً الآن في مدنك.',
        },
        {
          key: 'scheduled',
          label: 'مقرَّرٌ في جدول اليوم',
          value: withFuel.filter((s) => s.kind === 'scheduled').length
            ? withFuel
                .filter((s) => s.kind === 'scheduled')
                .map((s) => `• ${s.name} (${s.city}) — ${list(s.products)}`)
                .join('\n') + '\n\nهذه من جدول التوزيع الرسميّ — مقرَّرةٌ لا مؤكَّدة.'
            : 'لا شيءَ في جدول اليوم لمدنك.',
        },
        { key: 'app', label: 'التطبيق', value: 'muhta.online' },
      ],
    },
  };
}
