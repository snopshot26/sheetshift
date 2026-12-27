import {layout, recommend} from './solver.mjs';
import {readParts} from './csv.mjs';

const $ = id => document.getElementById(id);
const colors = ['#53c1ae','#ff8152','#a6a1ef','#e6bd56','#84b6ec','#ee8da8','#94c872','#b09c84'];
const fields = ['name','width','quantity','allowance'];
const dimensions = ['width','height','partHeight','gap'];
let order, baseline, best, active, index, trim, page;
const pageSize = 16;
function append(parent, tag, text='', cls='') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  parent.append(node);
  return node;
}

function inputs() {
  return [...$('parts').children].map(row => Object.fromEntries(
    fields.map((key,i) => [key, i ? row.children[i].valueAsNumber : row.children[i].value.trim()])));
}
function setParts(parts) {
  $('parts').replaceChildren();
  parts.forEach((part,i) => {
    const row = append($('parts'),'div','','part');
    row.style.setProperty('--part',colors[i]);
    fields.forEach((key,n) => {
      const input = append(row,'input');
      input.type = n ? 'number' : 'text';
      input.value = part[key] ?? '';
      if (n) input.min = n === 3 ? 0 : 1;
      else input.maxLength = 32;
      input.setAttribute('aria-label','Part ' + (i+1) + ' ' + key);
    });
    const remove = append(row,'button','×');
    remove.setAttribute('aria-label','Remove part ' + (i+1));
    remove.disabled = parts.length === 1;
    remove.onclick = () => setParts(inputs().filter((_,k) => k !== i));
  });
  $('add').disabled = parts.length === 8;
  calculate();
}
function sheet() {
  return Object.fromEntries(dimensions.map(k => [k,$(k).valueAsNumber]));
}
function error(message) {
  $('error').textContent = message;
  $('result').hidden = $('print').disabled = true;
}
function calculate() {
  try {
    order = {...sheet(),parts:inputs()};
    ({baseline,best} = recommend(order));
    $('which').replaceChildren(...order.parts.map((part,i) => new Option(part.name,i)));
    $('optimal').disabled = !best;
    const fallback = order.parts.findIndex(p => p.allowance > 0);
    select(best?.index ?? Math.max(0,fallback),best?.trim ?? 0);
  } catch (err) { error(err.message); }
}
function select(i,t) {
  index = i;
  $('which').value = index;
  $('slider').max = order.parts[index].allowance;
  $('slider').disabled = !order.parts[index].allowance;
  show(t);
}
function show(t) {
  try {
    active = layout(order,index,t);
  } catch (err) {
    $('slider').value = trim;
    $('error').textContent = err.message + ' Keeping the previous layout.';
    return;
  }
  $('error').textContent = '';
  $('result').hidden = $('print').disabled = false;
  trim = t;
  page = 0;
  $('slider').value = trim;
  $('reduction').textContent = (trim ? '−' : '') + trim + ' mm';
  $('original').setAttribute('aria-pressed',trim===0);
  $('optimal').setAttribute('aria-pressed',best?.index===index && best.trim===trim);
  $('from').textContent = baseline.sheets;
  $('to').textContent = active.sheets;
  const delta = baseline.sheets-active.sheets;
  $('saved').textContent = delta ? delta + (delta === 1 ? ' sheet saved' : ' sheets saved') : 'Same sheet count';
  const count = order.parts.reduce((sum,p) => sum+p.quantity,0);
  $('quantity').textContent = count + ' pieces · ' + (100*delta/baseline.sheets).toFixed(1) + '% fewer sheets';
  $('reason').textContent = best
    ? 'Smallest saving change · ' + order.parts[best.index].name + ' from ' +
      order.parts[best.index].width + ' to ' + best.result.widths[best.index] + ' mm (−' + best.trim + ' mm).'
    : 'No single width adjustment within these allowances saves a sheet.';
  $('key').replaceChildren();
  order.parts.forEach((p,i) => {
    const label = append($('key'),'span',p.name+' '+active.widths[i]);
    label.style.setProperty('--part',colors[i]);
  });
  const first = active.rows.find(r => r.includes(index));
  const used = first.reduce((sum,i) => sum + active.widths[i],0) + (first.length-1)*order.gap;
  const equation = first.length <= 6 ? first.map(i=>active.widths[i]).join(' + '+order.gap+' + ')+' = ' : '';
  $('proof').textContent = 'Row with ' + order.parts[index].name + ' · ' + equation + used +
    ' mm of ' + order.width + ' mm used. ' + active.perSheet + ' rows fit per sheet. ' +
    baseline.rows.length + ' → ' + active.rows.length + ' rows in total.';
  $('printData').replaceChildren();
  append($('printData'),'h2','Proposed dimensions');
  append($('printData'),'p','Usable sheet ' + order.width + ' × ' + order.height + ' mm · Gap ' + order.gap + ' mm · Fixed orientation');
  order.parts.forEach((p,i) => append($('printData'),'p',p.quantity+' × '+p.name+' · width '+p.width+' → '+active.widths[i]+' mm · height '+order.partHeight+' mm'));
  printRows('Original', baseline);
  printRows('Proposed', active);
  estimate();
  draw();
}
// Group repeated rows for a paper proposal, independent of the visible page.
function printRows(title, result) {
  const patterns = new Map();
  for (const row of result.rows) {
    const key = row.join(',');
    if (!patterns.has(key)) patterns.set(key,{count:0,row});
    patterns.get(key).count++;
  }
  append($('printData'),'h3',title + ' · ' + result.sheets + ' sheets');
  for (const {count,row} of patterns.values()) {
    const line = append($('printData'),'div','','pattern');
    const groups = new Map();
    const diagram = append(line,'div','','diagram');
    for (const i of row) {
      groups.set(i,(groups.get(i) || 0) + 1);
      const block = append(diagram,'i');
      block.style.background = colors[i];
      block.style.width = 100 * result.widths[i] / order.width + '%';
      diagram.style.gap = 100 * order.gap / order.width + '%';
    }
    append(line,'p',count + ' rows × [' +
      [...groups].map(([i,n]) => n + ' ' + order.parts[i].name).join(' + ') + ']');
  }
}

function estimate() {
  const cost = $('cost').valueAsNumber, fee = $('fee').valueAsNumber;
  const out = $('estimate');
  if (['cost','fee'].some(id=>!$(id).validity.valid)) out.textContent = 'Enter nonnegative costs with up to two decimal places.';
  else if (Number.isFinite(cost)) {
    const net = Math.round(cost*100)*(baseline.sheets-active.sheets) - (trim ? Math.round((fee||0)*100) : 0);
    out.textContent = 'Estimated savings after change cost · ' + (net/100).toFixed(2);
  } else out.textContent = '';
}

// Return coordinates relative to the usable area, with no outside gap.
function positions(n) {
  const start = n * active.perSheet;
  return active.rows.slice(start,start+active.perSheet).flatMap((row,r) => {
    let x = 0;
    return row.map(i => {
      const pos = {type:i, name:order.parts[i].name, x, y:r*(order.partHeight+order.gap),
        width:active.widths[i],height:order.partHeight};
      x += pos.width+order.gap;
      return pos;
    });
  });
}

function draw() {
  const panel = $('layout');
  panel.replaceChildren();
  const start = page*pageSize, end = Math.min(start+pageSize,baseline.sheets);
  for (let n=start;n<end;n++) {
    const unused = n >= active.sheets;
    const card = append(panel,'button','',unused ? 'card unused' : 'card');
    card.disabled = unused;
    card.setAttribute('aria-label',unused ? 'Sheet saved' : 'Inspect sheet '+(n+1));
    const board = append(card,'div','','board');
    if (!unused) {
      const ratio = order.width/order.height;
      board.style.width = Math.min(100,ratio*180)+'%';
      board.style.aspectRatio = ratio;
      for (const piece of positions(n)) {
        const item = append(board,'i');
        Object.assign(item.style,{left:100*piece.x/order.width+'%',top:100*piece.y/order.height+'%',
          width:100*piece.width/order.width+'%',height:100*piece.height/order.height+'%',
          background:colors[piece.type]});
      }
      card.onclick = () => inspect(n);
    } else board.textContent = '✓';
    append(card,'span',unused ? 'saved' : String(n+1).padStart(2,'0'));
  }
  $('prev').hidden = $('next').hidden = baseline.sheets <= pageSize;
  $('prev').disabled = page === 0;
  $('next').disabled = end === baseline.sheets;
  $('hint').textContent = 'Select a sheet for coordinates. ' + (baseline.sheets > pageSize ?
    'Showing '+(start+1)+'–'+end+' of '+baseline.sheets+' slots.' : '');
}
function inspect(n) {
  $('detailTitle').textContent = 'Sheet '+(n+1)+' of '+active.sheets;
  $('list').replaceChildren();
  const table = append($('list'),'table');
  const head = append(table,'tr');
  for (const h of ['Part','X','Y','Width','Height']) append(head,'th',h);
  for (const p of positions(n)) {
    const row = append(table,'tr');
    for (const v of [p.name,p.x,p.y,p.width,p.height]) append(row,'td',v);
  }
  $('detail').showModal();
}
function loadDemo() {
  dimensions.forEach((key,i)=>$(key).value=[1210,2430,400,4][i]);
  $('fee').value = $('cost').value = '';
  setParts(readParts(sample));
}
$('demo').onclick = loadDemo;
$('parts').oninput = calculate;
for (const id of dimensions) $(id).oninput = calculate;
$('cost').oninput = $('fee').oninput = estimate;
$('add').onclick = () => {
  const parts = inputs();
  let num = parts.length+1;
  while (parts.some(p=>p.name.toLowerCase()==='part '+num)) num++;
  setParts([...parts,{name:'Part '+num,width:Math.max(1,Math.floor(sheet().width/2))||1,quantity:1,allowance:0}]);
};
$('slider').oninput = e => show(e.target.valueAsNumber);
$('which').onchange = e => select(Number(e.target.value),0);
$('optimal').onclick = () => select(best.index,best.trim);
$('original').onclick = () => show(0);
$('prev').onclick = () => { page--; draw(); };
$('next').onclick = () => { page++; draw(); };
$('close').onclick = () => $('detail').close();
$('print').onclick = () => window.print();
$('download').onclick = () => {
  const data = {units:'mm',order, originalSheets:baseline.sheets, proposedSheets:active.sheets,
    widths:active.widths, sheets:Array.from({length:active.sheets},(_,i)=>positions(i))};
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download = 'sheetshift-layout.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
// Discard pending reads when a user pastes data, picks a different file or reopens.
let readVersion = 0;
$('raw').oninput = () => { readVersion++; };
$('import').onclick = () => {
  readVersion++;
  $('raw').value = sample;
  $('file').value = $('csvError').textContent = '';
  $('loader').showModal();
};
$('cancel').onclick = () => $('loader').close();
$('file').onchange = async e => {
  const version = ++readVersion;
  const file = e.target.files[0];
  if (!file) return;
  $('raw').value = '';
  $('csvError').textContent = '';
  try {
    if (file.size > 100000) throw Error('Choose a CSV under 100 KB.');
    const content = await file.text();
    if (version === readVersion) $('raw').value = content;
  } catch (err) { if (version === readVersion) $('csvError').textContent = err.message; }
};
$('csvForm').onsubmit = e => {
  e.preventDefault();
  try {
    const parts = readParts($('raw').value);
    recommend({...sheet(),parts});
    setParts(parts);
    $('loader').close();
  } catch (err) { $('csvError').textContent = err.message; }
};
loadDemo();
