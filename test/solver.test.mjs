import test from 'node:test';
import assert from 'node:assert/strict';
import {layout, recommend, validate} from '../src/solver.mjs';

const part = (name, width, quantity = 1, allowance = 0) => ({name, width, quantity, allowance});
const singleRow = {width:10, height:1, partHeight:1, gap:0};
const signs = {
  width:1210, height:2430, gap:4, partHeight:400,
  parts:[part('North', 605, 60), part('South', 603, 60, 3)]
};

test('60 signs of each type need 15 sheets until South shrinks by 2 mm', () => {
  const {baseline, best} = recommend(signs);
  assert.equal(baseline.perSheet, 6);
  assert.equal(baseline.rows.length, 90);
  assert.equal(baseline.sheets, 15);
  assert.equal(layout(signs, 1, 1).sheets, 15);
  assert.equal(best.index, 1);
  assert.equal(best.trim, 2);
  assert.deepEqual(best.result.widths, [605, 601]);
  assert.equal(best.result.rows.length, 60);
  assert.ok(best.result.rows.every(row => row.length === 2 && row.includes(0) && row.includes(1)));
  assert.equal(best.result.sheets, 10);
});

test('a gap belongs between neighbours only, horizontally and vertically', () => {
  const order = {width:21, height:21, gap:1, partHeight:10, parts:[part('A', 10, 4)]};
  assert.equal(layout(order).sheets, 1);
  assert.equal(layout({...order, width:20}).sheets, 2);
  assert.equal(layout({...order, height:20}).sheets, 2);
  assert.equal(layout({...order, width:20, height:20}).sheets, 4);
});

test('no recommendation for fewer rows without fewer sheets, or for locked widths', () => {
  const order = {...singleRow, height:2, parts:[part('A', 6, 4, 1), part('B', 4, 1)]};
  // Four rows drop to three, both requiring two sheets.
  assert.equal(layout(order).rows.length, 4);
  assert.equal(layout(order, 0, 1).rows.length, 3);
  assert.equal(recommend(order).best, null);
  assert.equal(recommend({...singleRow, parts:[part('A', 6, 4)]}).best, null);
});

test('prefer the smallest trim, then fewer sheets, then the first part', () => {
  for (const [parts, index, sheets] of [
    [[part('A', 3, 4, 1), part('B', 9, 4, 2)], 0, 5],
    [[part('A', 5, 1, 1), part('B', 6, 3, 1)], 1, 2],
    [[part('A', 5, 1, 1), part('B', 6, 1, 1)], 0, 1]
  ]) {
    const {best} = recommend({...singleRow, parts});
    assert.deepEqual([best.index, best.trim, best.result.sheets], [index, 1, sheets]);
  }
});

test('improve a greedy three-row layout and refuse an exhausted exact search', () => {
  // First fit takes 6+3, 5+2+2, 2. An optimum takes 6+2+2 and 5+3+2.
  const parts = [part('A', 6), part('B', 5), part('C', 3), part('D', 2, 3)];
  const order = {...singleRow, parts};
  assert.equal(layout(order).rows.length, 2);
  assert.throws(() => layout(order, -1, 0, {left:0}), /search limit/i);
  const large = parts.map(p => ({...p, quantity:p.quantity * 31}));
  assert.throws(() => recommend({...order, parts:large}), /search limit/i);
});

test('reject unsupported sheet dimensions, part lists and reductions', () => {
  for (const patch of [{width:0}, {width:100001}, {height:400.1}, {gap:-1}, {gap:1001},
    {partHeight:0}, {partHeight:2431}, {parts:[]}, {parts:null},
    {parts:[part('North', 1), part(' north ', 2)]},
    {parts:Array.from({length:9}, (_, i) => part(String(i), 10))}])
    assert.throws(() => validate({...signs, ...patch}));
  for (const patch of [{width:1211}, {width:0}, {quantity:0}, {quantity:'1'}, {quantity:1.2},
    {allowance:605}, {allowance:-1}, {name:' '}, {name:'a\nb'}, {name:'x'.repeat(33)}])
    assert.throws(() => validate({...signs, parts:[{...signs.parts[0], ...patch}]}));
  for (const [index, trim] of [[-1,1], [2,0], [0,1], [1,4], [1,-1], [1,0.5]])
    assert.throws(() => layout(signs, index, trim), /allowance/);
  const limit = {...singleRow, parts:[part('A', 6, 1200)]};
  assert.equal(layout(limit).sheets, 1200);
  assert.throws(() => validate({...limit, parts:[...limit.parts, part('B', 1)]}), /total/);
});

// Independent oracle for at most eight pieces. Assign a bit to each physical
// piece and try every subset as the next row, without sorting or greedy bounds.
function exhaustiveRows(pieces, width, gap) {
  const count = 1 << pieces.length;
  const fits = Array.from({length:count}, (_, mask) => {
    const row = pieces.filter((_, i) => mask & (1 << i));
    return row.reduce((sum, w) => sum + w, 0) + (row.length - 1) * gap <= width;
  });
  const minimum = [0];
  for (let mask = 1; mask < count; mask++) {
    minimum[mask] = Infinity;
    for (let row = mask; row; row = (row - 1) & mask)
      if (fits[row]) minimum[mask] = Math.min(minimum[mask], 1 + minimum[mask ^ row]);
  }
  return minimum[count - 1];
}

function checkLayout(order, index = -1, trim = 0) {
  const {parts, width, height, gap, partHeight} = order;
  const widths = parts.map((p, i) => i === index ? p.width - trim : p.width);
  const pieces = parts.flatMap((p, i) => Array(p.quantity).fill(widths[i]));
  const rows = exhaustiveRows(pieces, width, gap);
  let capacity = 1;
  while ((capacity+1)*partHeight + capacity*gap <= height) capacity++;
  const actual = layout(order, index, trim);
  assert.deepEqual(actual.widths, widths);
  assert.equal(actual.rows.length, rows);
  assert.equal(actual.perSheet, capacity);
  assert.equal(actual.sheets, Math.ceil(rows/capacity));
  const counts = parts.map(() => 0);
  for (const row of actual.rows) {
    assert.ok(row.length > 0);
    assert.ok(row.reduce((sum, i) => sum + widths[i], 0) + gap*(row.length - 1) <= width);
    for (const i of row) counts[i]++;
  }
  assert.deepEqual(counts, parts.map(p => p.quantity));
  return actual;
}

test('seeded small batches match every row partition and every allowed one-part reduction', () => {
  let seed = 1759;
  const pick = n => Math.floor(((seed = seed * 16807 % 2147483647) / 2147483647) * n);
  for (let trial = 0; trial < 250; trial++) {
    const width = 5 + pick(16), height = 1 + pick(14);
    const parts = Array.from({length:1 + pick(4)}, (_, i) => {
      const w = 1 + pick(width);
      return part(String(i), w, 1 + pick(2), pick(w));
    });
    const order = {width, height, gap:pick(4), partHeight:1 + pick(height), parts};
    const baseline = checkLayout(order);
    const candidates = [];
    for (const [index, p] of parts.entries()) {
      for (let trim = 1; trim <= p.allowance; trim++) {
        const result = checkLayout(order, index, trim);
        if (result.sheets < baseline.sheets) candidates.push({index, trim, result});
      }
    }
    candidates.sort((a,b) => a.trim - b.trim || a.result.sheets - b.result.sheets || a.index - b.index);
    assert.deepEqual(recommend(order), {baseline, best:candidates[0] ?? null}, JSON.stringify(order));
  }
});
