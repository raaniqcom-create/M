// دورةُ طلبِ صيانةٍ كاملةٌ على القاعدة الحيّة — بحساباتٍ حقيقيّةٍ ثمّ تُمحى.
//
//   node scripts/test-fix-flow.mjs
//   node scripts/test-fix-flow.mjs --keep     ← لا يمحو، للفحص باليد
//
// ── ولماذا سكربتٌ لا حارسٌ داخلَ الترحيل ────────────────────────────────
//
// كُتب أوّلاً حارساً في `20261122e_fix_selftest.sql` يرفع `request.jwt.claims`
// بـ`set_config`. فسقط الترحيلُ في CI ولا سبيلَ إلى سجلّه من هنا — فحصٌ
// لا يُقرأ خطؤه لا يُصلَح.
//
// وهذا أصدقُ منه على كلّ حال: يمرّ من PostgREST برموز JWT حقيقيّة، فيختبر
// RLS والمنح والمناظيرَ كما يصيبها المتصفّح — لا كما يراها مالكُ الجداول
// الذي يتجاوز RLS أصلاً.
//
// ── وما يُنشئه يُمحى ────────────────────────────────────────────────────
//
// ثلاثةُ حساباتٍ بـ`@fixtest.invalid` (نطاقٌ محجوزٌ لا يصل إليه بريد)،
// ومزوّدان وطلبٌ واحد. وتُحذف كلُّها في النهاية حتّى لو سقط الفحص. ولا
// تختلط بالإحصاءات: المزوّدون غيرُ معتمَدين إلّا داخل الفحص، ويُحذفون.
import { readFileSync } from 'node:fs';

const KEEP = process.argv.includes('--keep');

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const SRV = env.SUPABASE_SERVICE_ROLE_KEY;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!URL_ || !SRV || !ANON) {
  console.error('يلزم NEXT_PUBLIC_SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY و NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const STAMP = Date.now().toString(36);
const mail = (who) => `fix-${who}-${STAMP}@fixtest.invalid`;
const PW = `T${STAMP}!aQ9`;

let pass = 0;
const made = { users: [], providers: [], requests: [] };

function ok(label, cond, extra = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}`);
  } else {
    throw new Error(`${label}${extra ? ' — ' + extra : ''}`);
  }
}

/** نداءٌ على PostgREST بهويّةٍ ما. يردّ {status, body}. */
async function api(path, { token = SRV, method = 'GET', body, prefer } = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: token === SRV ? SRV : ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: r.status, body: parsed };
}

const rpc = (fn, args, token) => api(`rpc/${fn}`, { token, method: 'POST', body: args ?? {} });

/** يُنشئ مستخدماً مؤكَّداً ويعيد رمزَه. */
async function makeUser(who) {
  const email = mail(who);
  const r = await fetch(`${URL_}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SRV, Authorization: `Bearer ${SRV}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PW, email_confirm: true }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`إنشاءُ حساب ${who}: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  made.users.push(j.id);

  const s = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PW }),
  });
  const sj = await s.json();
  if (!s.ok) throw new Error(`دخولُ ${who}: ${s.status} ${JSON.stringify(sj).slice(0, 200)}`);
  return { id: j.id, token: sj.access_token };
}

async function cleanup() {
  if (KEEP) {
    console.log('\n(--keep — لم يُمحَ شيء)');
    return;
  }
  for (const id of made.requests) await api(`fix_requests?id=eq.${id}`, { method: 'DELETE' });
  for (const id of made.providers) await api(`fix_providers?id=eq.${id}`, { method: 'DELETE' });
  for (const id of made.users) {
    await fetch(`${URL_}/auth/v1/admin/users/${id}`, {
      method: 'DELETE',
      headers: { apikey: SRV, Authorization: `Bearer ${SRV}` },
    });
  }
  console.log(`\nمُحي: ${made.requests.length} طلباً، ${made.providers.length} مزوّداً، ${made.users.length} حساباً.`);
}

// ─────────────────────────────────────────────────────────────────────────
let flagWasOff = false;
try {
  console.log('«الصيانة التقنية» — دورةُ طلبٍ كاملة\n');

  // القسمُ يُفتح للفحص ثمّ يُعاد كما كان.
  const flag = await api("app_config?select=value&key=eq.fix_enabled");
  flagWasOff = flag.body?.[0]?.value !== 'true';
  if (flagWasOff) await api('app_config?key=eq.fix_enabled', { method: 'PATCH', body: { value: 'true' } });

  const cust = await makeUser('cust');
  const own1 = await makeUser('own1');
  const own2 = await makeUser('own2');

  // ── ١ · مزوّدان في الرمادي، وثالثٌ لا ــ يُعتمدان من الخدمة ──────────
  const mk = async (owner, name, phone, city) => {
    const r = await api('fix_providers', {
      method: 'POST',
      prefer: 'return=representation',
      body: { owner_id: owner, name, kind: 'tow', city, phone, is_24h: true,
              status: 'approved', availability: 'online' },
    });
    if (r.status >= 300) throw new Error(`إنشاءُ مزوّد: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    made.providers.push(r.body[0].id);
    return r.body[0].id;
  };
  const p1 = await mk(own1.id, `سطحة فحص ${STAMP} أ`, '07700000001', 'الرمادي');
  const p2 = await mk(own2.id, `سطحة فحص ${STAMP} ب`, '07700000002', 'الفلوجة');

  await api('fix_coverage', { method: 'POST', body: [
    { provider_id: p1, city: 'الرمادي', service: 'tow_city' },
    { provider_id: p2, city: 'الفلوجة', service: 'tow_city' },
  ]});

  // ── ٢ · التوفّر محسوبٌ لا معلن ───────────────────────────────────────
  const av = await rpc('fix_availability', { p_city: 'الرمادي' }, ANON);
  const tow = (av.body ?? []).find((x) => x.service === 'tow_city');
  const batt = (av.body ?? []).find((x) => x.service === 'battery_jump');
  ok('التوفّر يرى مزوّدَ الرمادي', tow?.providers >= 1, JSON.stringify(tow));
  ok('وخدمةٌ بلا مزوّدٍ تُعلَن «ماكو»', batt?.state === 'none', JSON.stringify(batt));

  // ── ٣ · AC-06: سطحةٌ بلا مكان إنزال تُردّ ────────────────────────────
  const bad = await rpc('fix_create',
    { p: { service: 'tow_city', city: 'الرمادي', area_text: 'حي الضباط' } }, cust.token);
  ok('AC-06 سطحةٌ بلا مكان إنزالٍ تُردّ', bad.status >= 400, JSON.stringify(bad.body).slice(0, 160));

  // ── ٤ · طلبٌ حقيقيّ ──────────────────────────────────────────────────
  const payload = {
    service: 'tow_city', city: 'الرمادي', area_text: 'حي الضباط',
    lat: 33.4258, lng: 43.3012, loc_precision: 'pin',
    dropoff_text: 'كراج التأميم', vehicle_text: 'كيا سيراتو 2014',
    idem: `test-${STAMP}`,
  };
  const made1 = await rpc('fix_create', { p: payload }, cust.token);
  ok('الطلبُ أُنشئ', made1.status < 300 && made1.body?.[0]?.id,
     `${made1.status} ${JSON.stringify(made1.body).slice(0, 220)}`);
  const req = made1.body[0].id;
  made.requests.push(req);
  ok('ومرجعُه مقروء', /^ص-\d{5}$/.test(made1.body[0].human_ref), made1.body[0].human_ref);
  ok('وحالتُه «وصل طلبك»', made1.body[0].status === 'submitted', made1.body[0].status);

  // ── ٥ · AC-20: الضغطةُ المكرّرةُ لا تكرّر ────────────────────────────
  const again = await rpc('fix_create', { p: payload }, cust.token);
  ok('AC-20 المفتاحُ نفسُه يُرجع الطلبَ الأوّل',
     again.body?.[0]?.id === req, JSON.stringify(again.body).slice(0, 160));
  const mine = await api('fix_my_requests?select=id', { token: cust.token });
  ok('ولا طلبَ ثانٍ في القاعدة', mine.body?.length === 1, `${mine.body?.length} طلباً`);

  // ── ٦ · AC-12: غريبٌ لا يرى الطلبَ ولا يحرّكه ────────────────────────
  const peek = await api(`fix_requests?select=id&id=eq.${req}`, { token: own2.token });
  ok('AC-12 غريبٌ لا يرى الطلب', (peek.body ?? []).length === 0, JSON.stringify(peek.body).slice(0, 120));
  const push = await rpc('fix_advance', { p_request: req, p_to: 'en_route' }, own2.token);
  ok('AC-12 ولا يحرّكه', push.status >= 400, JSON.stringify(push.body).slice(0, 140));

  // ── ٧ · الإسناد من الخدمة (دورُ العمليّات) ───────────────────────────
  const srch = await rpc('fix_advance', { p_request: req, p_to: 'searching', p_reason: 'فحص' });
  ok('العمليّاتُ تنقله إلى البحث', srch.status < 300, JSON.stringify(srch.body).slice(0, 160));

  // AC-29: مزوّدُ الفلوجة لا يُسند إليه طلبُ الرمادي
  const wrong = await rpc('fix_offer', { p_request: req, p_provider: p2 });
  ok('AC-29 مزوّدٌ خارجَ تغطيته لا يُسند إليه', wrong.status >= 400,
     JSON.stringify(wrong.body).slice(0, 160));

  const off = await rpc('fix_offer', { p_request: req, p_provider: p1 });
  ok('والعرضُ يصل مزوّدَ الرمادي', off.status < 300, JSON.stringify(off.body).slice(0, 160));
  const offerId = off.body;

  // ── ٨ · الخصوصيّة: الموقعُ مقرَّبٌ قبل القبول (بند ١٢.٦) ─────────────
  const q1 = await api('fix_provider_queue?select=lat,lng,contact_phone,dropoff_text', { token: own1.token });
  ok('المزوّدُ يرى العرضَ في طابوره', (q1.body ?? []).length === 1, JSON.stringify(q1.body).slice(0, 160));
  ok('والموقعُ مقرَّبٌ قبل القبول', q1.body[0].lat === 33.43, `lat=${q1.body[0].lat}`);
  ok('ولا هاتفَ قبل القبول', q1.body[0].contact_phone === null);
  ok('ولا وجهةَ إنزالٍ قبل القبول', q1.body[0].dropoff_text === null);

  // ── ٩ · AC-10: القابلُ واحد ──────────────────────────────────────────
  const take = await rpc('fix_claim', { p_offer: offerId }, own1.token);
  ok('المزوّدُ يقبل', take.body === 'accepted', JSON.stringify(take.body).slice(0, 140));
  const retake = await rpc('fix_claim', { p_offer: offerId }, own1.token);
  ok('AC-10 والقبولُ ثانيةً يُردّ', retake.status >= 400, JSON.stringify(retake.body).slice(0, 140));

  const q2 = await api('fix_provider_queue?select=lat,contact_phone,dropoff_text', { token: own1.token });
  ok('وبعد القبول يُكشف الموقعُ الدقيق', q2.body[0].lat === 33.4258, `lat=${q2.body[0].lat}`);
  ok('والوجهة', q2.body[0].dropoff_text === 'كراج التأميم');

  // ── ١٠ · التنفيذ ─────────────────────────────────────────────────────
  for (const to of ['en_route', 'arrived', 'in_progress']) {
    const r = await rpc('fix_advance', { p_request: req, p_to: to }, own1.token);
    ok(`المزوّد ← ${to}`, r.body === to, `${r.status} ${JSON.stringify(r.body).slice(0, 140)}`);
  }
  const jump = await rpc('fix_advance', { p_request: req, p_to: 'closed' }, own1.token);
  ok('والمزوّدُ لا يُغلق الطلبَ بنفسه', jump.status >= 400, JSON.stringify(jump.body).slice(0, 140));

  // ── ١١ · AC-17 و AC-13: عرضُ السعر ───────────────────────────────────
  const frac = await rpc('fix_quote_add',
    { p_request: req, p_breakdown: [{ label: 'أجرة', amount_iqd: '12.5' }] }, own1.token);
  ok('AC-17 المبلغُ العشريُّ يُردّ', frac.status >= 400, JSON.stringify(frac.body).slice(0, 140));

  const quote = await rpc('fix_quote_add', {
    p_request: req,
    p_breakdown: [{ label: 'أجرة السطحة', amount_iqd: 25000 }, { label: 'مسافة زائدة', amount_iqd: 5000 }],
    p_note: 'سحبٌ إلى كراج التأميم',
  }, own1.token);
  ok('وعرضُ السعر يُسجَّل', quote.status < 300, JSON.stringify(quote.body).slice(0, 180));
  ok('ومجموعُه محسوبٌ في القاعدة', quote.body[0].total_iqd === 30000, String(quote.body[0].total_iqd));
  const qid = quote.body[0].id;

  const st1 = await api(`fix_my_requests?select=status&id=eq.${req}`, { token: cust.token });
  ok('والشغلُ يقف لموافقة العميل', st1.body[0].status === 'awaiting_extra', st1.body[0].status);

  const selfOk = await rpc('fix_quote_answer', { p_quote: qid, p_approve: true }, own1.token);
  ok('AC-13 والمزوّدُ لا يوافق على عرضِ نفسِه', selfOk.status >= 400, JSON.stringify(selfOk.body).slice(0, 140));

  const yes = await rpc('fix_quote_answer', { p_quote: qid, p_approve: true }, cust.token);
  ok('والعميلُ يوافق', yes.body === 'approved', JSON.stringify(yes.body).slice(0, 140));
  const st2 = await api(`fix_my_requests?select=status,total_iqd&id=eq.${req}`, { token: cust.token });
  ok('فيُثبَّت المبلغ', st2.body[0].total_iqd === 30000, String(st2.body[0].total_iqd));
  ok('ويُستأنف الشغل', st2.body[0].status === 'in_progress', st2.body[0].status);

  // ── ١٢ · الإنهاءُ والتقييم ───────────────────────────────────────────
  const done = await rpc('fix_advance', { p_request: req, p_to: 'completed' }, own1.token);
  ok('المزوّدُ يُنهي', done.body === 'completed', JSON.stringify(done.body).slice(0, 140));
  const jobs = await api(`fix_providers?select=jobs_done&id=eq.${p1}`);
  ok('وعدّادُ إنجازه يرتفع', jobs.body[0].jobs_done === 1, String(jobs.body[0].jobs_done));

  const rate = await rpc('fix_rate', { p_request: req, p_rating: 5, p_review: 'وصل بسرعة' }, cust.token);
  ok('والعميلُ يقيّم', rate.status < 300, JSON.stringify(rate.body).slice(0, 140));
  const close = await rpc('fix_advance', { p_request: req, p_to: 'closed' }, cust.token);
  ok('ويُغلق', close.body === 'closed', JSON.stringify(close.body).slice(0, 140));

  const ev = await api(`fix_events?select=to_status&request_id=eq.${req}`, { token: cust.token });
  ok('والسجلُّ كاملٌ', (ev.body ?? []).length >= 8, `${ev.body?.length} حدثاً`);

  // ── ١٣ · الاسمُ والهاتفُ يصلان العميلَ بعد القبول لا قبله ────────────
  const view = await api(`fix_my_requests?select=provider_name,provider_phone&id=eq.${req}`, { token: cust.token });
  ok('والعميلُ يرى اسمَ من خدمه ورقمَه', !!view.body[0].provider_name && !!view.body[0].provider_phone,
     JSON.stringify(view.body[0]));

  console.log(`\n${pass} فحصاً — كلُّها خضراء.`);
} catch (e) {
  console.error(`\n✗ ${e instanceof Error ? e.message : e}`);
  await cleanup();
  if (flagWasOff) await api('app_config?key=eq.fix_enabled', { method: 'PATCH', body: { value: 'false' } });
  process.exit(1);
}

await cleanup();
if (flagWasOff) {
  await api('app_config?key=eq.fix_enabled', { method: 'PATCH', body: { value: 'false' } });
  console.log('وعلمُ `fix_enabled` أُعيد مطفأً.');
}
