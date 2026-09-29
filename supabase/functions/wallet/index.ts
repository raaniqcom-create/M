// بطاقةُ Apple Wallet — خادمُها.
//
// «ابن خادم البطاقة، اريده تجريبي على حساب الادارة فعليا ثم نطلقه للناس
//  جميعاً» — صاحبُ المنصّة، ٣٠ أيلول.
//
// ── المرحلةُ الأولى: بطاقةٌ حيّةٌ لصاحبها ────────────────────────────────
//
//   GET /wallet/pass   بجلسةِ Supabase → بطاقةٌ موقَّعةٌ ببيانات **هذا** الحساب
//
// والقيدُ الآن على الإدارة وحدَها (`WALLET_OPEN` غيرُ مضبوط). ورفعُه سطرٌ
// واحدٌ يومَ يُقرَّر — لا إعادةُ بناء.
//
// ── والمرحلةُ الثانية مُهيَّأةٌ ولم تُبنَ ────────────────────────────────
//
// مسالكُ أبل الأربعةُ (تسجيلُ جهاز، وإلغاؤه، وسؤالٌ عن الجديد، وجلبُ الأحدث)
// تُضاف هنا، والجدولان قائمان لها (`20261006_wallet_passes.sql`). ولا
// `webServiceURL` في البطاقة حتى تُبنى: رابطٌ ميّتٌ فيها يجعل الجهازَ يطرق
// باباً لا يُفتح.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { buildPass, type Signer } from '../_shared/pkpass.ts';

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PASS_TYPE = 'pass.online.muhta.stations';
const TEAM_ID = '4MY5C2893K';

const signer: Signer = {
  certDer: Deno.env.get('WALLET_CERT_DER') ?? '',
  wwdrDer: Deno.env.get('WALLET_WWDR_DER') ?? '',
  keyPkcs8: Deno.env.get('WALLET_KEY_PKCS8') ?? '',
};

/** صورُ البطاقة — ثابتةٌ للجميع، فتُجلب مرّةً وتبقى في ذاكرة الدالّة.
 *
 *  وموضعُها التخزينُ لا شيفرةُ الدالّة: تعديلُ الشعار لا يستحقّ نشرَ دالّة،
 *  وحزمةُ الدالّة لا تحمل مئةَ كيلوبايتٍ من صورٍ لا تتغيّر. */
const ASSET_NAMES = [
  'icon.png', 'icon@2x.png', 'icon@3x.png',
  'logo.png', 'logo@2x.png', 'logo@3x.png',
  'strip.png', 'strip@2x.png', 'strip@3x.png',
];
let assetCache: Record<string, Uint8Array> | null = null;

async function assets(): Promise<Record<string, Uint8Array>> {
  if (assetCache) return assetCache;
  const base = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/wallet/assets/`;
  const out: Record<string, Uint8Array> = {};
  for (const name of ASSET_NAMES) {
    const r = await fetch(base + name);
    if (!r.ok) throw new Error(`صورةٌ ناقصة: ${name} (${r.status})`);
    out[name] = new Uint8Array(await r.arrayBuffer());
  }
  assetCache = out;
  return out;
}

const BAGHDAD = 'Asia/Baghdad';
const clock = (ms = Date.now()) =>
  new Date(ms).toLocaleTimeString('en-GB', { timeZone: BAGHDAD, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const today = (ms = Date.now()) =>
  new Date(ms).toLocaleDateString('en-CA', { timeZone: BAGHDAD });

interface Row {
  name: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  products: string[];
  sure: boolean;
}

const LABEL: Record<string, string> = {
  gasoline_regular: 'بانزين عادي',
  gasoline_premium: 'بانزين محسن',
  gasoline_super: 'سوبر',
  kerosene: 'كاز',
  gas: 'غاز',
  lpg: 'LPG',
  white_oil: 'نفط أبيض',
};

/** ما يُعرض على البطاقة: ما أكّدته المحطاتُ الآن، ثمّ ما قرّره جدولُ اليوم.
 *
 *  **والمؤكَّدُ يسبق المقرَّر** ولا يُخلطان: «أكّده صاحبُها» خبرٌ عن الحاضر،
 *  و«في الجدول» وعدٌ قد لا يصل. وخلطُهما يجعل السائقَ يقطع الطريقَ إلى وعد. */
async function stationsFor(cities: string[]): Promise<Row[]> {
  const out: Row[] = [];

  const { data: live } = await db
    .from('stations_public')
    .select('name, city, lat, lng, station_products(product, is_available, updated_at)')
    .eq('status', 'approved')
    .in('city', cities.length ? cities : ['—']);

  for (const s of (live ?? []) as never[]) {
    const st = s as { name: string; city: string; lat: number; lng: number; station_products: { product: string; is_available: boolean; updated_at: string }[] };
    // أربعٌ وعشرون ساعةً حدُّ «متوفّرٌ الآن» في هذه المنصّة — وهو حكمُ
    // `isOffered`، لا يُخترع هنا حدٌّ ثانٍ.
    const fresh = (st.station_products ?? []).filter(
      (p) => p.is_available && Date.now() - new Date(p.updated_at).getTime() < 86_400_000
    );
    if (fresh.length) {
      out.push({ name: st.name, city: st.city, lat: st.lat, lng: st.lng,
        products: fresh.map((p) => LABEL[p.product] ?? p.product), sure: true });
    }
  }

  const { data: sched } = await db
    .from('fuel_schedule')
    .select('station_name, city, product')
    .eq('for_date', today())
    .is('purpose', null)
    .in('city', cities.length ? cities : ['—']);

  const seen = new Set(out.map((r) => r.name));
  const byName = new Map<string, Row>();
  for (const r of (sched ?? []) as { station_name: string; city: string | null; product: string }[]) {
    if (seen.has(r.station_name)) continue;
    const cur = byName.get(r.station_name);
    if (cur) cur.products.push(LABEL[r.product] ?? r.product);
    else byName.set(r.station_name, { name: r.station_name, city: r.city, lat: null, lng: null,
      products: [LABEL[r.product] ?? r.product], sure: false });
  }
  out.push(...byName.values());

  // عشرةٌ حدُّ أبل للمواضع في البطاقة الواحدة.
  return out.slice(0, 10);
}

function passJson(serial: string, cities: string[], rows: Row[]) {
  const sure = rows.filter((r) => r.sure);
  const line = (r: Row) => `${r.city ?? '—'} — ${r.name} · ${r.products.join(' و')}`;

  return {
    formatVersion: 1,
    passTypeIdentifier: PASS_TYPE,
    teamIdentifier: TEAM_ID,
    serialNumber: serial,
    organizationName: 'المحطة التقنية',
    description: 'محطات الوقود القريبة منك',
    backgroundColor: 'rgb(20,83,45)',
    foregroundColor: 'rgb(255,255,255)',
    labelColor: 'rgb(134,239,172)',
    maxDistance: 500,
    locations: rows
      .filter((r) => r.lat != null && r.lng != null)
      .map((r) => ({ latitude: r.lat, longitude: r.lng,
        relevantText: `${r.name} — ${r.products.join(' و')}` })),
    barcodes: [{
      format: 'PKBarcodeFormatQR',
      message: 'https://muhta.online/',
      messageEncoding: 'iso-8859-1',
      altText: 'muhta.online',
    }],
    storeCard: {
      headerFields: [{ key: 'updated', label: 'آخر تحديث', value: clock() }],
      primaryFields: [{ key: 'count', label: 'فيها وقودٌ الآن',
        value: sure.length ? `${sure.length} محطات` : 'لا شيء مؤكَّد' }],
      // ــ قسمُ المدن في مكانٍ واحد ــ طلبُ صاحب المنصّة.
      secondaryFields: [{ key: 'cities', label: 'مدنك',
        value: cities.length ? cities.join(' · ') : 'كلّ الأنبار' }],
      // ــ وأسفله المحطاتُ ومقابلَ كلٍّ مدينتُها ــ ثلاثةٌ حدُّ الصفّ عرضاً.
      auxiliaryFields: rows.slice(0, 3).map((r, i) => ({
        key: `s${i}`, label: r.city ?? '—', value: r.name,
      })),
      backFields: [
        { key: 'list', label: 'المحطات ومدنها',
          value: rows.length ? rows.map(line).join('\n') : 'لا محطةَ في مدنك اليوم.' },
        { key: 'sure', label: 'مؤكَّدٌ ومقرَّر',
          value: `المؤكَّدُ أعلنه أصحابُ المحطات على المنصّة (${sure.length}).\n` +
                 `والباقي من جدول التوزيع الرسميّ — مقرَّرٌ لا مؤكَّد (${rows.length - sure.length}).` },
        { key: 'how', label: 'كيف تعمل',
          value: 'تظهر هذه البطاقة على شاشة القفل حين تقترب من محطةٍ فيها وقود. ' +
                 'هاتفك وحده يعرف مكانك — لا يصلنا شيء، ولا نطلب إذن الموقع.' },
        { key: 'limit', label: 'لماذا عشر محطات فقط',
          value: 'هذا حدُّ Apple للبطاقة الواحدة. نختار لك الأحدثَ خبراً في مدنك.' },
        { key: 'app', label: 'التطبيق', value: 'muhta.online' },
      ],
    },
  };
}

/** بطاقةُ الحساب — تُنشأ مرّةً ويبقى رقمُها ورمزُها. */
async function passFor(userId: string) {
  const { data } = await db.from('wallet_passes').select('serial_number, auth_token')
    .eq('user_id', userId).maybeSingle();
  if (data) return data;

  const serial = crypto.randomUUID();
  // رمزٌ عشوائيٌّ لا مشتقٌّ: مشتقٌّ يعني أنّ من عرف بطاقةً عرف غيرَها.
  const token = [...crypto.getRandomValues(new Uint8Array(24))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const { data: made, error } = await db.from('wallet_passes')
    .insert({ serial_number: serial, user_id: userId, auth_token: token })
    .select('serial_number, auth_token').single();
  if (error) throw new Error(error.message);
  return made;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const url = new URL(req.url);
  if (!url.pathname.endsWith('/pass')) {
    return new Response('not found', { status: 404, headers: CORS });
  }

  try {
    if (!signer.certDer || !signer.keyPkcs8 || !signer.wwdrDer) {
      return new Response(JSON.stringify({ error: 'أسرارُ التوقيع غيرُ مضبوطة' }),
        { status: 503, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // ــ صاحبُ الجلسة ــ لا بطاقةَ بلا حساب: البطاقةُ بياناتُ شخصٍ بعينه.
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await db.auth.getUser(jwt);
    const user = who?.user;
    if (!user) {
      return new Response(JSON.stringify({ error: 'سجّل الدخول أوّلاً' }),
        { status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // ــ والقيدُ على الإدارة حتى تُجرَّب ــ «تجريبي على حساب الادارة فعليا
    // ثم نطلقه للناس». ورفعُه ضبطُ `WALLET_OPEN=1` — بلا نشر.
    if (Deno.env.get('WALLET_OPEN') !== '1') {
      const { data: me } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (me?.role !== 'admin') {
        return new Response(JSON.stringify({ error: 'البطاقةُ قيد التجربة — للإدارة وحدَها الآن.' }),
          { status: 403, headers: { ...CORS, 'Content-Type': 'application/json' } });
      }
    }

    // مدنُه: من محطاته إن كان صاحبَ محطة، وإلّا فكلُّ الأنبار.
    const { data: mine } = await db.from('stations').select('city').eq('owner_id', user.id);
    const cities = [...new Set((mine ?? []).map((s) => s.city).filter(Boolean))] as string[];

    const [{ serial_number, auth_token }, rows, art] = await Promise.all([
      passFor(user.id), stationsFor(cities), assets(),
    ]);
    void auth_token; // يُستعمل في المرحلة الثانية (مسالكُ أبل)

    const bytes = await buildPass(passJson(serial_number, cities, rows), art, signer);

    await db.from('wallet_passes').update({ updated_at: new Date().toISOString() })
      .eq('serial_number', serial_number);

    return new Response(bytes, {
      headers: {
        ...CORS,
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': 'attachment; filename="muhta.pkpass"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('wallet', err);
    return new Response(JSON.stringify({ error: String((err as Error).message ?? err) }),
      { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
