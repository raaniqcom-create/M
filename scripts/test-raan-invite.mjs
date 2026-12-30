// دعوةُ ران: تتوقّف وحدَها، ولا تعلو شاشةَ البداية، وملفّاها موجودان.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { raanInviteOpen, RAAN_LINKS } from '../lib/raanInvite.ts';

const at = (p) => new URL(`../${p}`, import.meta.url);
assert.equal(raanInviteOpen(Date.parse('2027-02-28T23:59:00+03:00')), true);
assert.equal(raanInviteOpen(Date.parse('2027-03-01T00:00:00+03:00')), false);
for (const p of ['ios', 'android', 'other']) assert.notEqual(RAAN_LINKS[p].rider, RAAN_LINKS[p].captain);
const z = (f) => Number(readFileSync(at(f), 'utf8').match(/fixed inset-0 z-\[(\d+)\]/)[1]);
assert.ok(z('components/RaanInvite.tsx') < z('components/FirstRun.tsx'), 'الدعوةُ تعلو طلبَ المدينة والإشعارات');
for (const n of ['taxi', 'captain', 'women']) {
  assert.ok(statSync(at(`public/promo/raan-${n}.mp4`)).size < 2_000_000, 'الفيديو أثقلُ من شبكة هاتف');
  assert.ok(statSync(at(`public/promo/raan-${n}.webp`)).size < 100_000);
}
console.log('✓ دعوةُ ران');
