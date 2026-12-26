// A PNG writer for pictures whose colours count where they are transparent.
//
// The usual way to a PNG in a browser goes through a 2D canvas, which keeps its colours
// multiplied by alpha: what lies under a low alpha comes back rounded, under alpha 0 black.
// The exports can't take that. A leaf's transparent rim has to carry the leaf's colour, or
// the mipmaps of whoever reads the file draw it a dark edge (coverage-mips.js fills it); and
// the impostor's normals and heights share a picture with the translucency, which is 0 on all
// bark. PNG itself stores the four channels side by side, so this writes the bytes as they are.
//
// Needs only CompressionStream (browsers, Node, Deno).

const CRC = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  view.setUint32(8 + data.length, ~crc >>> 0);
  return out;
}

// The rows as PNG packs them best: each one as its difference from the pixel to the left or
// from the row above, whichever leaves less. `n`: bytes a pixel.
function filterRows(data, row, height, n) {
  const out = new Uint8Array(height * (row + 1));
  for (let y = 0; y < height; y++) {
    const at = y * row, to = y * (row + 1);
    let left = 0, up = 0;
    for (let x = 0; x < row; x++) {
      const v = data[at + x];
      const l = (v - (x < n ? 0 : data[at + x - n])) & 255, u = (v - (y ? data[at + x - row] : 0)) & 255;
      left += l < 128 ? l : 256 - l;
      up += u < 128 ? u : 256 - u;
    }
    const byUp = up < left;
    out[to] = byUp ? 2 : 1;
    for (let x = 0; x < row; x++) {
      out[to + 1 + x] = data[at + x] - (byUp ? (y ? data[at + x - row] : 0) : (x < n ? 0 : data[at + x - n]));
    }
  }
  return out;
}

/**
 * RGBA8 pixels as a PNG file, every byte kept; a picture that is opaque throughout as plain RGB.
 * @param {{data: Uint8Array|Uint8ClampedArray, width: number, height: number}} image
 * @param {object} [opts]  flipY: the image's last row becomes the file's first
 * @returns {Promise<Uint8Array>}
 */
export async function encodePNG({ data, width, height }, { flipY = false } = {}) {
  let n = 3;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) { n = 4; break; }
  const row = width * n, packed = new Uint8Array(height * row);
  for (let y = 0; y < height; y++) {
    let from = (flipY ? height - 1 - y : y) * width * 4, to = y * row;
    if (n === 4) packed.set(data.subarray(from, from + row), to);
    else for (let x = 0; x < width; x++, from += 4, to += 3) { packed[to] = data[from]; packed[to + 1] = data[from + 1]; packed[to + 2] = data[from + 2]; }
  }
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  head.set([8, n === 4 ? 6 : 2], 8); // 8 bits a channel; RGBA or RGB
  const deflated = new Blob([filterRows(packed, row, height, n)]).stream().pipeThrough(new CompressionStream('deflate'));
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', new Uint8Array(await new Response(deflated).arrayBuffer())), chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
