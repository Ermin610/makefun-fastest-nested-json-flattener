const { readdirSync, readFileSync, writeFileSync } = require('node:fs');

function csvEscape(s) {
  if (/[,"\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function flattenRow(obj, prefix, out, colSet) {
  for (const k in obj) {
    const col = prefix === '' ? k : prefix + '.' + k;
    const v = obj[k];
    if (v === null) {
      colSet.add(col);
      out.set(col, '');
    } else if (typeof v === 'object') {
      if (Array.isArray(v)) {
        colSet.add(col);
        out.set(col, csvEscape(JSON.stringify(v)));
      } else {
        flattenRow(v, col, out, colSet);
      }
    } else if (typeof v === 'string') {
      colSet.add(col);
      out.set(col, csvEscape(v));
    } else {
      colSet.add(col);
      out.set(col, String(v));
    }
  }
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inFile = readdirSync(inDir).find((f) => f.endsWith('.in'));
if (!inFile) throw new Error(`No .in file in ${inDir}`);

const rows = JSON.parse(readFileSync(`${inDir}/${inFile}`, 'utf8'));
const colSet = new Set();
const flatRows = new Array(rows.length);

for (let i = 0; i < rows.length; i++) {
  const m = new Map();
  flattenRow(rows[i], '', m, colSet);
  flatRows[i] = m;
}

const cols = Array.from(colSet).sort();
const lines = new Array(rows.length + 1);
lines[0] = cols.map(csvEscape).join(',');

for (let i = 0; i < rows.length; i++) {
  const m = flatRows[i];
  const cells = new Array(cols.length);
  for (let c = 0; c < cols.length; c++) {
    cells[c] = m.get(cols[c]) || '';
  }
  lines[i + 1] = cells.join(',');
}

writeFileSync(`${outDir}/${inFile.slice(0, -3)}.out`, lines.join('\n') + '\n', { encoding: 'utf8', mode: 0o644 });
