import { useState } from 'react';
import { createApplication, today } from './data';
import { useStore } from './store';
import type { RangeKey } from './lib/stats';
import { useTheme, useTokens } from './lib/theme';
import { Dashboard } from './components/Dashboard';
import { ApplicationList } from './components/ApplicationList';
import { Board } from './components/Board';
import { AppDetail } from './components/AppDetail';
import { Resumes } from './components/Resumes';
import { Settings } from './components/Settings';
import { IconBoard, IconChart, IconFile, IconList, IconPlus, IconSettings } from './components/icons';

type View = 'dashboard' | 'list' | 'board' | 'docs' | 'settings';

const NAV: { id: View; label: string; Icon: (p: { className?: string }) => React.ReactElement }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconChart },
  { id: 'list', label: 'Applications', Icon: IconList },
  { id: 'board', label: 'Board', Icon: IconBoard },
  { id: 'docs', label: 'Documents', Icon: IconFile },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export default function App() {
  const [view, setView] = useState<View>('dashboard');
  const [openId, setOpenId] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>('all');
  const { mode, setMode } = useTheme();
  const tokens = useTokens(mode);

  // The server pushes a revision on every write, so the charts stay live —
  // including edits made in another tab.
  const { applications, files, error, refresh } = useStore();

  const loading = applications === undefined || files === undefined;
  const appList = applications ?? [];
  const fileList = files ?? [];
  const open = appList.find((a) => a.id === openId) ?? null;

  async function addApplication() {
    const created = await createApplication({ status: 'applied', appliedAt: today() });
    setOpenId(created.id);
  }

  return (
    <div className="flex h-full">
      <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-4 lg:w-56 lg:items-stretch lg:px-3">
        <div className="mb-4 flex items-center gap-2 px-1 lg:px-2">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold text-white"
            style={{ background: 'var(--series-1)' }}
          >
            JT
          </span>
          <span className="hidden text-sm font-semibold text-ink lg:inline">Job Tracker</span>
        </div>

        {NAV.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setView(id)}
            aria-current={view === id ? 'page' : undefined}
            title={label}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
              view === id ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink-2'
            }`}
          >
            <Icon className="size-[18px] shrink-0" />
            <span className="hidden lg:inline">{label}</span>
          </button>
        ))}

        <button
          onClick={addApplication}
          className="btn-primary mt-auto justify-center px-2.5"
          title="Add application"
        >
          <IconPlus className="size-4 shrink-0" />
          <span className="hidden lg:inline">Add</span>
        </button>
      </nav>

      <main className="flex-1 overflow-y-auto p-5 lg:p-7">
        {error ? (
          <div className="card mx-auto mt-10 max-w-md p-6 text-center">
            <h2 className="text-sm font-semibold text-ink">Can't reach the database</h2>
            <p className="mt-2 text-sm text-muted">
              The API server isn't responding. Start it with{' '}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-xs">npm run dev</code> from the
              project folder, then retry.
            </p>
            <p className="mt-2 text-xs text-muted">{error}</p>
            <button className="btn-primary mx-auto mt-4" onClick={refresh}>
              Retry
            </button>
          </div>
        ) : loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : view === 'dashboard' ? (
          <Dashboard
            apps={appList}
            files={fileList}
            tokens={tokens}
            range={range}
            onRangeChange={setRange}
          />
        ) : view === 'list' ? (
          <ApplicationList
            apps={appList}
            files={fileList}
            onOpen={setOpenId}
            onNew={addApplication}
          />
        ) : view === 'board' ? (
          <Board apps={appList} onOpen={setOpenId} />
        ) : view === 'docs' ? (
          <Resumes apps={appList} files={fileList} />
        ) : (
          <Settings mode={mode} setMode={setMode} isEmpty={appList.length === 0} />
        )}
      </main>

      {open && <AppDetail app={open} files={fileList} onClose={() => setOpenId(null)} />}
    </div>
  );
}
