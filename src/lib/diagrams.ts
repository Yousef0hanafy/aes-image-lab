import type { AesMode, BlockTrace } from '../crypto';

/**
 * The circuit drawn on the "How it works" screen, as plain data.
 * Each mode has a builder that places nodes and wires on a 360-wide canvas
 * and says in which step each one comes alive. `ModeDiagram` only draws.
 */

export interface DiagramNode {
  id: string;
  kind: 'block' | 'xor' | 'aes';
  x: number;
  y: number;
  /** Side length of a block square. */
  size?: number;
  /** Shown next to a block, and in the detail line when the node is selected. */
  label: string;
  /** Put the label under the block (for blocks with a wire arriving from above). */
  labelBelow?: boolean;
  /** The real bytes at this point of the circuit, if any. */
  value?: Uint8Array;
  /** The step in which this node receives its value. */
  step: number;
}

export interface DiagramWire {
  /** SVG path. */
  path: string;
  /** The step in which data flows through this wire. */
  step: number;
}

export interface Diagram {
  height: number;
  nodes: DiagramNode[];
  wires: DiagramWire[];
  /** One sentence per step. */
  steps: string[];
  /** y of the horizontal "same key" rail through the AES boxes. */
  keyRailY: number;
}

const COLUMNS = [70, 180, 290];
const BLOCK = 52;
const HALF = BLOCK / 2;
const SMALL = 30;
const XOR_RADIUS = 11;
const AES_HALF_HEIGHT = 15;

const vertical = (x: number, fromY: number, toY: number) => `M${x} ${fromY}V${toY}`;
const horizontal = (fromX: number, toX: number, y: number) => `M${fromX} ${y}H${toX}`;

export function buildDiagram(mode: AesMode, trace: BlockTrace[]): Diagram {
  return { ECB: buildEcb, CBC: buildCbc, CTR: buildCtr }[mode](trace);
}

/** ECB: three independent lanes. Plaintext → AES → ciphertext. */
function buildEcb(trace: BlockTrace[]): Diagram {
  const rows = { plain: 50, aes: 150, cipher: 250 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    nodes.push(
      { id: `p${n}`, kind: 'block', x, y: rows.plain, label: `Plaintext ${n}`, value: block.plaintext, step: 0 },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: 'AES-256', step: 1 },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 2
      }
    );
    wires.push(
      { path: vertical(x, rows.plain + HALF, rows.aes - AES_HALF_HEIGHT), step: 1 },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.cipher - HALF), step: 2 }
    );
  });

  return {
    height: 310,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'The picture is cut into 16-byte blocks. These are its first three.',
      'Every block enters AES separately, all with the same key. No block knows about the others.',
      'Each lane produces its ciphertext. The same block in always gives the same block out.'
    ]
  };
}

/** CBC: each block is XORed with the previous ciphertext (the IV for block 1) before AES. */
function buildCbc(trace: BlockTrace[]): Diagram {
  const rows = { plain: 50, xor: 125, aes: 185, cipher: 270 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];
  const ivX = 22;

  nodes.push({
    id: 'iv',
    kind: 'block',
    x: ivX,
    y: rows.xor,
    size: SMALL,
    label: 'IV',
    value: trace[0].chainInput,
    step: 1
  });
  wires.push({ path: horizontal(ivX + SMALL / 2, COLUMNS[0] - XOR_RADIUS, rows.xor), step: 1 });

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    // Block n is mixed in step 2n-1 and encrypted in step 2n... except that
    // blocks 2 and 3 do both in one step to keep the walkthrough short.
    const mixStep = index === 0 ? 1 : index + 2;
    const encryptStep = index === 0 ? 2 : index + 2;

    nodes.push(
      { id: `p${n}`, kind: 'block', x, y: rows.plain, label: `Plaintext ${n}`, value: block.plaintext, step: 0 },
      { id: `xor${n}`, kind: 'xor', x, y: rows.xor, label: `After XOR ${n}`, value: block.aesInput, step: mixStep },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: 'AES-256', step: encryptStep },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: encryptStep
      }
    );
    wires.push(
      { path: vertical(x, rows.plain + HALF, rows.xor - XOR_RADIUS), step: mixStep },
      { path: vertical(x, rows.xor + XOR_RADIUS, rows.aes - AES_HALF_HEIGHT), step: encryptStep },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.cipher - HALF), step: encryptStep }
    );

    // The chain: this ciphertext travels up and across to the next block's XOR.
    const nextX = COLUMNS[index + 1];
    if (nextX) {
      const turnX = x + HALF + 29;
      wires.push({ path: `M${x + HALF} ${rows.cipher}H${turnX}V${rows.xor}H${nextX - XOR_RADIUS}`, step: index + 3 });
    }
  });

  return {
    height: 330,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'The picture is cut into 16-byte blocks. These are its first three.',
      'Block 1 is XORed with the IV: 16 random bytes chosen fresh for this encryption.',
      'AES encrypts the mixed block. That gives ciphertext 1.',
      'Ciphertext 1 travels to block 2 and is XORed in before AES. This link is the chain.',
      'Ciphertext 2 does the same for block 3. Every block now depends on all the blocks before it.'
    ]
  };
}

/** CTR: AES encrypts a counter into keystream; the picture only meets it at the XOR. */
function buildCtr(trace: BlockTrace[]): Diagram {
  const rows = { counter: 50, aes: 135, xor: 200, cipher: 275 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    const plainX = x - 44;
    nodes.push(
      { id: `ctr${n}`, kind: 'block', x, y: rows.counter, label: `Counter ${n}`, value: block.counter, step: 0 },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: `Keystream ${n}`, value: block.aesOutput, step: 1 },
      {
        id: `p${n}`,
        kind: 'block',
        x: plainX,
        y: rows.xor,
        size: SMALL,
        label: `P${n}`,
        value: block.plaintext,
        step: 2
      },
      {
        id: `xor${n}`,
        kind: 'xor',
        x,
        y: rows.xor,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 2
      },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 3
      }
    );
    wires.push(
      { path: vertical(x, rows.counter + HALF, rows.aes - AES_HALF_HEIGHT), step: 1 },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.xor - XOR_RADIUS), step: 2 },
      { path: horizontal(plainX + SMALL / 2, x - XOR_RADIUS, rows.xor), step: 2 },
      { path: vertical(x, rows.xor + XOR_RADIUS, rows.cipher - HALF), step: 3 }
    );
  });

  return {
    height: 335,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'CTR starts from a random 16-byte counter and adds one for each block. Look at the last byte of each.',
      'AES encrypts the counters, not the picture. The output is a keystream of random-looking bytes. Tap an AES box to see it.',
      'Now the picture comes in from the side. Each plaintext block (P) is XORed with its keystream block.',
      'The XOR result is the ciphertext. No padding is needed, and the same operation decrypts.'
    ]
  };
}
