// Read a comma-separated table, including quoted commas and doubled quotes.
export function readParts(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).map((line,n) => ({line,n})).filter(r => r.line.trim());
  if (lines.length < 2 || lines.length > 9) throw Error('Include a header and 1–8 rows.');
  const rows = lines.map(({line,n}) => {
    const fields = [];
    const field = /[ \t]*(?:"((?:[^"]|"")*)"|([^",]*))[ \t]*(,|$)/y;
    let match;
    do {
      match = field.exec(line);
      if (!match) throw Error('Check quotes on line ' + (n+1) + '.');
      fields.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    } while (match[3]);
    if (fields.length !== 4) throw Error('Expected four columns on line ' + (n+1) + '.');
    return fields;
  });
  if (rows.shift().map(h => h.toLowerCase()).join(',') !== 'name,width,quantity,allowance')
    throw Error('Use this header — name,width,quantity,allowance');
  return rows.map(([name, w, q, a], i) => {
    if (![w,q,a].every(s => /^\d+$/.test(s))) throw Error('Expected whole numbers on line ' + (lines[i+1].n+1) + '.');
    return {name, width:Number(w), quantity:Number(q), allowance:Number(a)};
  });
}
