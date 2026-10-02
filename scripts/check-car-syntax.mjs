// شاشاتُ السيارة تُترجَم في السحابة وحدَها — فهذا ما يُفحص قبل الدفع.
//
//   node scripts/check-car-syntax.mjs
//
// ── ولماذا فحصٌ بدائيٌّ أصلاً ────────────────────────────────────────────
//
// كلُّ ما في المشروع يُفحص هنا قبل أن يُدفع: `tsc --noEmit` و`npm run build`
// و`check-functions.mjs` وعشرون ملفَّ `test-*.mjs`. وجافا وسويفت وحدَهما لا
// مترجِمَ لهما على هذه الحاسبة — لا JDK ولا Xcode — فتذهبان إلى CI بلا فحص.
//
// **ووقع ذلك.** ٢ تشرين الأوّل ٢٠٢٦: سطرٌ جديدٌ حقيقيٌّ كُتب داخل نصٍّ في
// `ProductScreen.java` بدل `\n`، فصار النصُّ غيرَ مُغلَق. ترجمةُ أندرويد
// سقطت بأربعة أخطاءٍ بعد إحدى عشرة دقيقةً على عدّاد CI — وهو خطأٌ كان
// يُكشَف هنا في جزءٍ من الثانية.
//
// فهذا ليس مترجِماً ولا يدّعي أن يكون: لا يعرف نوعاً ولا يحلّ رمزاً، ولن
// يمسك `cannot find symbol`. وإنّما يمسك الصنفَ الذي تُحدثه التحريراتُ
// الآليّة — نصٌّ لم يُغلَق، وقوسٌ لم يُوازَن. وذلك أرخصُ من دورةٍ في CI.
//
// وهو **زيادةٌ** على CI لا بديلٌ منها: الترجمةُ الحقيقيّةُ تبقى هناك.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIRS = ['android/app/src/main/java/online/muhta/app/car', 'ios/App/App'];
const EXT = /\.(java|swift)$/;

const files = DIRS.flatMap((d) =>
  readdirSync(d)
    .filter((f) => EXT.test(f))
    .map((f) => join(d, f))
);

let failed = 0;
const fail = (where, what) => {
  failed++;
  console.log(`  ✗ ${where}: ${what}`);
};

for (const path of files) {
  const src = readFileSync(path, 'utf8');
  const depth = { '{': 0, '(': 0, '[': 0 };
  let i = 0;
  let line = 1;

  while (i < src.length) {
    const c = src[i];

    if (c === '\n') {
      line++;
      i++;
      continue;
    }

    // التعليقاتُ تُتخطّى: فيها أقواسٌ عربيّةٌ وعلاماتُ اقتباسٍ «…» بلا حساب.
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      const skipped = src.slice(i, end < 0 ? src.length : end);
      line += (skipped.match(/\n/g) ?? []).length;
      i = end < 0 ? src.length : end + 2;
      continue;
    }
    if (src.startsWith('//', i)) {
      const nl = src.indexOf('\n', i);
      i = nl < 0 ? src.length : nl;
      continue;
    }

    // ── النصُّ لا يعبر سطراً ────────────────────────────────────────────
    //
    // ولا نصَّ متعدّدَ الأسطر في هذين الملفّين: جافا ٢١ تعرف `"""` لكنّها
    // لا تُستعمل هنا، وسويفت كذلك. فعبورُ السطر عطلٌ لا أسلوب.
    if (c === '"' || c === "'") {
      const quote = c;
      let j = i + 1;
      let closed = false;
      while (j < src.length) {
        if (src[j] === '\\') {
          j += 2;
          continue;
        }
        if (src[j] === '\n') break;
        if (src[j] === quote) {
          closed = true;
          break;
        }
        j++;
      }
      if (!closed) {
        fail(`${path}:${line}`, 'نصٌّ لم يُغلَق قبل نهاية السطر');
        // يُقفز إلى السطر التالي: بلا ذلك ينزلق الحسابُ فيُشتَّت الخطأُ الواحد
        // على بقيّة الملفّ، ويصير التقريرُ أسوأَ من لا تقرير.
        const nl = src.indexOf('\n', i);
        i = nl < 0 ? src.length : nl;
        continue;
      }
      i = j + 1;
      continue;
    }

    if (c === '{' || c === '(' || c === '[') depth[c]++;
    else if (c === '}') depth['{']--;
    else if (c === ')') depth['(']--;
    else if (c === ']') depth['[']--;
    i++;
  }

  for (const [open, n] of Object.entries(depth)) {
    if (n !== 0) fail(path, `${open} غيرُ متوازنٍ بفارق ${n}`);
  }
}

console.log(
  failed
    ? `\n${failed} عطلاً في ${files.length} ملفّاً.`
    : `${files.length} ملفَّ سيّارةٍ — نصوصُها مُغلَقةٌ وأقواسُها متوازنة.`
);
process.exit(failed ? 1 : 0);
