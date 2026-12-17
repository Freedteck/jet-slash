/**
 * Self-contained, zero-dependency, 100% offline ISO/IEC 18004 QR Code Matrix Generator
 * supporting Byte Mode (UTF-8), ECC Level L, Versions 2..8 (up to 192 bytes, including
 * multi-block Reed-Solomon interleaving and Golay (18,6) version info blocks).
 */

interface VersionSpec {
  version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  size: number;
  dataCodewords: number;
  eccPerBlock: number;
  blocks: 1 | 2;
  alignCoords: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 2, size: 25, dataCodewords: 34, eccPerBlock: 10, blocks: 1, alignCoords: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, eccPerBlock: 15, blocks: 1, alignCoords: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, eccPerBlock: 20, blocks: 1, alignCoords: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, eccPerBlock: 26, blocks: 1, alignCoords: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, eccPerBlock: 18, blocks: 2, alignCoords: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, eccPerBlock: 20, blocks: 2, alignCoords: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 194, eccPerBlock: 24, blocks: 2, alignCoords: [6, 24, 42] },
  { version: 9, size: 53, dataCodewords: 232, eccPerBlock: 30, blocks: 2, alignCoords: [6, 26, 46] },
];

// Precompute GF(256) log/antilog tables modulo 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function buildGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, root);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomonRemainder(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = buildGeneratorPoly(eccLen);
  const rem = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i]! ^ rem[0]!;
    rem.copyWithin(0, 1);
    rem[eccLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccLen; j += 1) {
        rem[j]! ^= gfMul(gen[j + 1]!, factor);
      }
    }
  }
  return rem;
}

function encodeFormatBitsEccL(maskPattern: number): number {
  // ECC Level L indicator = 01
  const data = (0b01 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= 0b10100110111 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function encodeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

const MAX_UTF8_BYTES = VERSION_SPECS[VERSION_SPECS.length - 1]!.dataCodewords - 2; // 230 bytes

export function encodeQrMatrix(text: string): QrMatrix {
  const utf8 = new TextEncoder().encode(text).slice(0, MAX_UTF8_BYTES);
  const spec =
    VERSION_SPECS.find((s) => utf8.length + 2 <= s.dataCodewords) ??
    VERSION_SPECS[VERSION_SPECS.length - 1]!;

  const payload = utf8.slice(0, spec.dataCodewords - 2);

  // Build bit buffer: Mode 0100 (Byte), 8-bit length, payload bytes, terminator, pad bytes
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i]!, 8);
  }

  const capacityBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i * 8 + b]!;
    }
    dataBytes[i] = byte;
  }

  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataCodewords; i += 1, p += 1) {
    dataBytes[i] = padBytes[p % 2]!;
  }

  const totalEccCodewords = spec.eccPerBlock * spec.blocks;
  const fullCodewords = new Uint8Array(spec.dataCodewords + totalEccCodewords);

  if (spec.blocks === 1) {
    const eccBytes = computeReedSolomonRemainder(dataBytes, spec.eccPerBlock);
    fullCodewords.set(dataBytes, 0);
    fullCodewords.set(eccBytes, spec.dataCodewords);
  } else {
    const blockDataLen = spec.dataCodewords / 2;
    const block0 = dataBytes.subarray(0, blockDataLen);
    const block1 = dataBytes.subarray(blockDataLen, spec.dataCodewords);
    const ecc0 = computeReedSolomonRemainder(block0, spec.eccPerBlock);
    const ecc1 = computeReedSolomonRemainder(block1, spec.eccPerBlock);

    let cursor = 0;
    for (let i = 0; i < blockDataLen; i += 1) {
      fullCodewords[cursor++] = block0[i]!;
      fullCodewords[cursor++] = block1[i]!;
    }
    for (let i = 0; i < spec.eccPerBlock; i += 1) {
      fullCodewords[cursor++] = ecc0[i]!;
      fullCodewords[cursor++] = ecc1[i]!;
    }
  }

  const N = spec.size;
  const modules: boolean[][] = Array.from({ length: N }, () => Array<boolean>(N).fill(false));
  const isFunction: boolean[][] = Array.from({ length: N }, () => Array<boolean>(N).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= N || c < 0 || c >= N) return;
    modules[r]![c] = dark;
    isFunction[r]![c] = true;
  };

  // Finder patterns + white separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const rr = topR + dr;
        const cc = leftC + dc;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(rr, cc, inOuter && (onRing || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns grid (skipping any pattern overlapping the 3 finder corners)
  for (const ar of spec.alignCoords) {
    for (const ac of spec.alignCoords) {
      const overlapsFinder =
        (ar <= 8 && ac <= 8) ||
        (ar <= 8 && ac >= N - 8) ||
        (ar >= N - 8 && ac <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Version Information 6x3 & 3x6 blocks (ISO/IEC 18004 Annex D, Versions >= 7)
  if (spec.version >= 7) {
    const verBits = encodeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((verBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + N - 11;
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }

  // Dark module & reserve format info slots
  setFunc(4 * spec.version + 9, 8, true);
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunction[8]![i]) setFunc(8, i, false);
    if (!isFunction[i]![8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunction[8]![N - 1 - i]) setFunc(8, N - 1 - i, false);
    if (!isFunction[N - 1 - i]![8]) setFunc(N - 1 - i, 8, false);
  }

  // Place data + ECC bits in 2-column upward/downward zig-zag
  let bitIdx = 0;
  const totalBits = fullCodewords.length * 8;
  let upward = true;
  for (let rightCol = N - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5; // Skip vertical timing column
    for (let step = 0; step < N; step += 1) {
      const r = upward ? N - 1 - step : step;
      for (let cOffset = 0; cOffset < 2; cOffset += 1) {
        const c = rightCol - cOffset;
        if (!isFunction[r]![c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            const byte = fullCodewords[bitIdx >>> 3]!;
            dark = ((byte >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx += 1;
          }
          modules[r]![c] = dark;
        }
      }
    }
    upward = !upward;
  }

  // Apply mask 0 (clean checkerboard mask) & write exact BCH format bits
  const chosenMask = 0;
  for (let r = 0; r < N; r += 1) {
    for (let c = 0; c < N; c += 1) {
      if (!isFunction[r]![c] && maskCondition(chosenMask, r, c)) {
        modules[r]![c] = !modules[r]![c];
      }
    }
  }

  const fmt = encodeFormatBitsEccL(chosenMask);
  // Top-left format bits
  for (let i = 0; i <= 5; i += 1) modules[8]![i] = ((fmt >>> i) & 1) === 1;
  modules[8]![7] = ((fmt >>> 6) & 1) === 1;
  modules[8]![8] = ((fmt >>> 7) & 1) === 1;
  modules[7]![8] = ((fmt >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i += 1) modules[14 - i]![8] = ((fmt >>> i) & 1) === 1;

  // Top-right & bottom-left mirror format bits
  for (let i = 0; i < 8; i += 1) modules[8]![N - 1 - i] = ((fmt >>> i) & 1) === 1;
  for (let i = 8; i < 15; i += 1) modules[N - 15 + i]![8] = ((fmt >>> i) & 1) === 1;

  return { size: N, modules };
}
