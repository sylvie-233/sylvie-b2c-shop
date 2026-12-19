'use client';

import { useMemo } from 'react';

export interface MockQrPlaceholderProps {
  /** 用于生成稳定图案的种子（通常传入支付单号） */
  seed: string;
  className?: string;
}

const GRID = 21;

function createRandom(seed: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return () => {
    hash ^= hash >>> 15;
    hash = Math.imul(hash, 2246822507);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 3266489909);
    hash ^= hash >>> 16;
    return (hash >>> 0) / 4294967296;
  };
}

function isFinderRegion(row: number, col: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= GRID - 7;
  const inBottomLeft = row >= GRID - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isFinderDark(row: number, col: number): boolean {
  let localRow = row;
  let localCol = col;
  if (row < 7 && col >= GRID - 7) {
    localCol = col - (GRID - 7);
  } else if (row >= GRID - 7 && col < 7) {
    localRow = row - (GRID - 7);
  }
  const border = localRow === 0 || localRow === 6 || localCol === 0 || localCol === 6;
  const center = localRow >= 2 && localRow <= 4 && localCol >= 2 && localCol <= 4;
  return border || center;
}

function buildCells(seed: string): boolean[] {
  const random = createRandom(seed || 'sylvie-mock');
  const cells: boolean[] = [];
  for (let row = 0; row < GRID; row += 1) {
    for (let col = 0; col < GRID; col += 1) {
      if (isFinderRegion(row, col)) {
        cells.push(isFinderDark(row, col));
      } else {
        cells.push(random() > 0.52);
      }
    }
  }
  return cells;
}

/** 开发环境模拟收银台二维码占位（非真实二维码，仅用于展示布局与视觉占位）。 */
export function MockQrPlaceholder({ seed, className }: MockQrPlaceholderProps) {
  const cells = useMemo(() => buildCells(seed), [seed]);

  return (
    <div
      className={
        className ??
        'inline-flex items-center justify-center rounded-2xl border border-ink-200 bg-white p-3 shadow-xs'
      }
    >
      <svg
        viewBox={`0 0 ${GRID} ${GRID}`}
        className="h-40 w-40"
        role="img"
        aria-label="模拟支付二维码占位（开发环境）"
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={GRID} height={GRID} fill="#ffffff" />
        {cells.map((dark, index) => {
          if (!dark) return null;
          const row = Math.floor(index / GRID);
          const col = index % GRID;
          return <rect key={index} x={col} y={row} width={1} height={1} fill="#1c1917" />;
        })}
      </svg>
    </div>
  );
}

export default MockQrPlaceholder;
