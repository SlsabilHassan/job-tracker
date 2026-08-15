import type { ResumeRow } from '../lib/stats';
import { Card } from '../components/ui';

/**
 * Past a couple of resumes this is really a small table with a rate bar — a
 * grouped bar chart for four measures across N resumes would be unreadable and
 * would blow past the categorical color budget for no gain.
 */
export function ResumePerformance({ rows }: { rows: ResumeRow[] }) {
  if (rows.length === 0) return null;

  return (
    <Card
      title="Resume performance"
      subtitle="Which version actually gets replies"
      className="overflow-hidden"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-4 font-medium">Resume</th>
              <th className="py-2 pr-4 text-right font-medium">Sent</th>
              <th className="py-2 pr-4 text-right font-medium">Replies</th>
              <th className="py-2 pr-4 text-right font-medium">Interviews</th>
              <th className="py-2 pr-4 text-right font-medium">Offers</th>
              <th className="py-2 pl-2 font-medium">Reply rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const rate = r.sent ? r.responded / r.sent : 0;
              return (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="max-w-[220px] truncate py-2.5 pr-4 text-ink" title={r.label}>
                    {r.label}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-ink-2">{r.sent}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-ink-2">{r.responded}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-ink-2">{r.interviews}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-ink-2">{r.offers}</td>
                  <td className="py-2.5 pl-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-r-[4px] bg-surface-2">
                        <div
                          className="h-full rounded-r-[4px]"
                          style={{ width: `${rate * 100}%`, background: 'var(--series-1)' }}
                        />
                      </div>
                      <span className="w-9 text-right text-xs tabular-nums text-muted">
                        {Math.round(rate * 100)}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
