import { useState } from 'react';
import type { FunnelRow } from '../lib/stats';
import { pct } from '../lib/stats';
import { Card, SegmentedControl } from '../components/ui';

/**
 * One series (applications reaching each stage) → one color. Bar length already
 * encodes the value, so shading the bars by size would burn the color channel
 * on information the chart shows twice.
 */
export function Funnel({ rows }: { rows: FunnelRow[] }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <Card
      title="Pipeline funnel"
      subtitle="Applications that ever reached each stage"
      action={
        <SegmentedControl
          ariaLabel="Funnel view"
          value={view}
          onChange={setView}
          options={[
            { value: 'chart', label: 'Chart' },
            { value: 'table', label: 'Table' },
          ]}
        />
      }
    >
      {view === 'chart' ? (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row) => (
            <li key={row.stage} className="group grid grid-cols-[88px_1fr] items-center gap-3">
              <span className="truncate text-xs text-ink-2" title={row.label}>
                {row.label}
              </span>
              <div className="flex items-center gap-3">
                <div className="h-5 flex-1 rounded-r-[4px] bg-surface-2">
                  <div
                    className="h-full rounded-r-[4px] transition-[width] duration-500 ease-out"
                    style={{
                      width: `${Math.max(row.count === 0 ? 0 : 1.5, (row.count / max) * 100)}%`,
                      background: 'var(--series-1)',
                    }}
                  />
                </div>
                <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                  {row.count}
                </span>
                <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted">
                  {row.fromPrev === null ? `${pct(row.ofTotal)} of total` : `${pct(row.fromPrev)} from prev`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 pr-4 font-medium">Stage</th>
                <th className="py-2 pr-4 text-right font-medium">Reached</th>
                <th className="py-2 pr-4 text-right font-medium">Of total</th>
                <th className="py-2 text-right font-medium">From previous</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.stage} className="border-b border-line last:border-0">
                  <td className="py-2 pr-4 text-ink-2">{r.label}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink">{r.count}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{pct(r.ofTotal)}</td>
                  <td className="py-2 text-right tabular-nums text-ink-2">
                    {r.fromPrev === null ? '—' : pct(r.fromPrev)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
