import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readParts} from '../src/csv.mjs';
import {recommend} from '../src/solver.mjs';
const header = 'name,width,quantity,allowance\n';

test('accepts spreadsheet CSV with quotes, BOM, CRLF and blank rows', () => {
  const csv = '\uFEFF' + header + '"Side ""B"", red", 517, 22, 3\r\n\r\n';
  assert.deepEqual(readParts(csv), [{name:'Side "B", red', width:517, quantity:22, allowance:3}]);
});
test('rejects ambiguous or incomplete inputs', () => {
  for (const row of ['"A,4,2,3','a, ,2,3','a,4,2.3,1','a,3,7,','a,4,2,1,','a,0x12,5,1','']) {
    assert.throws(() => readParts(header+row));
  }
  assert.throws(() => readParts('name,width,allowance,quantity\nA,4,5,1'));
});
test('the downloadable example and the optimizer agree', () => {
  const parts = readParts(readFileSync(new URL('../examples/signs.csv',import.meta.url),'utf8'));
  const {baseline,best} = recommend({width:1210,height:2430,partHeight:400,gap:4,parts});
  assert.deepEqual([baseline.sheets,best.trim,best.result.sheets],[15,2,10]);
});

test('diagnostics use physical line numbers after blank lines', () => {
  assert.throws(() => readParts(header+'\nA,10,x,0'), /line 3/);
});
