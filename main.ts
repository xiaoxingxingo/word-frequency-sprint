const { readdirSync, readFileSync, writeFileSync } = require('node:fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Open-addressing hash table over the raw bytes: no per-word string
// allocation. One Int32Array, stride 3 per slot:
//   [start+1 (0 = empty), len | count<<12, hash]
// A slot matches only when hash, length and every byte match, so
// hash-colliding distinct words are never merged.
let cap = 16384;
while (cap * 12 < n) cap *= 2;
let mask = cap - 1;
let used = 0;
let t = new Int32Array(cap * 3);

let i = 0;
while (i < n) {
  while (i < n && buf[i] < 97) i++; // skip whitespace (all bytes < 'a')
  if (i >= n) break;
  const s = i;
  let h = 0;
  while (i < n) {
    const c = buf[i];
    if (c < 97) break;
    h = (h * 33) ^ c;
    i++;
  }
  const len = i - s;
  let j = h & mask;
  for (;;) {
    const b = j * 3;
    const st = t[b];
    if (!st) {
      t[b] = s + 1;
      t[b + 1] = len | 4096; // count = 1
      t[b + 2] = h;
      if (++used * 4 > cap * 3) {
        const o = t;
        const ocap = cap;
        cap *= 2;
        mask = cap - 1;
        t = new Int32Array(cap * 3);
        for (let q = 0; q < ocap; q++) {
          const ost = o[q * 3];
          if (!ost) continue;
          let jj = o[q * 3 + 2] & mask;
          while (t[jj * 3]) jj = (jj + 1) & mask;
          t[jj * 3] = ost;
          t[jj * 3 + 1] = o[q * 3 + 1];
          t[jj * 3 + 2] = o[q * 3 + 2];
        }
      }
      break;
    }
    if (t[b + 2] === h && (t[b + 1] & 4095) === len) {
      let eq = true;
      for (let k = 0; k < len; k++) {
        if (buf[st - 1 + k] !== buf[s + k]) { eq = false; break; }
      }
      if (eq) { t[b + 1] += 4096; break; }
    }
    j = (j + 1) & mask;
  }
}

// Keep the best ten: count descending, then word ascending.
const best = [];
for (let b = 0; b < cap * 3; b += 3) {
  const st = t[b];
  if (!st) continue;
  const c = t[b + 1] >>> 12;
  if (best.length === 10 && c < best[9][1]) continue;
  const w = buf.toString('latin1', st - 1, st - 1 + (t[b + 1] & 4095));
  if (best.length === 10 && c === best[9][1] && w > best[9][0]) continue;
  let k = best.length;
  while (k > 0 && (best[k - 1][1] < c || (best[k - 1][1] === c && best[k - 1][0] > w))) k--;
  best.splice(k, 0, [w, c]);
  if (best.length > 10) best.length = 10;
}
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out',
  best.map(([w, c]) => w + ' ' + c).join('\n') + (best.length ? '\n' : ''));
