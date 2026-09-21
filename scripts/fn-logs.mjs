// سجلُّ دالّة `wash-bot` من واجهة إدارة Supabase — لأنّ التخمينَ استُنفد.
//
// ── لماذا ─────────────────────────────────────────────────────────────────
//
// «أرسلت start من أكثر من حساب، البوت لا يستجيب». وقياسُ `wash_bot_users`
// يقول صفراً — فالرسالةُ لم تبلغ القاعدة. لكنّه لا يقول **أين** انقطعت:
//
//   · لا سجلَّ أصلاً      ← تيليجرام لا يصل إلينا (عنوانٌ خطأ، أو webhook آخر)
//   · 403                 ← وصل، والسرُّ لم يطابق
//   · 500                 ← وصل وطابق، والدالّةُ سقطت (مفتاحٌ ناقصٌ مثلاً)
//   · 200                 ← كلُّ شيءٍ سليم، والعطبُ في مكانٍ آخر
//
// ثلاثةُ احتمالاتٍ متباينةٍ وعلاجاتُها متناقضة. والسجلُّ يفصل بينها بيقين.
//
// ولا مُدخَلَ له: الاستعلامُ مكتوبٌ حرفيّاً (كما `station-lookup.mjs`).
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
if (!TOKEN || !REF) {
  console.error('يلزم SUPABASE_ACCESS_TOKEN و SUPABASE_PROJECT_REF');
  process.exit(1);
}

const SQL = `
  select
    f.timestamp,
    r.status_code,
    q.method,
    q.url,
    f.event_message
  from function_edge_logs f
  cross join unnest(f.metadata) as m
  cross join unnest(m.response) as r
  cross join unnest(m.request) as q
  order by f.timestamp desc
  limit 200
`;

// **والنافذةُ تُذكر صراحةً.** أوّلُ قراءةٍ ردّت صفّين اثنين للمشروع كلِّه —
// وهو مشروعٌ فيه كرونٌ كلَّ دقيقة. فالافتراضيُّ نافذةٌ ضيّقةٌ جدّاً (دقيقةٌ
// تقريباً)، و«لا طلبَ لـwash-bot» فيها لا تعني شيئاً: ضغطةُ «ابدأ» كانت قبل
// دقائق. فتُطلب ثلاثُ ساعاتٍ صراحةً — وإلّا كان الدليلُ فارغاً يُقرأ حكماً.
const since = new Date(Date.now() - 3 * 3600_000).toISOString();
const until = new Date(Date.now() + 60_000).toISOString();
const url =
  `https://api.supabase.com/v1/projects/${REF}/analytics/endpoints/logs.all` +
  `?sql=${encodeURIComponent(SQL)}` +
  `&iso_timestamp_start=${encodeURIComponent(since)}` +
  `&iso_timestamp_end=${encodeURIComponent(until)}`;

const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
const text = await res.text();

let body;
if (!res.ok) {
  body = `تعذّر قراءة السجلّ — HTTP ${res.status}\n${text.slice(0, 1200)}\n`;
} else {
  let rows = [];
  try {
    const j = JSON.parse(text);
    rows = Array.isArray(j) ? j : (j.result ?? j.data ?? []);
  } catch {
    body = `ردٌّ غيرُ متوقّع:\n${text.slice(0, 1200)}\n`;
  }
  if (body === undefined) {
    const stamp = (t) =>
      typeof t === 'number'
        ? new Date(t / 1000).toISOString().slice(5, 16).replace('T', ' ')
        : String(t ?? '').slice(5, 16).replace('T', ' ');
    const byFn = new Map();
    for (const r of rows) {
      const u = String(r.url ?? '');
      const m = u.match(/functions\/v1\/([a-z-]+)/);
      const k = `${m ? m[1] : u.slice(0, 40)} ${r.status_code}`;
      byFn.set(k, (byFn.get(k) ?? 0) + 1);
    }
    body =
      `سجلُّ الدوالّ — ${rows.length} طلباً في آخر ٣ ساعات (UTC)\nمن ${since.slice(5, 16)}\n` +
      [...byFn.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v.toString().padStart(4)} × ${k}`).join('\n') +
      '\n\n— وwash-bot وحدَها —\n' +
      (rows.filter((r) => String(r.url ?? '').includes('wash-bot')).length
        ? rows
            .filter((r) => String(r.url ?? '').includes('wash-bot'))
            .map((r) => `${stamp(r.timestamp)} | ${r.status_code} | ${r.event_message ?? ''}`.slice(0, 200))
            .join('\n')
        : 'لا طلبَ واحداً — تيليجرام لم يصل إلى الدالّة إطلاقاً.') +
      '\n';
  }
}

console.log(body);
const out = process.argv[2];
if (out) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(out, body);
}
