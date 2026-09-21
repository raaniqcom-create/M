// اسمُ بوت الغسل — مكتوبٌ مرّةً، ولا مفتاحَ في ملفٍّ أبداً.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WASH } from '../lib/wash.ts';

let n = 0;
const ok = (label, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${label}`);
};

ok('الاسمُ صالحٌ كاسمِ بوتٍ في تيليجرام', () => {
  // تيليجرام: ٥–٣٢ حرفاً، حروفٌ وأرقامٌ وشرطةٌ سفليّة، وينتهي بـbot.
  assert.match(WASH.bot, /^[A-Za-z][A-Za-z0-9_]{3,30}[A-Za-z0-9]$/, WASH.bot);
  assert.match(WASH.bot.toLowerCase(), /bot$/);
  assert.equal(WASH.bot.startsWith('@'), false, 'الـ@ تُضاف في الرابط لا هنا');
});

ok('ويُقرأ من مكانٍ واحد — لا اسمَ مكتوبٌ في واجهة', () => {
  const skip = new Set(['node_modules', '.next', '.git', 'out', 'graphify-out', 'android', 'ios']);
  const hits = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      if (skip.has(e)) continue;
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(p) && p !== 'lib/wash.ts') {
        const src = readFileSync(p, 'utf8');
        // الرابطُ يُبنى دائماً بـ`t.me/${WASH.bot}`؛ واسمٌ مكتوبٌ بيده في
        // مكوّنٍ يبقى على القديم يومَ يتبدّل البوت — وقد تبدّل مرّةً فعلاً.
        if (/t\.me\/[A-Za-z0-9_]*bot/i.test(src)) hits.push(p);
      }
    }
  };
  walk('.');
  // بوتُ الوقود مكتوبٌ صراحةً في مواضعَ سبقت هذا الملفّ — هذا الفحصُ لبوت
  // الغسل وحدَه، فما كان اسمُه ليس بوتَ الغسل يُستثنى.
  const bad = hits.filter((p) => /car|wash|غسل/i.test(readFileSync(p, 'utf8').match(/t\.me\/[A-Za-z0-9_]*bot/i)?.[0] ?? ''));
  assert.deepEqual(bad, [], `اسمُ بوت الغسل مكتوبٌ بيده في: ${bad.join(', ')}`);
});

// **ولا مفتاحَ في ملفّ.** قاعدةُ صاحب المنصّة، وقد مرّ مفتاحان في المحادثة
// ولم يُكتب أيُّهما. ونمطُ مفاتيح تيليجرام: أرقامٌ ثمّ نقطتان ثمّ ٣٥ حرفاً.
ok('ولا مفتاحَ تيليجرام مكتوبٌ في المستودع', () => {
  const skip = new Set(['node_modules', '.next', '.git', 'out', 'graphify-out', 'android', 'ios']);
  const found = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      if (skip.has(e)) continue;
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|mjs|js|json|md|ya?ml|sql|sh|toml)$/.test(p)) {
        if (/\b\d{8,12}:AA[A-Za-z0-9_-]{30,}/.test(readFileSync(p, 'utf8'))) found.push(p);
      }
    }
  };
  walk('.');
  assert.deepEqual(found, [], `مفتاحُ بوتٍ مكتوبٌ في: ${found.join(', ')}`);
});

console.log(`\n${n} فحصاً — كلُّها خضراء.`);
