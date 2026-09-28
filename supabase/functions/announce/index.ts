// One message to everyone who asked to hear from us.
//
// Separate from notify on purpose. notify speaks for a station and is bounded
// by a city, a fuel and a cooldown; this speaks for the platform and reaches
// every registered device, so it carries the one guard that matters: only an
// admin may fire it, proved by their session, not by holding the anon key.
//
// The browser cannot do this itself — device_tokens and alerts grant SELECT to
// nobody, and they should not: a leaked list of push endpoints is a leaked
// megaphone.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { readPushPolicy, routineReaches } from '../_shared/quiet.ts';

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

// every fuel the app knows, for an announcement that names no product
const ALL_PRODUCTS = [
  'gasoline_regular','gasoline_premium','gasoline_super','kerosene','gas','lpg','white_oil',
];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ponytail: PEM/JWT helpers duplicated from notify. Deploys upload one file per
// function, so a shared module costs more than the copy.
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
    .split('+').join('-')
    .split('/').join('_')
    .replace(/=+$/, '');

async function apnsJwt(): Promise<string | null> {
  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID');
  const pem = Deno.env.get('APNS_PRIVATE_KEY');
  if (!keyId || !teamId || !pem) return null;
  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    b64url(JSON.stringify({ alg: 'ES256', kid: keyId })) + '.' +
    b64url(JSON.stringify({ iss: teamId, iat: now }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToPkcs8(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned))
  );
  return `${unsigned}.${b64url(sig)}`;
}

async function fcmToken(sa: { client_email: string; private_key: string; token_uri: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' +
    b64url(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri, iat: now, exp: now + 3600,
    }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToPkcs8(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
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
  if (!res.ok) throw new Error(JSON.stringify(await res.json()).slice(0, 140));
  return (await res.json()).access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // A scheduled send has no person behind it to hold a session. notify-favorites
  // already solved this with a shared x-cron-secret header, so this uses the
  // same one rather than inventing a second door.
  //
  // Not the service role key: the project's signing key was rotated to ES256
  // and Supabase now hands the function a different-format key than the one in
  // .env.local, so comparing the two strings could never match. A purpose-made
  // secret also fails safe — leaked, it sends a notification; the master key
  // would hand over the database.
  const cronSecret = Deno.env.get('CRON_SECRET');
  const isCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;
  if (!isCron) {
    const { data: auth } = await db.auth.getUser(jwt);
    if (!auth.user) return json({ error: 'unauthorized' }, 401);
    const { data: profile } = await db
      .from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
    if (profile?.role !== 'admin') return json({ error: 'forbidden' }, 403);
  }

  const body = await req.json().catch(() => null);
  const title = String(body?.title ?? '').trim().slice(0, 64);
  const text = String(body?.body ?? '').trim().slice(0, 178);
  const dryRun = body?.dryRun === true;
  // فاصلُ الكبح بالدقائق. الافتراضُ خمسٌ وأربعون كما كان دائماً، وصفرٌ يرفعه —
  // ولا يُمرَّر إلّا من جدول التوزيع الرسميّ (`_shared/alert.ts`). ويُقصَر على
  // نطاقٍ معقول: قيمةٌ عمياء من جسمٍ خارجيّ لا تصير ساعاتٍ ولا سالباً.
  const minGap = Number.isFinite(body?.minGap)
    ? Math.min(Math.max(Math.trunc(body.minGap), 0), 1440)
    : 45;
  // Where the tap lands. Defaults to the home page, as before.
  const url = typeof body?.url === 'string' && body.url.startsWith('/') ? body.url : '/';
  /** التطبيقاتُ وحدَها — لا دفعَ ويب.
   *
   *  «لا أريد إشعارَ الجدول يظهر على المتصفّح، فقط بداخل التطبيق» — صاحبُ
   *  المنصّة. وصار موقعُ الويب صفحةً تعريفيّةً تدعو إلى التحميل، فإشعارٌ
   *  يصل متصفّحاً ونصُّه «افتح التطبيق لترى القائمة» يَعِد بما لا يُعطيه.
   *
   *  والافتراضُ `false`: كلُّ نداءٍ لا يمرّرها يبقى كما كان — إعلاناتُ
   *  المحطات وإعلاناتُ المنصّة تصل الويبَ كما تصل دائماً. */
  const appsOnly = body?.apps === true;
  // Optional targeting. Without it this stays the broadcast it has always been.
  const cities: string[] = Array.isArray(body?.cities)
    ? body.cities.filter((c: unknown) => typeof c === 'string' && c.trim()).slice(0, 40)
    : [];
  const products: string[] = Array.isArray(body?.products)
    ? body.products.filter((p: unknown) => typeof p === 'string').slice(0, 10)
    : [];
  if (!title || !text) return json({ error: 'العنوان والنص مطلوبان' }, 400);

  // Two audiences, one shape.
  //
  // Untargeted, this reaches every registered device — the broadcast it has
  // always been. Given cities, it asks alerts_for() instead, which is the same
  // routing a real station announcement uses: it honours each person's chosen
  // city and fuel, returns one row per person, and (when it stamps) skips
  // anyone already notified in the last 45 minutes. That last rule is why two
  // stations in one city cannot be sent as two messages — the second would
  // reach nobody.
  let devices: { token: string; platform: string }[] = [];
  const web = new Map<string, { p256dh?: string; auth?: string }>();

  if (cities.length) {
    const seen = new Set<string>();
    for (const city of cities) {
      // .range على نداء الدالة أيضاً.
      //
      // ظننتُ السقف يخصّ الجداول، وهو يخصّ كل ردٍّ من PostgREST — والدوالّ منه.
      // فأُعلن اليوم عن بانزين في الرمادي: المؤهّلون ١٢٣١ ووصل ١٠٠٠، وضاع ٢٣١.
      //
      // والأسوأ أن الدالة تختمهم كلّهم في القاعدة قبل أن يُقصّ الردّ: فالـ٢٣١
      // مسجَّلون «أُشعروا» ولم يصلهم شيء، ويحجبهم حاجز الخمس والأربعين دقيقة
      // عن أي إشعار تالٍ. أي أن القصّ لا يؤجّلهم بل يُسقطهم.
      const { data: rows, error } = await db
        .rpc('alerts_for', {
          p_city: city,
          p_products: products.length ? products : ALL_PRODUCTS,
          p_stamp: !dryRun,
          // صفرٌ يرفع حاجزَ الخمس والأربعين دقيقة — للجدول الرسميّ وحدَه.
          // والافتراضُ خمسٌ وأربعون كما كان، فكلُّ نداءٍ لا يمرّرها لا يتغيّر.
          p_min_gap: minGap,
        })
        .range(0, 99_999);
      if (error) return json({ error: `alerts_for: ${error.message}` }, 500);
      for (const r of rows ?? []) {
        if (seen.has(r.address)) continue;
        seen.add(r.address);
        if (r.channel === 'web') web.set(r.address, r.keys ?? {});
        else devices.push({ token: r.address, platform: r.channel });
      }
    }
  } else {
    // ── والسقفُ لا يُرفع بل يُلتفّ حوله ──────────────────────────────────
    //
    // كان `.range(0, 99_999)`، وهو **لا يُلغي السقف**: يرفع الطلبَ إلى سقفِ
    // الخادم `db-max-rows` — وقد قِيس اليوم فإذا هو **عشرون ألفاً** بالضبط.
    // و`device_tokens` فيها ١٣٬٩٧٦ صفّاً وتنمو، أي أنّها تعبره خلال أيّام.
    //
    // وحين تعبره لا يقع خطأ: يُقَصّ الردُّ صامتاً، ويُعرض المقصوصُ على أنّه
    // الجمهورُ كلُّه — وهو بعينه ما وقع حين كان السقفُ ألفاً والجدولُ ١٬٣٧٤،
    // مكتوبٌ في التعليق الذي كان هنا. العطلُ نفسُه، مؤجَّلاً لا مُصلَحاً.
    //
    // فصفحاتٌ حتى تقصر الصفحة، ثمّ **مقارنةٌ بالعدّ الحقيقيّ**: إن نقص شيء
    // يُرمى الخطأ ولا يُرسَل. بثٌّ ناقصٌ يُختم فيه الناسُ «أُشعروا» أسوأُ من
    // بثٍّ لم يقع — لأنّ مهلةَ الخمسٍ والأربعين دقيقة تحجبهم عن التالي.
    // و`orderBy` ليس زينة: الترقيمُ بالإزاحة على جدولٍ بلا ترتيبٍ صريح ترتيبُه
    // غيرُ مضمون، فصفٌّ يُدرَج بين صفحتين قد يُزيح غيرَه فيتكرّر أو يسقط. وهذان
    // الجدولان يُكتب فيهما **في أثناء القراءة**: أربعةَ عشرَ ألفَ جهازٍ تسجّل
    // باستمرار. فعمودٌ ثابتٌ يُرتَّب به، ويصير الترقيمُ محدَّداً.
    const readAll = async <T>(
      table: string,
      cols: string,
      orderBy: string,
      where?: (q: any) => any
    ): Promise<T[]> => {
      const PAGE = 1000;
      const out: T[] = [];
      let total: number | null = null;
      for (let off = 0; ; off += PAGE) {
        // العدُّ الدقيق في الصفحة الأولى وحدَها: `count: 'exact'` مسحٌ كامل،
        // وطلبُه مع كلّ صفحةٍ خمسةَ عشرَ مسحاً حيث يكفي واحد — وهذه قاعدةٌ
        // على t3.nano متجاوزةٌ حدَّها أصلاً.
        let q = db
          .from(table)
          .select(cols, off === 0 ? { count: 'exact' } : undefined)
          .order(orderBy)
          .range(off, off + PAGE - 1);
        if (where) q = where(q);
        const { data, error, count } = await q;
        if (error) throw new Error(`${table}: ${error.message}`);
        if (off === 0 && typeof count === 'number') total = count;
        out.push(...((data ?? []) as T[]));
        if ((data?.length ?? 0) < PAGE) {
          // **أقلّ** لا «مختلف»: الجدولُ ينمو أثناء القراءة — قِيس، فقُرئ
          // ١٤٬٠١٦ والعدُّ ١٤٬٠١٥ لأنّ جهازين سجّلا بين الصفحتين. والزيادةُ
          // لا تضرّ؛ والنقصُ هو القصُّ الصامت الذي كُتب هذا كلُّه لأجله.
          if (total !== null && out.length < total) {
            throw new Error(`${table}: قُرئ ${out.length} من ${total} — لا يُبثّ ناقصاً`);
          }
          return out;
        }
      }
    };

    const [d, alerts] = await Promise.all([
      readAll<{ token: string; platform: string; keys: unknown }>(
        'device_tokens',
        'token, platform, keys',
        'token'
      ),
      readAll<{ channel: string; address: string; keys: unknown }>(
        'alerts',
        'channel, address, keys',
        'id',
        (q) => q.eq('channel', 'web')
      ),
    ]);
    // صفوف المتصفح تُفرَز عن الأصلية: ما دون ios يسقط إلى FCM أدناه، وعنوانُ
    // دفعٍ يُرسَل إلى FCM كرمز جهاز يردّ 400 لا 404 — فلا يُحذف، ويُعاد إليه
    // في كل إعلان بعده. ولا يظهر في عدّ الجمهور أصلاً، فيبقى العطل صامتاً.
    devices = (d ?? []).filter((r) => r.platform !== 'web');
    for (const r of d ?? []) if (r.platform === 'web') web.set(r.token, r.keys ?? {});
    for (const a of alerts ?? []) if (!web.has(a.address)) web.set(a.address, a.keys ?? {});
  }

  // ── كفُّ الإزعاج ─────────────────────────────────────────────────────────
  //
  // «لن نرسل الإشعارات إلّا في الأزمات أو الضرورة، لكن يوميّاً الجدولُ
  // والتفاصيلُ والمحطاتُ تُنشر تباعاً» — فالنشرُ في `announcements` يقع دائماً
  // (والصندوقُ يقرؤه)، والإرسالُ وحدَه هو ما يُكبح.
  //
  // وقبل `audience` لا بعده: المعاينةُ في اللوحة تقرأ هذا العدد، ولو صُفّي
  // بعده لوعد المديرَ بجمهورٍ لن يصله شيء.
  const urgency = body?.urgency === 'urgent' ? 'urgent' : 'daily';
  if (urgency !== 'urgent') {
    const policy = await readPushPolicy(db).catch((e) => e as Error);
    if (policy instanceof Error) return json({ error: policy.message }, 500);
    devices = devices.filter((d) => routineReaches(policy, d.token));
    for (const addr of [...web.keys()]) {
      if (!routineReaches(policy, addr)) web.delete(addr);
    }
  }

  const audience = {
    ios: devices.filter((d) => d.platform === 'ios').length,
    android: devices.filter((d) => d.platform === 'android').length,
    web: web.size,
  };
  // Counting without sending: an announcement cannot be recalled, so the panel
  // asks how many it would reach before it reaches them.
  if (dryRun) return json({ dryRun: true, audience });

  // The broadcast never recorded anything. A user asked where the nine
  // notifications he received had gone, and the fuel path could not have sent
  // nine — it carries a 45-minute per-person cooldown. Admin broadcasts are the
  // likelier shape, and they were the one path leaving no trace at all.
  //
  // Fire-and-forget, like the sibling insert in notify: a logging failure must
  // never be why somebody does not hear an announcement.
  // **وقُتل العاملُ ثانيةً — والسببُ هذه المرّة هنا، لا في الإرسال.**
  //
  // ٢٠٢٦-٠٩-١٠، جدولُ سبعين محطةً إلى ١٣٬٥٨٦ جهازاً: بُنيت هنا مصفوفةٌ من
  // ١٣٬٥٨٦ كائناً، كلٌّ يحمل نسخةً من العنوان والمتن، ثمّ تُسلسَل نصّاً
  // وتُرسَل في طلبٍ واحد — ميغاباياتٌ تُخصَّص **قبل الردّ**، فوق `devices`
  // و`web` و`seen`. فردّت المنصّةُ 546 WORKER_RESOURCE_LIMIT قبل أن يبدأ
  // الإرسالُ أصلاً، ولم يصل أحداً شيء. وقِيس: صفرُ صفٍّ في `notification_log`
  // مقابل ١٣٬٥٨٦ ختماً في `alerts`.
  //
  // فالسجلُّ نزل إلى `deliver` ويُكتب دفعاتٍ محدودة، وليس بينه وبين الردّ
  // شيء. وهو نافلةٌ على كلّ حال: «a logging failure must never be why somebody
  // does not hear an announcement» — والقاعدةُ تُقرأ الآن في الاتجاهين.

  // ── الإرسالُ يبدأ، والردُّ لا ينتظره ────────────────────────────────
  //
  // **قُتل العاملُ مرّةً وهو يُرسل.** سبعةُ آلاف دفعةٍ إلى APNs وFCM وwebpush
  // في `Promise.allSettled` واحدة، والدالّةُ تنتظرها كلَّها قبل أن تردّ —
  // فردّت المنصّةُ 546 WORKER_RESOURCE_LIMIT. والإشعارُ **وصل** فعلاً، لكنّ
  // الردَّ لم يعد، فقال البوتُ لصاحب المنصّة «لم يخرج الإشعار»: خبرٌ كاذبٌ
  // عن خبرٍ صحيح.
  //
  // فالجمهورُ يُحسب ويُختم أوّلاً — وهو ما يهمّ المُنادي — ثمّ يُردّ، ثمّ
  // يُكمَل الإرسالُ في الخلفيّة بدفعاتٍ محدودة.
  // مئةٌ وعشرون لا مئتان: مئتان نجحت عند ١١٬٨٧٦ وسقطت عند ١٣٬٥٨٦. والوقتُ
  // لا يُخشى عليه — الإرسالُ في الخلفيّة بعد الردّ — والذاكرةُ تُخشى.
  const CHUNK = 120;

  async function inChunks<T>(items: T[], fn: (x: T) => Promise<void>) {
    for (let i = 0; i < items.length; i += CHUNK) {
      await Promise.allSettled(items.slice(i, i + CHUNK).map(fn));
    }
  }

  const results = { ok: 0, failed: 0, pruned: 0, errors: [] as string[] };

  const deliver = async () => {

  const jwtApns = await apnsJwt();
  const topic = Deno.env.get('APNS_TOPIC') ?? 'online.muhta.app';
  const saRaw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  const sa = saRaw ? JSON.parse(saRaw) : null;
  let access: string | null = null;
  if (sa) {
    try {
      access = await fcmToken(sa);
    } catch (e) {
      results.errors.push('fcm: ' + String(e).slice(0, 90));
    }
  }

  await inChunks(devices, async (d) => {
      try {
        if (d.platform === 'ios') {
          if (!jwtApns) throw new Error('APNs secrets missing');
          const r = await fetch(`https://api.push.apple.com/3/device/${d.token}`, {
            method: 'POST',
            headers: {
              authorization: `bearer ${jwtApns}`,
              'apns-topic': topic,
              'apns-push-type': 'alert',
              'apns-priority': '10',
            },
            body: JSON.stringify({
              aps: {
                alert: { title, body: text },
                sound: 'alert.caf',
                'interruption-level': 'time-sensitive',
              },
              url,
            }),
          });
          if (r.status === 410) {
            await db.from('device_tokens').delete().eq('token', d.token);
            await db.from('alerts').delete().eq('address', d.token);
            results.pruned++;
          } else if (r.ok) results.ok++;
          else { results.failed++; results.errors.push(`ios ${r.status}`); }
          return;
        }

        if (!access || !sa) throw new Error('Firebase unavailable');
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: d.token,
              notification: { title, body: text },
              data: { url },
              android: { priority: 'HIGH', notification: { channel_id: 'muhta_alerts', sound: 'alert' } },
            },
          }),
        });
        if (r.status === 404) {
          await db.from('device_tokens').delete().eq('token', d.token);
          await db.from('alerts').delete().eq('address', d.token);
          results.pruned++;
        } else if (r.ok) results.ok++;
        else { results.failed++; results.errors.push(`android ${r.status}`); }
      } catch (e) {
        results.failed++;
        results.errors.push(String(e).slice(0, 70));
      }
  });

  // ويُفرَّغ بعد الجمع لا قبله: الجمعُ في موضعين (فرعُ المدن وفرعُ الكلّ)،
  // وحارسٌ في كلٍّ منهما يُنسى أحدُهما. وسطرٌ واحدٌ هنا يغلق البابَ كلَّه.
  if (appsOnly) web.clear();

  if (web.size) {
    webpush.setVapidDetails(
      'mailto:admin@muhta.online',
      Deno.env.get('VAPID_PUBLIC_KEY')!,
      Deno.env.get('VAPID_PRIVATE_KEY')!
    );
    const payload = JSON.stringify({ title, body: text, url });
    await inChunks([...web.entries()], async ([endpoint, keys]) => {
        try {
          await webpush.sendNotification({ endpoint, keys }, payload);
          results.ok++;
        } catch (e) {
          const code = (e as { statusCode?: number })?.statusCode ?? 0;
          if (code === 404 || code === 410) {
            await db.from('alerts').delete().eq('address', endpoint);
            await db.from('device_tokens').delete().eq('token', endpoint);
            results.pruned++;
          } else {
            results.failed++;
            results.errors.push(`web ${code}`);
          }
        }
    });
  }

  // والسجلُّ بعد الإرسال، بخمسِ مئةٍ في الطلب — لا ثلاثةَ عشرَ ألفاً.
  const LOG_CHUNK = 500;
  const logged = [...web.keys(), ...devices.map((d) => d.token)];
  for (let i = 0; i < logged.length; i += LOG_CHUNK) {
    const { error } = await db.from('notification_log').insert(
      logged.slice(i, i + LOG_CHUNK).map((address) => ({
        address,
        kind: 'announcement',
        title,
        body: text,
      }))
    );
    if (error) {
      console.error('notification_log', error.message);
      break;
    }
  }

  console.log('announce', JSON.stringify({ ...results, errors: results.errors.slice(0, 5) }));
  };

  // `EdgeRuntime.waitUntil` تُبقي العاملَ حيّاً بعد الردّ. وإن غابت — بيئةٌ
  // أخرى أو نسخةٌ أقدم — يُنتظَر الإرسالُ كما كان، فالسلوكُ يتراجع ولا ينكسر.
  const task = deliver();
  const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (typeof rt?.waitUntil === 'function') rt.waitUntil(task);
  else await task;

  // `sending` لا `sent`: الردُّ يقول إنّ الإرسالَ بدأ ولمن — لا إنّه انتهى.
  return json({ sending: true, audience });
});
