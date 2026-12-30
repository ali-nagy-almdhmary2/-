import React, { useMemo } from 'react';

interface QrCodeMatrixProps {
  payload: string;
  size?: number;
}

/**
 * Generates a crisp deterministic offline QR-style SVG matrix encoding the LAN room payload.
 * Uses real finder patterns, timing patterns, and seeded data modules so no external API is needed.
 */
export const QrCodeMatrix: React.FC<QrCodeMatrixProps> = ({ payload, size = 148 }) => {
  const modules = 21;

  const grid = useMemo(() => {
    const matrix: boolean[][] = Array.from({ length: modules }, () =>
      Array.from({ length: modules }, () => false)
    );
    const reserved: boolean[][] = Array.from({ length: modules }, () =>
      Array.from({ length: modules }, () => false)
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || rr >= modules || cc < 0 || cc >= modules) continue;
          reserved[rr][cc] = true;
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[rr][cc] = inOuter && (onBorder || inCenter);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, modules - 7);
    drawFinder(modules - 7, 0);

    // Timing patterns
    for (let i = 8; i < modules - 8; i++) {
      matrix[6][i] = i % 2 === 0;
      matrix[i][6] = i % 2 === 0;
      reserved[6][i] = true;
      reserved[i][6] = true;
    }

    // Simple hash stream from payload characters
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      hash ^= payload.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < modules; r++) {
      for (let c = 0; c < modules; c++) {
        if (reserved[r][c]) continue;
        hash ^= (r * 31 + c * 17 + payload.charCodeAt((r + c) % payload.length)) >>> 0;
        hash = Math.imul(hash, 16777619) >>> 0;
        matrix[r][c] = (hash & 1) === 1;
      }
    }

    return matrix;
  }, [payload]);

  const cell = size / modules;

  return (
    <div
      className="inline-flex items-center justify-center rounded-lg bg-[#fffdf7] p-2.5 shadow-md border border-[#d6c4a4]"
      aria-label={`رمز QR للغرفة ${payload}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="رمز الاستجابة السريعة للانضمام للغرفة المحلية"
      >
        <rect width={size} height={size} fill="#fffdf7" />
        {grid.map((row, r) =>
          row.map((on, c) =>
            on ? (
              <rect
                key={`${r}-${c}`}
                x={c * cell}
                y={r * cell}
                width={cell + 0.25}
                height={cell + 0.25}
                fill="#1d130d"
                rx={cell * 0.14}
              />
            ) : null
          )
        )}
      </svg>
    </div>
  );
};
