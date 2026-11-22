// تدقيقُ نحوِ الترحيلات قبل دفعها — لا Postgres ولا Docker على هذه الحاسبة.
//
//   node scripts/check-sql.mjs                       ← كلُّ مجلّد الترحيلات
//   node scripts/check-sql.mjs supabase/migrations/20261122_fix_core.sql …
//
// المحلّلُ هو محلّلُ Postgres نفسُه مترجَماً إلى WebAssembly، فما يمرّ من هنا
// يمرّ نحوُه هناك. وهو **نحوٌ لا دلالة**: جدولٌ غيرُ موجودٍ أو عمودٌ مكتوبٌ
// خطأً يمرّ من هنا ويسقط عند التطبيق. ومع ذلك يمسك الفاصلةَ الناقصةَ والقوسَ
// المفتوحَ و`$$` غيرَ المغلق — وهذا الصنفُ بعينُه أسقط النشرَ مرّتين من قبل.
//
// ── وملفٌّ لكلّ عمليّة ───────────────────────────────────────────────────
//
// النسخةُ الأولى حلّلت الملفّاتِ كلَّها بنسخةٍ واحدةٍ من الوحدة، فسقط الثاني
// بـ«fatal flex scanner internal error» ثمّ انهارت العمليّةُ على الثالث —
// والملفّانِ سليمانِ تماماً، يمرّان وحدَهما. الحالةُ تتسرّب بين التحليلات
// داخل WebAssembly. فكلُّ ملفٍّ في عمليّةٍ وحدَه: أبطأُ بثوانٍ، وصادق.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const SELF = fileURLToPath(import.meta.url);

/** الابنُ: ملفٌّ واحد، ويطبع سطراً واحداً. */
if (process.argv[2] === '--one') {
  const initModule = (await import('pg-query-emscripten')).default;
  const init = initModule.default ?? initModule;
  const pg = await init();
  const sql = readFileSync(process.argv[3], 'utf8');
  const r = pg.parse(sql);
  if (r.error) {
    const line = sql.slice(0, r.error.cursorpos).split('\n').length;
    console.log(`ERR\t${line}\t${r.error.message}`);
  } else {
    console.log(`OK\t${r.parse_tree.stmts.length}`);
  }
  process.exit(0);
}

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => join('supabase/migrations', f));

let bad = 0;
for (const f of files) {
  const name = f.split(/[\\/]/).pop();
  let out;
  try {
    out = execFileSync(process.execPath, [SELF, '--one', f], { encoding: 'utf8' }).trim();
  } catch {
    bad++;
    console.log(`✗ ${name} — انهار المحلّل`);
    continue;
  }
  const [kind, a, b] = out.split('\t');
  if (kind === 'OK') console.log(`✓ ${name} — ${a} جملة`);
  else {
    bad++;
    console.log(`✗ ${name}:${a} — ${b}`);
  }
}
console.log(bad ? `\n${bad} ملفّاً ساقطاً.` : `\n${files.length} ملفّاً — نحوُها سليم.`);
process.exit(bad ? 1 : 0);
