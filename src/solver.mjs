// Dimensions are integer millimetres. The gap is charged once per adjacent pair.
export function validate(order) {
  const integer = (value, lo, hi, label) => {
    if (!Number.isInteger(value) || value < lo || value > hi)
      throw Error(label + ' must be a whole number from ' + lo + ' to ' + hi + '.');
  };
  const {width, height, gap, partHeight, parts} = order;
  integer(width, 1, 100000, 'Sheet width');
  integer(height, 1, 100000, 'Sheet height');
  integer(gap, 0, 1000, 'Gap');
  integer(partHeight, 1, height, 'Part height');
  if (!Array.isArray(parts) || !parts.length || parts.length > 8)
    throw Error('Enter 1–8 part types.');
  const names = new Set();
  let count = 0;
  for (const part of parts) {
    if (typeof part?.name !== 'string' || !part.name.trim() || part.name.length > 32 ||
        /[\u0000-\u001f]/.test(part.name)) throw Error('Use a name of 1–32 printable characters.');
    const name = part.name.trim().toLowerCase();
    if (names.has(name)) throw Error('Give each part a distinct name.');
    names.add(name);
    integer(part.width, 1, width, part.name + ' width');
    integer(part.allowance, 0, part.width-1, part.name + ' allowance');
    integer(part.quantity, 1, 1200, part.name + ' quantity');
    count += part.quantity;
  }
  if (count > 1200) throw Error('Use at most 1,200 pieces in total.');
}

// When three pieces cannot share a row, maximize the number of pairs.
// If the widest fits with anything it can always pair with the narrowest:
// swap their former partners, who also fit, or move the unpaired piece.
function pairRows(pieces, size, limit) {
  let last = pieces.length - 1;
  const rows = [];
  for (let first = 0; first <= last; first++) {
    const row = [pieces[first]];
    if (first < last && size[pieces[first]] + size[pieces[last]] <= limit)
      row.push(pieces[last--]);
    rows.push(row);
  }
  return rows;
}

function packRows(pieces, size, limit, budget) {
  pieces.sort((a,b) => size[b] - size[a]);
  if (pieces.length < 3 || pieces.slice(-3).reduce((sum,i) => sum+size[i],0) > limit)
    return pairRows(pieces, size, limit);

  // First fit gives a valid upper bound. Material and cardinality give lower bounds.
  const rows = [], spaces = [];
  let total = 0, used = 0, lower = 0;
  for (const i of pieces) {
    total += size[i];
    lower = Math.max(lower, Math.ceil(++used / Math.floor(limit / size[i])));
    let slot = spaces.findIndex(room => room >= size[i]);
    if (slot < 0) {
      slot = spaces.length;
      spaces.push(limit);
      rows.push([]);
    }
    spaces[slot] -= size[i];
    rows[slot].push(i);
  }
  lower = Math.max(lower, Math.ceil(total / limit));
  if (rows.length === lower) return rows;

  // Exact fixed-bin feasibility search. Identical free spaces are interchangeable.
  // Refuse unusually expensive instances rather than claim an unproved minimum.
  const tooLarge = () => { throw Error('Exact search limit reached. Try fewer pieces or a simpler mix of widths.'); };
  if (pieces.length > 180) tooLarge();
  for (let count = lower; count < rows.length; count++) {
    const free = Array(count).fill(limit);
    const bins = Array.from({length:count}, () => []);
    function place(index) {
      if (index === pieces.length) return true;
      if (--budget.left < 0) tooLarge();
      const i = pieces[index], seen = new Set();
      for (let k = 0; k < count; k++) {
        const space = free[k];
        if (space < size[i] || seen.has(space)) continue;
        seen.add(space);
        free[k] -= size[i];
        bins[k].push(i);
        if (place(index+1)) return true;
        bins[k].pop();
        free[k] = space;
      }
      return false;
    }
    if (place(0)) return bins;
  }
  return rows;
}

export function layout(order, index = -1, trim = 0, budget = {left:150000}) {
  validate(order);
  const {width, height, partHeight, gap, parts} = order;
  if (!Number.isInteger(index) || index < -1 || index >= parts.length ||
      !Number.isInteger(trim) || trim < 0 || trim > (parts[index]?.allowance ?? 0))
    throw Error('Choose a part and a reduction within its allowance.');
  const widths = parts.map((p,i) => p.width - (i === index ? trim : 0));
  const pieces = parts.flatMap((p,i) => Array(p.quantity).fill(i));
  // Add one virtual gap to both each piece and the row to remove the trailing gap.
  const rows = packRows(pieces, widths.map(w => w+gap), width+gap, budget);
  const perSheet = Math.floor((height+gap)/(partHeight+gap));
  const sheets = Math.ceil(rows.length/perSheet);
  return {widths, rows, perSheet, sheets};
}

export function recommend(order) {
  const budget = {left:150000};
  const baseline = layout(order, -1, 0, budget);
  let best = null;
  if (baseline.sheets > 1) order.parts.forEach((part,index) => {
    if (!part.allowance) return;
    let lo = 1, hi = part.allowance;
    let result = layout(order, index, hi, budget);
    if (result.sheets >= baseline.sheets) return;
    // Every feasible placement remains feasible if that one part gets narrower.
    while (lo < hi) {
      const mid = Math.floor((lo+hi)/2);
      const candidate = layout(order, index, mid, budget);
      if (candidate.sheets < baseline.sheets) {
        hi = mid;
        result = candidate;
      } else lo = mid+1;
    }
    if (!best || lo < best.trim || (lo === best.trim && result.sheets < best.result.sheets))
      best = {index, trim:lo, result};
  });
  return {baseline, best};
}
