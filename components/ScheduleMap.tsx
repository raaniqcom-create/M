'use client';

import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { PRODUCT_LABELS, PRODUCT_ORDER } from '@/lib/products';
import { ANBAR_CENTER, ANBAR_ZOOM } from '@/lib/cities';
import { placeHref, routeFor, shortAddress } from '@/lib/scheduleRoute';
import { RouteButton } from './RouteButton';
import type { BoardRow } from '@/lib/board';

/** جدولُ التوزيع على الأرض — «وأين هي؟».
 *
 *  ── ولماذا خريطةٌ أصلاً ──────────────────────────────────────────────────
 *
 *  لأنّ أكثرَ ما في الجدول محطاتٌ ليست على المنصّة: اسمٌ وعنوانٌ مختصرٌ بين
 *  قوسين، لا صفحةَ محطةٍ تُفتح لها ولا رقمَ يُتّصل به. والجدولُ يجيب «ماذا
 *  يصل»، ولا يجيب «من أيِّ طريقٍ أمرّ بها».
 *
 *  والإحداثيّةُ موجودةٌ أصلاً: `routeFor` تأخذها من المحطة المسجّلة إن كانت
 *  مسجّلة، وإلّا من مساعد الطريق (٢٤٨ نقطةً في الأنبار) بحارسَي الدرجة
 *  والمدينة — وتردّ `null` حين تشكّ. فلا يُخمَّن هنا شيء: ما لا إحداثيَّ له لا
 *  دبّوسَ له، **وطريقٌ إلى المكان الخطأ أسوأُ من لا طريق**.
 *
 *  ── وثلاثةٌ لا تدخل ──────────────────────────────────────────────────────
 *
 *  **الموسومُ** (مولّدات · خطّ تصدير): الدبّوسُ على خريطةِ سَوقٍ أمرٌ بالذهاب،
 *  وهذان حمولتان لا تصيران وقوداً في خزّان سيّارة. يبقيان في الجدول حيث
 *  تشرحهما شارتُهما، ويُحجبان عن الخريطة حيث لا شارحَ لهما.
 *  **وما لا إحداثيَّ له.** و«نفد» يبقى رماديّاً ولا يُمحى — مبدأُ اللوحة نفسُه.
 *
 *  ── واللونُ يقول «من»، والملءُ يقول «هل أُكِّد» ──────────────────────────
 *
 *  قاعدةُ `BranchMap` حرفيّاً: فيبقى الفرقُ مقروءاً في التدرّج الرماديّ، ولمن
 *  لا يميّز الألوان، ولا يدخل المنصّةَ لونٌ سادس. */

const GREEN = '#16a34a';
const AMBER = '#d97706';
const GREY = '#94a3b8';

/** قطرةُ `StationMap` نفسُها — فخريطةُ «أين الوقود الآن» وخريطةُ «أين يصل»
 *  تُقرآن بعينٍ واحدة. والمفرَّغُ: بياضٌ في الجسم وحدُّه باللون. */
function pinIcon(color: string, hollow: boolean) {
  return L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
    html: `<div style="width:30px;height:30px;display:flex;align-items:center;justify-content:center">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="${hollow ? '#fff' : color}" stroke="${hollow ? color : '#fff'}" stroke-width="${hollow ? 2 : 1.5}">
        <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>
        <circle cx="12" cy="10" r="3" fill="${hollow ? color : '#fff'}" stroke="none"/>
      </svg>
    </div>`,
  });
}

const LEGEND: [string, boolean, string][] = [
  [GREEN, false, 'المنصّة أكّدت وصولَه'],
  [GREEN, true, 'محطةُ منصّةٍ وعدت ولم تؤكّد'],
  [AMBER, true, 'جدول التوزيع — غير مؤكَّد الآن'],
  [GREY, false, 'نفد'],
];

interface Pin {
  key: string;
  name: string;
  city: string | null;
  address: string | null;
  href: string;
  stationId: string | null;
  lat: number;
  lng: number;
  /** لها صفٌّ من لوحة محطةٍ مسجّلة — فاللونُ أخضر. */
  live: boolean;
  /** أقوى ما يُقال عنها في هذا اليوم. */
  state: 'arrived' | 'expected' | 'out';
  rows: BoardRow[];
}

const RANK = { arrived: 0, expected: 1, out: 2 } as const;

/** صفوفُ اللوحة ← دبابيس: صفٌّ لكلّ منتج، ودبّوسٌ لكلّ محطة.
 *
 *  ولولا الجمعُ لَرُكّبت ثلاثةُ دبابيسَ على إحداثيٍّ واحدٍ لمحطةٍ يصلها ثلاثةُ
 *  منتجات — فتُقرأ ثلاثَ محطات، ولا يُفتح من فوقها إلّا الأخير. */
function toPins(rows: BoardRow[]): Pin[] {
  const map = new Map<string, Pin>();
  for (const r of rows) {
    if (r.purpose) continue;
    const at = routeFor(r);
    if (!at) continue;
    const key = `${r.name}|${r.city ?? ''}`;
    const had = map.get(key);
    if (had) {
      had.rows.push(r);
      had.live = had.live || r.source === 'station';
      had.stationId = had.stationId ?? r.stationId;
      if (RANK[r.state] < RANK[had.state]) had.state = r.state;
      continue;
    }
    map.set(key, {
      key,
      name: r.name,
      city: r.city,
      address: shortAddress(r),
      href: placeHref(r),
      stationId: r.stationId,
      lat: at.lat,
      lng: at.lng,
      live: r.source === 'station',
      state: r.state,
      rows: [r],
    });
  }
  return [...map.values()];
}

function FitToPins({ pins }: { pins: Pin[] }) {
  const map = useMap();
  useEffect(() => {
    if (!pins.length) return;
    map.fitBounds(
      L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])).pad(0.25),
      { maxZoom: 13 }
    );
  }, [pins, map]);
  return null;
}

export default function ScheduleMap({ rows }: { rows: BoardRow[] }) {
  const pins = useMemo(() => toPins(rows), [rows]);
  const hidden = useMemo(
    () => rows.filter((r) => !r.purpose && !routeFor(r)).length,
    [rows]
  );

  return (
    <div>
      <MapContainer
        center={ANBAR_CENTER}
        zoom={ANBAR_ZOOM}
        scrollWheelZoom
        className="h-[55vh] w-full rounded-2xl"
        style={{ zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToPins pins={pins} />

        {pins.map((p) => (
          <Marker
            key={p.key}
            position={[p.lat, p.lng]}
            icon={pinIcon(
              p.state === 'out' ? GREY : p.live ? GREEN : AMBER,
              p.state === 'expected'
            )}
          >
            <Popup>
              <div className="min-w-[190px] text-right">
                <p className="text-[12.5px] font-extrabold text-slate-900">{p.name}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {p.city}
                  {p.address ? ` · ${p.address}` : ''}
                </p>

                {/* المنتجاتُ بترتيب `PRODUCT_ORDER` نفسِه، وكلُّ واحدٍ بحالته:
                    محطةٌ يصلها كازٌ ونفد بانزينُها تُقرأ سطرين لا سطراً. */}
                <ul className="mt-1.5 space-y-0.5">
                  {PRODUCT_ORDER.filter((k) => p.rows.some((r) => r.product === k)).map((k) => {
                    const r = p.rows.find((x) => x.product === k)!;
                    return (
                      <li key={k} className="text-[11.5px] font-bold">
                        <span className={r.state === 'out' ? 'text-slate-400 line-through' : 'text-slate-700'}>
                          {PRODUCT_LABELS[k]}
                        </span>
                        <span
                          className={`mr-1 font-extrabold ${
                            r.state === 'arrived'
                              ? 'text-brand-700'
                              : r.state === 'out'
                                ? 'text-slate-400'
                                : 'text-amber-700'
                          }`}
                        >
                          {r.state === 'arrived' ? 'وصل ✓' : r.state === 'out' ? 'نفد' : 'متوقّع'}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {/* ── والتحفّظُ في الفقاعة لا في ذيل الصفحة ────────────────
                    من ضغط دبّوساً لا يقرأ سطراً أسفلَ شاشةٍ لا يراها. */}
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                  {p.live
                    ? 'محطةٌ مسجّلةٌ في المنصّة — تُحدّث حالتَها بنفسها.'
                    : 'أُعلن وقودُها في جدول التوزيع، ولا نعلم أنّه متاحٌ الآن — لا أحدَ أكّده، والموقعُ من قائمة محطات الأنبار.'}
                </p>

                <div className="mt-2">
                  <RouteButton
                    lat={p.lat}
                    lng={p.lng}
                    stationId={p.stationId ?? undefined}
                    stationName={p.name}
                  />
                </div>
                <a
                  href={p.href}
                  className="mt-1 block rounded-lg border border-brand-100 py-1 text-center text-[10.5px] font-extrabold text-brand-700"
                >
                  العنوان الكامل
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* بلا مفتاحٍ يبقى اللونُ زينةً — وهو هنا معلومة. (نمط `BranchMap`) */}
      <ul className="road-legend">
        {LEGEND.map(([c, hollow, text]) => (
          <li key={text}>
            <i
              className="road-legend__dot"
              style={hollow ? { background: '#fff', boxShadow: `0 0 0 2px ${c}` } : { background: c }}
            />
            {text}
          </li>
        ))}
      </ul>

      {/* ولا يُسكَت عمّا نقص: من عدَّ أسماءَ الجدول ثمّ عدَّ الدبابيسَ يجد فرقاً،
          وفرقٌ بلا سببٍ يُقرأ عطلاً. والموسومُ لا يُحسب هنا — له شارتُه. */}
      {hidden > 0 && (
        <p className="mt-1 px-1 text-[10.5px] leading-relaxed text-slate-400">
          و{hidden} من أسماء الجدول لا موقعَ مسجّلاً لها عندنا، فلا دبّوسَ لها على الخريطة —
          وهي في الجدول بأسمائها.
        </p>
      )}
    </div>
  );
}
