import { useState } from 'react';
import type { Application, Status } from '../types';
import { PIPELINE } from '../types';
import { isTerminal, STATUS_META } from '../lib/stages';
import { setStatus } from '../data';

type ColumnId = Status | 'closed';

const COLUMNS: { id: ColumnId; label: string; dot: string }[] = [
  ...PIPELINE.map((s) => ({ id: s as ColumnId, label: STATUS_META[s].label, dot: STATUS_META[s].dot })),
  { id: 'closed', label: 'Closed', dot: 'var(--critical)' },
];

function columnOf(app: Application): ColumnId {
  return isTerminal(app.status) ? 'closed' : app.status;
}

export function Board({ apps, onOpen }: { apps: Application[]; onOpen: (id: string) => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<ColumnId | null>(null);

  async function drop(col: ColumnId) {
    const app = apps.find((a) => a.id === dragId);
    setDragId(null);
    setOverCol(null);
    if (!app) return;
    // Dropping into Closed defaults to "rejected" — the most common case; the
    // detail panel is where you'd change it to withdrawn/ghosted.
    const next: Status = col === 'closed' ? 'rejected' : col;
    if (app.status !== next) await setStatus(app, next);
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <h1 className="text-lg font-semibold text-ink">Board</h1>
      <p className="-mt-2 text-xs text-muted">Drag a card between columns to log a stage change.</p>

      <div className="flex flex-1 gap-3 overflow-x-auto pb-4">
        {COLUMNS.map((col) => {
          const cards = apps.filter((a) => columnOf(a) === col.id);
          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setOverCol(col.id);
              }}
              onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                void drop(col.id);
              }}
              className={`flex w-64 shrink-0 flex-col rounded-xl border transition-colors ${
                overCol === col.id ? 'border-series-1 bg-surface-2' : 'border-line bg-surface'
              }`}
            >
              <header className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: col.dot }}
                />
                <h2 className="text-xs font-semibold text-ink">{col.label}</h2>
                <span className="ml-auto text-xs tabular-nums text-muted">{cards.length}</span>
              </header>

              <ul className="flex min-h-24 flex-1 flex-col gap-2 p-2">
                {cards.map((a) => (
                  <li key={a.id}>
                    <button
                      draggable
                      onDragStart={() => setDragId(a.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                      }}
                      onClick={() => onOpen(a.id)}
                      className={`w-full cursor-grab rounded-lg border border-line bg-surface-2 p-2.5 text-left transition-opacity active:cursor-grabbing ${
                        dragId === a.id ? 'opacity-40' : ''
                      }`}
                    >
                      <p className="truncate text-sm font-medium text-ink">
                        {a.company || 'Untitled'}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">{a.role || 'No role'}</p>
                      {col.id === 'closed' && (
                        <p className="mt-1.5 text-[11px] text-muted">
                          {STATUS_META[a.status].label}
                        </p>
                      )}
                    </button>
                  </li>
                ))}
                {cards.length === 0 && (
                  <li className="px-1 py-3 text-center text-[11px] text-muted">Empty</li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
