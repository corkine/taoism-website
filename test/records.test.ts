import assert from 'node:assert/strict';
import { compact, merge, indexText, unpack } from '../src/utils/record_merge';
import { readFileSync } from 'node:fs';
const f = JSON.parse(readFileSync('test/highlights.json', 'utf8'));
const { left: l, right: r, expected: x } = f;
for (const [raw, start, end, n] of f.positions) {
  const i = indexText(raw),
    s = { ...r.a.value, ...i.select(start, end) };
  assert.equal(s.occurrence, n);
  assert.deepEqual(i.locate(s), { start, end });
  assert.equal(i.locate({ ...s, text: '不存在' }), null);
}
assert.deepEqual(indexText('天地').locate(l.b.value), { start: 0, end: 2 });
assert.throws(() => unpack({ schemaVersion: 2, records: {} }));
assert.deepEqual(merge(l, r), merge(r, l));
assert.deepEqual(merge(l, l), l);
assert.deepEqual(merge(merge(l, r), x), merge(l, merge(r, x)));
assert.deepEqual(compact(merge(l, r)), x);
assert.deepEqual(compact(merge(r, l)), x);
assert.deepEqual(compact(merge(x, l)), x);
for (const w of f.wins) {
  const winner = { a: { ...r.a, ...w } };
  assert.deepEqual(merge(winner, r), winner);
  assert.deepEqual(merge(r, winner), winner);
}
