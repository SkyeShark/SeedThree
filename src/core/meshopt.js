// Lists of numbers packed for a .glb, as the glTF extension EXT_meshopt_compression has them, for the web pack (web-glb.js): a third to a
// half of their size, and unpacked faster than they load. three.js brings the reader (meshopt_decoder.module.js), but no writer; this is
// one, by the extension's description of the two streams it uses: vertex attributes (version 0) and triangles (version 1).
//
// Both live by what is alike from one item to the next: write vertices in the order in which the triangles first ask for them.

/**
 * `count` items of `stride` bytes (a multiple of 4, at most 256): each byte as its difference from the same byte of the item before, sixteen
 * items at a time in as few bits as they need.
 */
export function packAttributes(bytes, count, stride) {
  if (stride % 4 || stride > 256 || bytes.length !== count * stride) throw new Error(`packAttributes: ${count} items of ${stride} bytes in ${bytes.length}`);
  const out = [0xa0], block = Math.min(256, Math.floor(8192 / stride) & ~15), column = new Uint8Array(256), before = Uint8Array.from(bytes.subarray(0, stride));
  for (let from = 0; from < count; from += block) {
    const n = Math.min(block, count - from), groups = Math.ceil(n / 16);
    for (let k = 0; k < stride; k++) {
      column.fill(0);
      for (let i = 0, p = before[k]; i < n; i++) { const v = bytes[(from + i) * stride + k], d = (v - p) & 255; column[i] = d < 128 ? d << 1 : ((255 - d) << 1) | 1; p = v; }
      const head = out.length; for (let i = 0; i < groups; i += 4) out.push(0);
      for (let g = 0; g < groups; g++) {
        const at = g * 16; let most = 0, over2 = 0, over4 = 0; for (let i = at; i < at + 16; i++) { most |= column[i]; if (column[i] >= 3) over2++; if (column[i] >= 15) over4++; }
        const kind = !most ? 0 : 4 + over2 < Math.min(8 + over4, 16) ? 1 : 8 + over4 < 16 ? 2 : 3; // none, 2, 4 or 8 bits each
        out[head + (g >> 2)] |= kind << ((g & 3) * 2);
        if (kind === 3) for (let i = 0; i < 16; i++) out.push(column[at + i]);
        else if (kind) { // what does not fit stands behind them, its place marked by the highest number
          const bits = kind * 2, last = (1 << bits) - 1;
          for (let i = 0; i < 16; i += 8 / bits) { let b = 0; for (let j = 0; j < 8 / bits; j++) b = (b << bits) | Math.min(last, column[at + i + j]); out.push(b); }
          for (let i = 0; i < 16; i++) if (column[at + i] >= last) out.push(column[at + i]);
        }
      }
    }
    before.set(bytes.subarray((from + n - 1) * stride, (from + n) * stride));
  }
  for (let i = stride; i < 32; i++) out.push(0);
  for (let k = 0; k < stride; k++) out.push(bytes[k] ?? 0);
  return Uint8Array.from(out);
}

const TABLE = [0x00, 0x76, 0x87, 0x56, 0x67, 0x78, 0xa9, 0x86, 0x65, 0x89, 0x68, 0x98, 0x01, 0x69, 0, 0]; // pairs of places that come often

/** A list of triangles: each by an edge it shares with one of the last ones and a vertex seen lately, or the next new one. (A triangle may come back turned about itself, never turned over.) */
export function packTriangles(indices) {
  const code = [0xe1], data = [], edges = new Int32Array(32).fill(-1), seen = new Int32Array(16).fill(-1); let edgeAt = 0, seenAt = 0, next = 0, last = 0;
  const edge = (a, b) => { edges[edgeAt * 2] = a; edges[edgeAt * 2 + 1] = b; edgeAt = (edgeAt + 1) & 15; }, see = (v) => { seen[seenAt] = v; seenAt = (seenAt + 1) & 15; };
  const lately = (v) => { for (let i = 0; i < 16; i++) if (seen[(seenAt - 1 - i) & 15] === v) return i; return -1; };
  const free = (v) => { const d = (v - last) | 0; let z = ((d << 1) ^ (d >> 31)) >>> 0; do { data.push((z & 127) | (z > 127 ? 128 : 0)); z >>>= 7; } while (z); last = v; };
  for (let t = 0; t < indices.length; t += 3) {
    let [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]], shared = -1;
    for (let i = 0; i < 15 && shared < 0; i++) { const e = (edgeAt - 1 - i) & 15, p = edges[e * 2], q = edges[e * 2 + 1]; if (p === a && q === b) shared = i; else if (p === b && q === c) { shared = i; [a, b, c] = [b, c, a]; } else if (p === c && q === a) { shared = i; [a, b, c] = [c, a, b]; } }
    if (shared >= 0) {
      const old = lately(c); let how = old >= 1 && old < 13 ? old : c === next ? (next++, 0) : 15;
      if (how === 15) { if (c + 1 === last) { how = 13; last = c; } else if (c === last + 1) { how = 14; last = c; } }
      code.push((shared << 4) | how);
      if (how === 15) free(c);
      if (how === 0 || how >= 13) see(c);
      edge(c, b); edge(a, c);
      continue;
    }
    if (b === next) [a, b, c] = [b, c, a]; else if (c === next) [a, b, c] = [c, a, b];
    const anew = a === 0 && b === 1 && c === 2 && next > 0; if (anew) { next = 0; seen.fill(-1); } // (another list begins)
    const oldB = lately(b), oldC = lately(c), A = a === next ? (next++, 0) : 15, B = oldB >= 0 && oldB < 14 ? oldB + 1 : b === next ? (next++, 0) : 15, C = oldC >= 0 && oldC < 14 ? oldC + 1 : c === next ? (next++, 0) : 15;
    const both = (B << 4) | C, known = TABLE.indexOf(both);
    if (A === 0 && known >= 0 && known < 14 && !anew) code.push(0xf0 | known); else { code.push(0xf0 | 14 | A); data.push(both); }
    if (A === 15) free(a); if (B === 15) free(b); if (C === 15) free(c);
    see(a); if (B === 0 || B === 15) see(b); if (C === 0 || C === 15) see(c);
    edge(b, a); edge(c, b); edge(a, c);
  }
  return Uint8Array.from([...code, ...data, ...TABLE]);
}
