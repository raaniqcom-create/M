import { PRODUCT_LABELS, PRODUCT_ORDER, TRAFFIC_COLORS, TRAFFIC_LABELS, activeTrafficLevel, expectedText, isExpectedLate, isListed, isOffered, isStaleOffer, productTrafficLevel, trafficSource } from '@/lib/products';
import { formatTime, isFresh, isOpenNow, openingLine, PERIOD_LABELS, runsOutLabel, statusNote } from '@/lib/hours';
import { agoLabel } from '@/lib/freshness';
import { SUSPENDED_LABEL, isSuspended, silentFor } from '@/lib/silence';
import type { StationWithStatus } from '@/types/database';
import { RouteButton } from './RouteButton';
import { OutOfCityCall } from './OutOfCityCall';
import { StarIcon } from './icons';
import { PhoneIcon } from './icons';

/** One station in the list.
 *
 *  Rebuilt after a user asked whether the card was crowded. It was, and the
 *  arithmetic said so: on a 390px screen the name row had 270px, of which two
 *  `shrink-0` pills and their gaps took 112px — 41% — leaving the name about
 *  158px and making it the only element that could shrink. So the longest
 *  station names were the ones truncated, while both pills repeated facts
 *  already on screen: the kind is a search filter, and "closed" was printed
 *  again three lines below from the same boolean.
 *
 *  Now the name owns its line. What a person came to find — the fuel — sits
 *  directly under it, and everything about opening hours is said once. */
function newestIsStale(newest: string | null): boolean {
  return !!newest && !isFresh(newest);
}

export function StationCard({
  station,
  isFavorite,
  onToggleFavorite,
  tinted = false,
  fromCity,
}: {
  station: StationWithStatus;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  /** منطلقُ رحلةٍ صرّح بها القارئ — يسبق مدينته المحفوظة في بوّابة الرقم.
   *  يمرّره مساعدُ الطريق وحدَه: من اختار «من أين تنطلق» قال مدينته للتوّ. */
  fromCity?: string | null;
  /** Every other card sits on a faint green wash so a long list stays
   *  readable without drawing a divider between each pair. */
  tinted?: boolean;
}) {
  const byProduct = new Map(station.products.map((p) => [p.product, p]));
  const open = isOpenNow(station);
  const level = activeTrafficLevel(station, station.traffic);
  // Says something in both directions now. It used to appear only when the
  // station was shut, so the line vanished exactly when the station was worth
  // driving to — and «تغلق بعد 20 دقيقة» is the one fact that changes a
  // decision at the end of the day.
  const status = statusNote(station);
  const when = openingLine(station);

  // Three states the old card collapsed into one sentence, and got wrong in
  // both directions: it printed «لم تُحدَّث حالة الوقود بعد» for a *closed*
  // station whose data was minutes old (a false claim about reporting, not
  // about hours), and printed nothing at all — a silent gap — for an open
  // station whose data had gone stale. They are separate facts now.
  const rows = PRODUCT_ORDER.map((p) => byProduct.get(p)).filter(Boolean);
  // أحدث لمسة على اللوح — لا «هل لديه ما يُعلن».
  //
  // كان المقياس everReported = ثمّة متوفر أو متوقع، فمحطةٌ حدّثت قبل أربع ساعات
  // وأفرغت منتجاتها تُقال لها «لم تُحدَّث حالة الوقود بعد». وهي حدّثت، وأخبرت
  // بالصدق أن لا شيء لديها — فعوقبت على صدقها بنصٍّ يتّهمها بالإهمال.
  const newest = rows.reduce<string | null>(
    (a, r) => (r!.updated_at && (!a || r!.updated_at > a) ? r!.updated_at : a),
    null
  );
  // المعلن القديم يُقال ولا يُحذف.
  //
  // كان يُسقَط من العرض تماماً، فتضيع المعلومة كلها ويظهر بدلها سطرٌ عامّ «آخر
  // تحديث قديم». وصفحة المحطة كانت تعرضه أخضرَ كأنه اليوم — فالسطحان يقولان
  // شيئين مختلفين عن المحطة نفسها. والصواب بينهما: يُعرض ما أُعلن مع عمره
  // صريحاً، فلا يُخدع القارئ ولا يُحرَم خبراً قد ينفعه.
  // هل ما يُعرض كلّه خبرٌ فات عمره؟ يُقال مرّةً في عنوان الصفّ لا على كل شارة.
  const isStale = newestIsStale(newest);
  const shown = PRODUCT_ORDER.filter((product) => isListed(byProduct.get(product)));
  // ٧٢ ساعةً بلا نشر: البطاقةُ كلُّها رماديّة وسطرٌ أحمر — أداةُ حرصٍ لصاحبها.
  const suspended = isSuspended(station);

  return (
    <article
      className={`card p-3 ${
        suspended
          ? 'border-slate-200 bg-slate-100'
          : tinted
            ? 'border-brand-100 bg-brand-50/60'
            : ''
      }`}
      data-suspended={suspended ? '' : undefined}
    >
      {suspended && (
        // الشارةُ الحمراء خارج الجزء المرمَّد: filter على الأب يبتلع أبناءه كلَّهم.
        <p className="mb-2 rounded-lg bg-white px-2 py-1 text-[11.5px] font-extrabold text-traffic-red">
          {SUSPENDED_LABEL} <span className="font-bold text-red-400">· {silentFor(station)}</span>
        </p>
      )}
      <div className={suspended ? 'grayscale opacity-60' : undefined}>
      {/* صفّان للقراءة، ثم صفٌّ واحد للفعل.
        *
        *  كانت الأفعال الثلاثة عموداً على اليسار: أزرارٌ مربّعة بلا أسماء،
        *  وبينها فراغٌ لأن صفوف النصّ يمينها أقصر منها. فصارت صفّاً واحداً
        *  بمستوى خطٍّ واحد، ولكلٍّ اسمُه — وأيقونةٌ بلا اسمٍ تُخمَّن، والتخمين
        *  يُبقي الإصبع معلّقاً. */}

      <div className="grid grid-cols-[1fr_auto] items-start gap-x-3">
        {/* الاسم كاملاً ولو لفّ سطرين.
            «محطة وقود الصابرين المشـ…» ليست محطةً يعرفها أحد. والقصّ
            يقع دائماً على الأسماء الطويلة — وهي أسماء المحطات المشيدة
            الحقيقية، لا الاستثناء. */}
        <h2 className="text-[15px] font-bold leading-snug">{station.name}</h2>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
            when.tone === 'closed'
              ? 'bg-slate-100 text-slate-600'
              : when.tone === 'soon'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-brand-100 text-brand-900'
          }`}
        >
          {when.badge}
        </span>

        <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-500">
          {station.city} — {station.address}
          {station.distanceKm !== undefined && (
            <span className="text-slate-400"> · {station.distanceKm.toFixed(1)} كم</span>
          )}
        </p>
        {/* الجواب المباشر، بخطٍّ يُقرأ: «تفتح الساعة 6:00 صباحاً» أو
            «تغلق الساعة 9:00 مساءً» أو «تغلق بعد 25 دقيقة» حين تقترب. */}
        <span
          className={`shrink-0 text-[11px] font-bold ${
            when.tone === 'soon'
              ? 'text-amber-800'
              : when.tone === 'closed'
                ? 'text-slate-500'
                : 'text-brand-700'
          }`}
        >
          {when.detail}
        </span>
      </div>

      {/* المنتجات — بعرض البطاقة، فلا يقصّها عمودٌ ضيّق */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <span className="text-[10px] font-medium text-slate-400">
          المنتجات{isStale ? ' — آخر إعلان قديم' : ''} :
        </span>
        {level && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[9.5px] font-bold ${TRAFFIC_COLORS[level].bg} ${TRAFFIC_COLORS[level].text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${TRAFFIC_COLORS[level].dot}`} />
            {TRAFFIC_LABELS[level]}
          </span>
        )}
        {shown.length === 0 ? (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
            {!newest ? 'لم تُحدَّث بعد' : 'لا يوجد الآن'}
          </span>
        ) : (
          shown.map((product) => {
            const row = byProduct.get(product)!;
            const inStock = isOffered(station, row);
            const stale = isStaleOffer(row);
            // طابورُ هذا المنتج بعينه إن قاله صاحبُ المحطة — على الخضراء وحدَها.
            const queue = inStock ? productTrafficLevel(station, row) : null;
            return (
              <span
                key={product}
                className={`px-2 py-0.5 text-[10px] font-bold ${
                  inStock
                    ? 'inline-flex flex-col items-center rounded-lg bg-brand-100 leading-tight text-brand-900'
                    : stale || isExpectedLate(row.expected_at)
                      ? 'rounded-full bg-slate-100 text-slate-500'
                      : 'rounded-full bg-amber-50 text-amber-700'
                }`}
              >
                {/* عمرُ الإعلان فوق كلّ شريحةٍ خضراء — «قبل ٥ دقائق» يقول
                    للسائق إن كان الخبرُ خبرَ هذه الساعة أم خبرَ الصباح. */}
                {inStock && (
                  <span className="text-[8.5px] font-normal text-brand-700">{agoLabel(row.updated_at)}</span>
                )}
                {PRODUCT_LABELS[product]}
                {/* موعدُ النفاد يُقرأ مع الشريحة الخضراء وحدَها: بعد مروره
                    يسقط المنتج من isOffered فلا شريحةَ أصلاً. */}
                {inStock && row.runs_out_at && (
                  <span className="font-normal"> · حتى {runsOutLabel(row.runs_out_at)}</span>
                )}
                {queue && (
                  <span className={`font-normal ${TRAFFIC_COLORS[queue].text}`}>
                    {' '}· <span className={`inline-block h-1.5 w-1.5 rounded-full align-middle ${TRAFFIC_COLORS[queue].dot}`} /> {TRAFFIC_LABELS[queue]}
                  </span>
                )}
                {stale && !row.expected_at && (
                  <span className="font-normal"> · {agoLabel(row.updated_at)}</span>
                )}
                {/* والجملةُ كلُّها من `expectedText` — بحارس التأخّر وترجيحِ
                    الساعة على الفترة. وكانت تُركَّب هنا بيدها، وفي ثلاثة
                    أسطحٍ أخرى، وكلٌّ يُعيد كتابةَ الحارس. */}
                {!inStock && row.expected_at && <span> · {expectedText(row)}</span>}
              </span>
            );
          })
        )}
      </div>

      {/* ثلاثة أفعالٍ بمستوى خطٍّ واحد، ولكلٍّ اسمُه */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5">
        {onToggleFavorite ? (
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? 'محطتك المفضلة — اضغط لإلغائها' : 'اجعلها محطة مفضلة ليصلك إشعارها'}
            title={isFavorite ? 'محطتك المفضلة — يصلك إشعارها' : 'اجعلها مفضلة ليصلك إشعار توفّر الوقود'}
            className={`press flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[10px] font-bold ${
              isFavorite
                ? 'bg-brand-50 text-traffic-yellow'
                : 'text-slate-500 active:bg-slate-50'
            }`}
          >
            <span key={String(isFavorite)} className={isFavorite ? 'star-pop' : undefined}>
              <StarIcon filled={isFavorite} />
            </span>
            {/* الزرّ يقول ما سيحدث حين لا تكون متابَعة، وما هو قائمٌ حين
                تكون. وزرٌّ يصف حالةً وهو دعوةٌ للفعل يُربك الإصبع. */}
            {isFavorite ? 'محطتك المفضلة' : 'اجعلها محطة مفضلة'}
          </button>
        ) : (
          <span />
        )}

        <RouteButton
          compact
          lat={station.lat}
          lng={station.lng}
          stationId={station.id}
          stationName={station.name}
        />

        {/* الاتصال يخضع للدوام: رقمٌ يرنّ في بيتٍ نائم ليس خدمةً لأحد.
            ويبقى مكانه فيقول متى يعمل، بدل أن يختفي فيُظنّ أن لا رقم لها. */}
        {station.phone ? (
          open ? (
            <a
              href={`tel:${station.phone}`}
              className="flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[10px] font-bold text-brand-700 active:bg-brand-50"
            >
              <PhoneIcon className="h-4 w-4" />
              الاتصال بالمحطة
            </a>
          ) : (
            <span
              title={`الاتصال متاح عند الفتح ${formatTime(station.opens_at)}`}
              className="flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[10px] font-bold text-slate-300"
            >
              <PhoneIcon className="h-4 w-4" />
              الاتصال بالمحطة
            </span>
          )
        ) : (
          <span className="flex min-h-[34px] items-center justify-center text-[10px] text-slate-300">
            لا رقم معلن
          </span>
        )}
      </div>

      {/* شريطٌ أسفل البطاقة، وحدُه. لا يُمسّ تخطيطها ولا ترتيبها — ولا يظهر
          إلا لمن يستحقّه: مسافرٌ إلى محطةٍ تُخفي رقمها. */}
      <OutOfCityCall
        stationId={station.id}
        stationCity={station.city}
        phoneHidden={station.phone_hidden}
        fromCity={fromCity}
      />

      <p className="sr-only">
        {status.text} · المتوفر:{' '}
        {PRODUCT_ORDER.filter((p) => byProduct.get(p)?.is_available)
          .map((p) => PRODUCT_LABELS[p])
          .join('، ') || 'لا شيء'}
      </p>
      </div>
    </article>
  );
}
