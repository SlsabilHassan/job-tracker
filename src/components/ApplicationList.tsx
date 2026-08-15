import { useMemo, useState } from 'react';
import type { Application, StoredFile } from '../types';
import { ALL_STATUSES, isTerminal, STATUS_META } from '../lib/stages';
import { anchorDate } from '../lib/stats';
import { Empty, StatusChip } from './ui';
import { IconExternal, IconSearch } from './icons';

type Filter = 'all' | 'active' | 'closed' | string;
type SortKey = 'updated' | 'applied' | 'company';

function fmt(iso?: string) {
  if (!iso) return '—';
  return new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: '2-digit',
  });
}

export function ApplicationList({
  apps,
  files,
  onOpen,
  onNew,
}: {
  apps: Application[];
  files: StoredFile[];
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortKey>('updated');

  const resumeLabel = useMemo(() => new Map(files.map((f) => [f.id, f.label])), [files]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = apps.filter((a) => {
      if (filter === 'active' && isTerminal(a.status)) return false;
      if (filter === 'closed' && !isTerminal(a.status)) return false;
      if (filter !== 'all' && filter !== 'active' && filter !== 'closed' && a.status !== filter)
        return false;
      if (!needle) return true;
      return [a.company, a.role, a.location, a.source, a.notes, a.jd, ...a.tags]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle));
    });
    return filtered.sort((a, b) => {
      if (sort === 'company') return a.company.localeCompare(b.company);
      if (sort === 'applied') return (anchorDate(b) ?? '').localeCompare(anchorDate(a) ?? '');
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [apps, q, filter, sort]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-lg font-semibold text-ink">
          Applications
          <span className="ml-2 text-sm font-normal text-muted">{rows.length}</span>
        </h1>
        <div className="relative">
          <IconSearch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            className="field w-56 py-1.5 pl-9 text-sm"
            placeholder="Search company, role, JD…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search applications"
          />
        </div>
        <select
          className="field w-auto py-1.5 text-sm"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Open only</option>
          <option value="closed">Closed only</option>
          <optgroup label="Specific">
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </optgroup>
        </select>
        <select
          className="field w-auto py-1.5 text-sm"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sort"
        >
          <option value="updated">Recently updated</option>
          <option value="applied">Date applied</option>
          <option value="company">Company A–Z</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <Empty
          title={apps.length === 0 ? 'No applications yet' : 'Nothing matches'}
          body={
            apps.length === 0
              ? 'Add the first one — paste the job link and the JD, attach the resume you sent, and the charts start filling in.'
              : 'Try a different search or clear the status filter.'
          }
          action={
            apps.length === 0 ? (
              <button className="btn-primary" onClick={onNew}>
                Add application
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2.5 pr-4 pl-5 font-medium">Company</th>
                <th className="py-2.5 pr-4 font-medium">Role</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Applied</th>
                <th className="py-2.5 pr-4 font-medium">Resume</th>
                <th className="py-2.5 pr-4 font-medium">Source</th>
                <th className="w-10 py-2.5 pr-5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => onOpen(a.id)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpen(a.id);
                    }
                  }}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-surface-2 focus:bg-surface-2 focus:outline-none"
                >
                  <td className="py-3 pr-4 pl-5 font-medium text-ink">{a.company || 'Untitled'}</td>
                  <td className="max-w-[240px] truncate py-3 pr-4 text-ink-2" title={a.role}>
                    {a.role || '—'}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusChip status={a.status} size="sm" />
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap tabular-nums text-ink-2">
                    {fmt(a.appliedAt)}
                  </td>
                  <td className="max-w-[160px] truncate py-3 pr-4 text-ink-2">
                    {a.resumeId ? (resumeLabel.get(a.resumeId) ?? '—') : '—'}
                  </td>
                  <td className="py-3 pr-4 text-ink-2">{a.source || '—'}</td>
                  <td className="py-3 pr-5 text-right">
                    {a.link && (
                      <a
                        href={a.link}
                        target="_blank"
                        rel="noreferrer noopener"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex text-muted hover:text-ink"
                        aria-label={`Open job posting for ${a.company}`}
                      >
                        <IconExternal className="size-4" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
