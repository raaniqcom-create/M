// Pushes an operational event to the admins' own devices — a station
// registered, a complaint filed. Deliberately not wired to availability
// toggles: those happen all day, and an alert that fires constantly is one the
// admin learns to swipe away.
//
// Anyone may call it, but never with a message of their own: the caller names
// an event and passes an id, and the text is composed here from the database.
// Otherwise the endpoint is an open channel for writing whatever they like
// onto the admin's lock screen.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** يقبل مفتاح .p8 بأيّ شكلٍ وصل: نصَّ PEM كما تُصدره أبل، أو **ذلك النصَّ
 *  ملفوفاً بطبقة base64 ثانية** — وهي الصيغةُ التي حُفظ بها سرُّ هذا المشروع
 *  فعلاً (`notify/index.ts` يقولها صراحةً).
 *
 *  **وهذا الملفُّ كان يفكّ طبقةً واحدة.** ففكُّ المزدوج مرّةً يُخرج نصَّ PEM
 *  بايتاتٍ، فترفضه `importKey` بـ«expected valid PKCS#8 data» — خطأٌ يُقرأ
 *  كمفتاحٍ تالفٍ لا كلفٍّ مزدوج. فكانت `apnsJwt` تردّ `null`، وكلُّ رمز آيفون
 *  يسقط في `catch` صامت: **اثنان وعشرون جهازاً لأصحاب المحطات بلا إشعارٍ**،
 *  ولوحةُ الحالة خضراءُ لأنّها تفحص بمفكِّكها الصحيح.
 *
 *  والمفكُّ المزدوجُ صحيحٌ على المفتاح البسيط أيضاً: الطبقةُ الثانيةُ لا تُفكّ
 *  إلّا إن لم يبدأ الناتجُ بوسم DER (0x30). */
function pemToPkcs8(pem: string): Uint8Array {
  const decode = (text: string): Uint8Array => {
    const stripped = text
      .replace('-----BEGIN PRIVATE KEY-----', '')
      .replace('-----END PRIVATE KEY-----', '')
      .split(/\s/)
      .join('');
    const raw = atob(stripped);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  };
  let bytes = decode(pem);
  if (bytes[0] !== 0x30) {
    const inner = new TextDecoder().decode(bytes);
    if (inner.includes('PRIVATE KEY')) bytes = decode(inner);
  }
  return bytes;
}

const b64url = (v: Uint8Array | string) =>
  btoa(typeof v === 'string' ? v : String.fromCharCode(...v))
    .split('+').join('-').split('/').join('_').replace(/=+$/, '');

async function fcmAccessToken(sa: { client_email: string; private_key: string; token_uri: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) +
    '.' +
    b64url(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri,
      iat: now,
      exp: now + 3600,
    }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToPkcs8(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
  );
  const res = await fetch(sa.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${b64url(sig)}`,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body));
  return body.access_token as string;
}

async function apnsJwt(keyId: string, teamId: string, pem: string) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    b64url(JSON.stringify({ alg: 'ES256', kid: keyId })) + '.' + b64url(JSON.stringify({ iss: teamId, iat: now }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToPkcs8(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned))
  );
  return `${unsigned}.${b64url(sig)}`;
}

async function pushToAdmins(title: string, body: string) {
  const { data: devices } = await db
    .from('device_tokens')
    .select('token, platform')
    .eq('is_admin', true);
  if (!devices?.length) return 0;

  const android = devices.filter((d) => d.platform !== 'ios');
  const ios = devices.filter((d) => d.platform === 'ios');
  let sent = 0;

  const saRaw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (android.length && saRaw) {
    const sa = JSON.parse(saRaw);
    const access = await fcmAccessToken(sa);
    await Promise.allSettled(
      android.map((d) =>
        fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: d.token,
              notification: { title, body },
              android: { priority: 'HIGH', notification: { channel_id: 'muhta_alerts', sound: 'alert' } },
            },
          }),
        }).then((r) => {
          if (r.ok) sent++;
          else if (r.status === 404) db.from('device_tokens').delete().eq('token', d.token);
        })
      )
    );
  }

  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID');
  const pem = Deno.env.get('APNS_PRIVATE_KEY');
  if (ios.length && keyId && teamId && pem) {
    const jwt = await apnsJwt(keyId, teamId, pem);
    const topic = Deno.env.get('APNS_TOPIC') ?? 'online.muhta.app';
    await Promise.allSettled(
      ios.map((d) =>
        fetch(`https://api.push.apple.com/3/device/${d.token}`, {
          method: 'POST',
          headers: {
            authorization: `bearer ${jwt}`,
            'apns-topic': topic,
            'apns-push-type': 'alert',
            'apns-priority': '10',
          },
          body: JSON.stringify({
            aps: { alert: { title, body }, sound: 'alert.caf', 'interruption-level': 'time-sensitive' },
          }),
        }).then((r) => {
          if (r.ok) sent++;
          else if (r.status === 410) db.from('device_tokens').delete().eq('token', d.token);
        })
      )
    );
  }
  return sent;
}

/** Telegram's HTML mode needs these three neutralised; the lock-screen push
 *  carries the raw text, which is fine because a notification renders no markup. */
const escapeHtml = (s: string) =>
  s.split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;');

const adminIds = () =>
  (Deno.env.get('TELEGRAM_ADMIN_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** يُرسل إلى معرّفات الإدارة ببوتٍ بعينه، ويردّ **كم وصلت فعلاً**.
 *
 *  والعدُّ ليس زينةً: معرّفُ المستخدم في تيليجرام واحدٌ عبر البوتات، لكنّ
 *  البوتَ لا يبدأ محادثةً — فمن لم يضغط «ابدأ» في بوتٍ ما يردّ عليه ٤٠٣.
 *  فبلا عدٍّ يُقرأ الصمتُ نجاحاً، والطلبُ يضيع.
 *
 *  ورقمُ الحالة وحدَه لا يكفي: تيليجرام يردّ ٢٠٠ ومعها `ok:false` لأسبابٍ
 *  شتّى، فتُقرأ الرايةُ من الجسم. */
async function sendVia(token: string | undefined, text: string, extra: Json = {}): Promise<number> {
  const ids = adminIds();
  if (!token || !ids.length) return 0;
  const results = await Promise.allSettled(
    ids.map(async (chat_id) => {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        // charset stated outright: Arabic arriving as ????? is what happens
        // when something downstream guesses latin-1
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', ...extra }),
      });
      const body = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string };
      if (!body.ok) console.error('telegram', chat_id, r.status, body.description ?? '');
      return body.ok === true;
    })
  );
  return results.filter((r) => r.status === 'fulfilled' && r.value).length;
}

type Json = Record<string, unknown>;

const telegramAdmins = (text: string) => sendVia(Deno.env.get('TELEGRAM_BOT_TOKEN'), text);

/** طلبُ تسجيل مغسلةٍ يصل **بوتَ «محطة الغسل»** — «اريد يصل الطلب إلى حساب بوت
 *  محطة الغسل»، صاحبُ المنصّة. وهو البوتُ الذي يُدار منه القسمُ كلُّه، فالخبرُ
 *  يصل حيث العمل.
 *
 *  **وإن لم يصل، يسقط إلى بوت الوقود.** لا لمخالفة الطلب بل لضمانه: طلبُ
 *  تسجيلٍ ينتظر مراجعةً ودفعاً، وضياعُه صامتاً أسوأُ من وصوله بالباب الثاني.
 *  وثلاثةُ أسبابٍ تمنع الأوّل وكلُّها واقعة: السرُّ لم يُضبط بعد، أو
 *  الإدارةُ لم تضغط «ابدأ» في البوت الجديد، أو دُوِّر مفتاحُه. */
async function washAdmins(text: string): Promise<{ via: 'wash' | 'fuel' | 'none'; sent: number }> {
  const sent = await sendVia(Deno.env.get('WASH_TELEGRAM_BOT_TOKEN'), text);
  if (sent) return { via: 'wash', sent };
  const fell = await telegramAdmins(
    text + `\n\n<i>وصلك هنا لأنّ بوت «محطة الغسل» لم يستقبله — اضغط «ابدأ» فيه.</i>`
  );
  return fell ? { via: 'fuel', sent: fell } : { via: 'none', sent: 0 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { event, stationId, washId, reason } = await req.json();

    // ── طلبُ تسجيل مغسلة ─────────────────────────────────────────────────
    //
    // **قبل قراءة المحطة**، لأنّ هذا الحدثَ لا محطّةَ له — و`stationId`
    // الفارغةُ كانت تردّ 404 قبل أن يُنظر في نوع الحدث.
    //
    // والنصُّ يُؤلَّف هنا من القاعدة كسائر الأحداث: المتصلُ يسمّي حدثاً
    // ويمرّر معرّفاً، ولا يكتب حرفاً. وإلّا صار البابُ قناةً مفتوحةً لمن
    // يحمل المفتاحَ العامّ يكتب ما شاء على تيليجرام الإدارة.
    if (event === 'wash-registration') {
      const { data: wash } = await db
        .from('car_washes')
        // والباقةُ تُقرأ باسمها لا برمزها: «الأساسيّة» و«basic» سواءٌ في
        // القاعدة، وليستا سواءً في رسالةٍ تُقرأ على هاتف.
        .select('name, city, area, phone, owner_name, plan, wash_plans(name, price_iqd)')
        .eq('id', washId)
        .maybeSingle();
      if (!wash) return json({ error: 'unknown wash' }, 404);

      const plan = (wash as { wash_plans?: { name?: string; price_iqd?: number } | null }).wash_plans;

      const where = [wash.city, wash.area].filter(Boolean).join(' — ');
      const lines = [
        '<b>🧽 طلب تسجيل مغسلة</b>',
        `<b>${escapeHtml(String(wash.name ?? ''))}</b>${where ? ` — ${escapeHtml(where)}` : ''}`,
        wash.owner_name ? `صاحبها: ${escapeHtml(String(wash.owner_name))}` : null,
        // والهاتفُ سطرٌ وحدَه كي يُنسخ بلمسةٍ من تيليجرام — والإدارةُ تتّصل منه.
        wash.phone ? `<code>${escapeHtml(String(wash.phone))}</code>` : null,
        plan?.name
          ? `الباقة: ${escapeHtml(plan.name)}${plan.price_iqd ? ` — ${plan.price_iqd.toLocaleString('en-US')} د.ع` : ''}`
          : wash.plan
            ? `الباقة: ${escapeHtml(String(wash.plan))}`
            : null,
        '',
        'ينتظر المراجعةَ والدفع. الاعتمادُ من لوحة الإدارة ← المغاسل.',
      ].filter((l) => l !== null);

      const r = await washAdmins(lines.join(String.fromCharCode(10)));
      // و«لم يصل أحداً» ليست 200 صامتة: طلبٌ لا يعلم به أحدٌ هو الحالةُ
      // التي وُضع هذا النداءُ كلُّه لمنعها، فتُقال في الرد وتُكتب في السجلّ.
      if (r.via === 'none') console.error('wash-registration: لم يصل أيَّ إدارة', washId);
      return json({ ok: r.via !== 'none', via: r.via, sent: r.sent });
    }

    const { data: station } = await db
      .from('stations')
      .select('name, city')
      .eq('id', stationId)
      .maybeSingle();
    if (!station) return json({ error: 'unknown station' }, 404);

    let title: string;
    let body: string;
    if (event === 'complaint') {
      title = '⚠️ شكوى جديدة';
      body = `${station.name} — ${String(reason ?? '').slice(0, 80)}`;
    } else if (event === 'registration') {
      title = '🏪 طلب تسجيل محطة';
      body = `${station.name} — ${station.city}`;
    } else if (event === 'approved') {
      title = '✅ محطة اعتُمدت';
      body = `${station.name} — ${station.city}`;
    } else if (event === 'message') {
      // **ولا نصَّ من المتصل.** 'complaint' تمرّر نصّاً لأنها سبقت، وتوسيعُ
      // البابِ هنا يجعل كلَّ من يحمل المفتاح العامّ يكتب على قفل شاشة
      // الإدارة. ووظيفةُ الإشعار «انظر»، لا «اقرأ هنا».
      title = '💬 رسالة من محطة';
      body = `${station.name} — ${station.city}`;
    } else {
      return json({ error: 'unknown event' }, 400);
    }

    const [push] = await Promise.allSettled([
      pushToAdmins(title, body),
      // `reason` inside body is the one field a caller writes, and this message
      // is sent with parse_mode: HTML. Unescaped, a complaint reading
      // «<a href="…">اضغط هنا</a>» would arrive on the admin's Telegram as a
      // working link that the platform appears to have sent itself. The push
      // above takes body raw — a lock screen renders no markup.
      telegramAdmins(`<b>${title}</b>\n${escapeHtml(body)}`),
    ]);
    return json({ ok: true, devices: push.status === 'fulfilled' ? push.value : 0 });
  } catch (err) {
    console.error('admin-alert', err);
    return json({ error: 'failed' }, 500);
  }
});
