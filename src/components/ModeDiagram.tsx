import { toHex } from '../crypto';
import type { Diagram, DiagramNode } from '../lib/diagrams';
import { byteColor } from './BlockGlyph';

interface Props {
  diagram: Diagram;
  step: number;
  /** CSS colour of the mode, used for live wires and active nodes. */
  color: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const WIDTH = 360;
const DEFAULT_BLOCK = 52;
// Theme colours, so the diagram follows light and dark mode.
const IDLE = 'var(--color-line)';
const DONE = 'var(--color-ink)';
const SURFACE = 'var(--color-surface)';
const MUTED = 'var(--color-muted)';

/**
 * Draws a mode's circuit. Everything is visible from the start as a faint
 * skeleton; with each step the wires carrying data light up and the nodes
 * they reach fill in with their real bytes.
 */
export function ModeDiagram({ diagram, step, color, selectedId, onSelect }: Props) {
  const selected = diagram.nodes.find(node => node.id === selectedId && node.value && node.step <= step);

  return (
    <div>
      <svg
        viewBox={`0 0 ${WIDTH} ${diagram.height}`}
        className="w-full max-w-xl"
        role="img"
        aria-label="Circuit diagram of the selected mode"
      >
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0L8 4L0 8z" fill="context-stroke" />
          </marker>
        </defs>

        {/* One key feeds every AES box. */}
        <path d={`M8 ${diagram.keyRailY}H${WIDTH - 40}`} stroke={IDLE} strokeWidth="1" strokeDasharray="2 3" />
        <text x="8" y={diagram.keyRailY - 5} fontSize="9" fill={MUTED}>
          key
        </text>

        {diagram.wires.map(wire => {
          const live = wire.step === step;
          const reached = wire.step <= step;
          return (
            <path
              key={wire.path}
              d={wire.path}
              fill="none"
              stroke={live ? color : reached ? DONE : IDLE}
              strokeWidth={live ? 2.5 : 1.5}
              markerEnd="url(#arrow)"
              className={live ? 'wire-flow' : undefined}
            />
          );
        })}

        {diagram.nodes.map(node => (
          <Node
            key={node.id}
            node={node}
            reached={node.step <= step}
            live={node.step === step}
            selected={node.id === selected?.id}
            color={color}
            onSelect={() => onSelect(node.id)}
          />
        ))}
      </svg>

      <p className="mt-2 min-h-10 font-mono text-xs leading-5 break-all text-muted" aria-live="polite">
        {selected ? (
          <>
            <span className="font-sans font-medium text-ink">{selected.label}:</span> {toHex(selected.value!)}
          </>
        ) : (
          <span className="font-sans">Tap any block to read its 16 bytes.</span>
        )}
      </p>
    </div>
  );
}

interface NodeProps {
  node: DiagramNode;
  reached: boolean;
  live: boolean;
  selected: boolean;
  color: string;
  onSelect: () => void;
}

function Node({ node, reached, live, selected, color, onSelect }: NodeProps) {
  const clickable = reached && node.value !== undefined;
  const outline = selected || live ? color : reached ? DONE : IDLE;
  const common = {
    onClick: clickable ? onSelect : undefined,
    style: { cursor: clickable ? 'pointer' : 'default', transition: 'opacity 400ms' }
  };

  if (node.kind === 'aes') {
    return (
      <g {...common}>
        <rect
          x={node.x - 30}
          y={node.y - 15}
          width="60"
          height="30"
          rx="4"
          fill={reached ? color : SURFACE}
          stroke={outline}
          strokeWidth={selected ? 3 : 1.5}
        />
        <text
          x={node.x}
          y={node.y + 4}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill={reached ? SURFACE : MUTED}
        >
          AES
        </text>
      </g>
    );
  }

  if (node.kind === 'xor') {
    return (
      <g {...common}>
        <circle cx={node.x} cy={node.y} r="11" fill={SURFACE} stroke={outline} strokeWidth={selected ? 3 : 1.5} />
        <path
          d={`M${node.x - 6} ${node.y}H${node.x + 6}M${node.x} ${node.y - 6}V${node.y + 6}`}
          stroke={outline}
          strokeWidth="1.5"
        />
      </g>
    );
  }

  const size = node.size ?? DEFAULT_BLOCK;
  const cell = size / 4;
  const left = node.x - size / 2;
  const top = node.y - size / 2;
  return (
    <g {...common}>
      <text
        x={node.x}
        y={node.labelBelow ? top + size + 13 : top - 5}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="500"
        fill={reached ? DONE : MUTED}
      >
        {node.label}
      </text>
      <g opacity={reached ? 1 : 0} style={{ transition: 'opacity 400ms' }}>
        {Array.from(node.value ?? [], (byte, index) => (
          <rect
            key={index}
            x={left + (index % 4) * cell}
            y={top + Math.floor(index / 4) * cell}
            width={cell}
            height={cell}
            fill={byteColor(byte)}
            stroke={IDLE}
            strokeWidth="0.5"
          />
        ))}
      </g>
      <rect
        x={left}
        y={top}
        width={size}
        height={size}
        rx="2"
        fill="none"
        stroke={outline}
        strokeWidth={selected ? 3 : 1.5}
      />
    </g>
  );
}
