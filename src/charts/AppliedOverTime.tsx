import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeekPoint } from '../lib/stats';
import type { Tokens } from '../lib/theme';
import { Card, SegmentedControl } from '../components/ui';

type View = 'weekly' | 'cumulative' | 'table';

function ChartTooltip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { value?: number }[];
  label?: string;
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 text-xs shadow-lg">
      <p className="text-muted">Week of {label}</p>
      <p className="mt-0.5 font-semibold text-ink">
        {payload[0].value} {unit}
      </p>
    </div>
  );
}

export function AppliedOverTime({ data, tokens }: { data: WeekPoint[]; tokens: Tokens }) {
  const [view, setView] = useState<View>('weekly');

  const axis = {
    stroke: tokens.axis,
    tick: { fill: tokens.muted, fontSize: 11 },
    tickLine: false,
  };

  return (
    <Card
      title="Applications sent"
      subtitle={view === 'cumulative' ? 'Running total by week' : 'Submitted per week'}
      action={
        <SegmentedControl
          ariaLabel="Time chart view"
          value={view}
          onChange={setView}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'cumulative', label: 'Total' },
            { value: 'table', label: 'Table' },
          ]}
        />
      }
    >
      {data.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">
          No submitted applications in this range yet.
        </p>
      ) : view === 'table' ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface">
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 pr-4 font-medium">Week of</th>
                <th className="py-2 pr-4 text-right font-medium">Sent</th>
                <th className="py-2 text-right font-medium">Running total</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.week} className="border-b border-line last:border-0">
                  <td className="py-2 pr-4 text-ink-2">{d.label}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-ink">{d.applied}</td>
                  <td className="py-2 text-right tabular-nums text-ink-2">{d.cumulative}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            {view === 'weekly' ? (
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke={tokens.grid} vertical={false} />
                <XAxis dataKey="label" {...axis} minTickGap={18} />
                <YAxis allowDecimals={false} {...axis} axisLine={false} width={44} />
                <Tooltip
                  cursor={{ fill: tokens.grid, opacity: 0.5 }}
                  content={<ChartTooltip unit="applications" />}
                />
                <Bar
                  dataKey="applied"
                  fill={tokens['series-1']}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="jt-cumulative" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={tokens['series-1']} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={tokens['series-1']} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={tokens.grid} vertical={false} />
                <XAxis dataKey="label" {...axis} minTickGap={18} />
                <YAxis allowDecimals={false} {...axis} axisLine={false} width={44} />
                <Tooltip
                  cursor={{ stroke: tokens.axis, strokeWidth: 1 }}
                  content={<ChartTooltip unit="total" />}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  stroke={tokens['series-1']}
                  strokeWidth={2}
                  fill="url(#jt-cumulative)"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: tokens.surface }}
                  isAnimationActive={false}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
