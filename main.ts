const { readdirSync, readFileSync, writeFileSync } = require('node:fs');

const QUOTE_RE = /[,"\n\r]/;

function esc(s) {
  if (!QUOTE_RE.test(s)) return s;
  if (s.indexOf('"') === -1) return '"' + s + '"';
  return '"' + s.replaceAll('"', '""') + '"';
}

function solve(text) {
  const rows = JSON.parse(text);
  const nRows = rows.length;
  if (nRows === 0) return '\n';

  const colIdMap = Object.create(null);
  const colNames = [];
  let nCols = 0;

  // Path Trie avoids rebuilding dotted paths and rehashing long strings across rows
  const root = { path: '', id: -1, children: Object.create(null) };
  const cellCols = [];
  const cellVals = [];
  const rowStarts = new Int32Array(nRows + 1);

  function ensureId(node) {
    let id = node.id;
    if (id === -1) {
      const p = node.path;
      id = colIdMap[p];
      if (id === undefined) {
        id = nCols++;
        colIdMap[p] = id;
        colNames.push(p);
      }
      node.id = id;
    }
    return id;
  }

  function walk(obj, parent) {
    const ch = parent.children;
    for (const k in obj) {
      let node = ch[k];
      if (node === undefined) {
        node = { path: parent.path === '' ? k : parent.path + '.' + k, id: -1, children: null };
        ch[k] = node;
      }
      const v = obj[k];
      if (v === null) {
        if (node.id === -1) ensureId(node);
      } else if (typeof v === 'object') {
        if (Array.isArray(v)) {
          cellCols.push(node.id !== -1 ? node.id : ensureId(node));
          cellVals.push(esc(JSON.stringify(v)));
        } else {
          if (node.children === null) node.children = Object.create(null);
          walk(v, node);
        }
      } else if (typeof v === 'string') {
        const id = node.id !== -1 ? node.id : ensureId(node);
        if (v.length > 0) {
          cellCols.push(id);
          cellVals.push(esc(v));
        }
      } else {
        cellCols.push(node.id !== -1 ? node.id : ensureId(node));
        cellVals.push('' + v);
      }
    }
  }

  for (let r = 0; r < nRows; r++) {
    rowStarts[r] = cellCols.length;
    walk(rows[r], root);
  }
  rowStarts[nRows] = cellCols.length;

  if (nCols === 0) return '\n'.repeat(nRows + 1);

  // Default JS UTF-16 code-unit sort over unquoted column names
  const order = new Array(nCols);
  for (let c = 0; c < nCols; c++) order[c] = c;
  order.sort((a, b) => (colNames[a] < colNames[b] ? -1 : 1));

  const posOf = new Int32Array(nCols);
  const header = new Array(nCols);
  for (let i = 0; i < nCols; i++) {
    const oldId = order[i];
    posOf[oldId] = i;
    header[i] = esc(colNames[oldId]);
  }

  const lines = new Array(nRows + 1);
  lines[0] = header.join(',');

  // Adaptive emitter: wide sparse rows use precomputed comma runs in O(k log k) instead of O(nCols)
  const emptyRow = ','.repeat(nCols - 1);
  const sparseCutoff = nCols > 48 ? nCols >> 3 : 0;
  let rowBuf = null;
  const spPos = sparseCutoff > 0 ? new Int32Array(sparseCutoff) : null;
  const spVal = sparseCutoff > 0 ? new Array(sparseCutoff) : null;

  for (let r = 0; r < nRows; r++) {
    const s = rowStarts[r];
    const e = rowStarts[r + 1];
    const cnt = e - s;
    if (cnt === 0) {
      lines[r + 1] = emptyRow;
    } else if (cnt <= sparseCutoff) {
      for (let j = 0; j < cnt; j++) {
        const p = posOf[cellCols[s + j]];
        const v = cellVals[s + j];
        let q = j - 1;
        while (q >= 0 && spPos[q] > p) {
          spPos[q + 1] = spPos[q];
          spVal[q + 1] = spVal[q];
          q--;
        }
        spPos[q + 1] = p;
        spVal[q + 1] = v;
      }
      let line = emptyRow.slice(0, spPos[0]) + spVal[0];
      let prev = spPos[0];
      for (let j = 1; j < cnt; j++) {
        const p = spPos[j];
        line += emptyRow.slice(0, p - prev) + spVal[j];
        prev = p;
      }
      if (prev < nCols - 1) line += emptyRow.slice(0, nCols - 1 - prev);
      lines[r + 1] = line;
    } else {
      if (rowBuf === null) rowBuf = new Array(nCols).fill('');
      for (let k = s; k < e; k++) rowBuf[posOf[cellCols[k]]] = cellVals[k];
      lines[r + 1] = rowBuf.join(',');
      for (let k = s; k < e; k++) rowBuf[posOf[cellCols[k]]] = '';
    }
  }

  return lines.join('\n') + '\n';
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inFile = readdirSync(inDir).find((f) => f.endsWith('.in'));
if (!inFile) throw new Error(`No .in file in ${inDir}`);

writeFileSync(`${outDir}/${inFile.slice(0, -3)}.out`, solve(readFileSync(`${inDir}/${inFile}`, 'utf8')), {
  encoding: 'utf8',
  mode: 0o644,
});
