import type { OutcomeRow } from '../lib/stats';
import { Card } from '../components/ui';

/**
 * Where submitted applications currently stand. Colors here are the reserved
 * status palette (they mean good/bad), and every bar carries its own text
 * label, so nothing is encoded by hue alone.
 */
export function Outcomes({ rows, total }: { rows: OutcomeRow[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <Card title="Where they stand" subtitle="Current state of every application you sent">
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">Nothing submitted in this range yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.status}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-xs text-ink-2">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: row.color }}
                  />
                  {row.label}
                </span>
                <span className="text-xs tabular-nums text-muted">
                  <span className="font-semibold text-ink">{row.count}</span>
                  {total > 0 && <> · {Math.round((row.count / total) * 100)}%</>}
                </span>
              </div>
              <div className="h-2 rounded-r-[4px] bg-surface-2">
                <div
                  className="h-full rounded-r-[4px] transition-[width] duration-500 ease-out"
                  style={{ width: `${(row.count / max) * 100}%`, background: row.color }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
