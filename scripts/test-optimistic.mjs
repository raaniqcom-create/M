// `settle`: آخرُ ضغطةٍ تبقى، والفشلُ يعود إلى ما كُتب فعلاً.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync(new URL('../lib/optimistic.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText;
const { settle } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const later = (v) => new Promise((r) => setTimeout(() => r(v), 5));

// ضغطةٌ واحدة
assert.deepEqual(await settle('a', true, false, () => later(true)), { ok: true, value: true });

// فشلٌ (وشبكةٌ ترمي) ← يعود
assert.deepEqual(await settle('a', true, false, () => later(false)), { ok: false, value: false });
assert.deepEqual(await settle('a', true, false, () => Promise.reject(new Error('net'))), { ok: false, value: false });

// ثلاثُ ضغطاتٍ سريعة: تشغيل، إطفاء، تشغيل ← تشغيل، ولا كتابتان معاً
let inFlight = 0;
let max = 0;
const wrote = [];
const write = async (v) => {
  max = Math.max(max, ++inFlight);
  await later();
  wrote.push(v);
  inFlight--;
  return true;
};
const all = await Promise.all([true, false, true].map((v) => settle('b', v, false, write)));
assert.deepEqual(all.at(-1), { ok: true, value: true });
assert.deepEqual(wrote, [true]);

// ضغطتان ← عاد إلى الأصل: تُكتب الأولى ثمّ تُلغى
const pair = await Promise.all([true, false].map((v) => settle('c', v, false, write)));
assert.deepEqual(pair[1], { ok: true, value: false });
assert.deepEqual(wrote, [true, true, false]);
assert.equal(max, 1);

// فشلت الأولى والثانيةُ تريد الأصل ← لا خطأَ يُقال
const undo = await Promise.all([true, false].map((v) => settle('d', v, false, () => later(false))));
assert.deepEqual(undo[1], { ok: true, value: false });

console.log('✓ optimistic');
