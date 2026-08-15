import { useCallback, useEffect, useRef, useState } from 'react';
import { clearAll, downloadBlob, exportBackup, importBackup } from '../lib/backup';
import { loadSampleData } from '../lib/sample';
import { createSnapshot, fetchMeta, type Meta } from '../data';
import type { ThemeMode } from '../lib/theme';
import { Card, SegmentedControl } from './ui';
import { IconDownload, IconUpload } from './icons';

function bytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function StorageCard({ meta, reload }: { meta: Meta | null; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const snapshots = meta?.snapshots ?? [];

  return (
    <Card title="Database" subtitle="Where this tracker's data actually lives">
      <p className="text-sm text-ink-2">
        Everything — applications, timelines, and the resume files themselves — is in one SQLite
        file on disk:
      </p>
      <code className="mt-2 block overflow-x-auto rounded-lg bg-surface-2 px-3 py-2 text-xs whitespace-nowrap text-ink">
        {meta?.dbPath ?? 'checking…'}
      </code>

      <div className="mt-4 flex items-start gap-2.5">
        <span
          aria-hidden
          className="mt-1.5 size-2 shrink-0 rounded-full"
          style={{ background: 'var(--good)' }}
        />
        <div>
          <p className="text-sm font-medium text-ink">
            {snapshots.length} local snapshot{snapshots.length === 1 ? '' : 's'}
            {snapshots[0] ? ` · newest ${ago(snapshots[0].createdAt)}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Taken daily, and always right before a reset or an import. They live next to the
            database in <code className="text-[11px]">backups/</code>.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a className="btn" href="/api/db">
          <IconDownload className="size-4" />
          Download database file
        </a>
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await createSnapshot().catch(() => null);
            reload();
            setBusy(false);
          }}
        >
          {busy ? 'Snapshotting…' : 'Snapshot now'}
        </button>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-surface-2 p-3">
        <span
          aria-hidden
          className="mt-1.5 size-2 shrink-0 rounded-full"
          style={{ background: 'var(--warning)' }}
        />
        <p className="text-xs text-ink-2">
          Snapshots sit on the same disk as the database, so they cover a bad import or an
          accidental reset — <strong className="font-semibold">not</strong> losing this Mac. For
          that, get a copy off the machine: download the file somewhere synced, or run with{' '}
          <code className="text-[11px]">JOB_TRACKER_DB</code> pointed at a Dropbox or iCloud folder.
        </p>
      </div>

      {snapshots.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-muted hover:text-ink">
            All snapshots
          </summary>
          <ul className="mt-2 divide-y divide-line">
            {snapshots.map((s) => (
              <li key={s.name} className="flex items-center gap-3 py-2 text-xs">
                <a
                  className="min-w-0 flex-1 truncate text-ink-2 underline underline-offset-2 hover:text-ink"
                  href={`/api/backups/${encodeURIComponent(s.name)}`}
                >
                  {s.name}
                </a>
                <span className="shrink-0 tabular-nums text-muted">{bytes(s.size)}</span>
                <span className="w-16 shrink-0 text-right tabular-nums text-muted">
                  {ago(s.createdAt)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-muted">
            To restore one: stop the server, copy the snapshot over{' '}
            <code>{meta?.dbPath ?? 'jobs.db'}</code>, start it again.
          </p>
        </details>
      )}
    </Card>
  );
}

export function Settings({
  mode,
  setMode,
  isEmpty,
}: {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  isEmpty: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);

  const loadMeta = useCallback(() => {
    void fetchMeta()
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  useEffect(loadMeta, [loadMeta]);

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-lg font-semibold text-ink">Settings</h1>

      <Card title="Appearance">
        <SegmentedControl
          ariaLabel="Theme"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Card>

      <StorageCard meta={meta} reload={loadMeta} />

      <Card
        title="Backup"
        subtitle="The one thing that survives anything — a wiped browser, a new laptop."
      >
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            onClick={async () => {
              const blob = await exportBackup();
              downloadBlob(blob, `job-tracker-${new Date().toISOString().slice(0, 10)}.json`);
              setMsg('Exported.');
            }}
          >
            <IconDownload className="size-4" />
            Export everything
          </button>
          <button className="btn" onClick={() => input.current?.click()}>
            <IconUpload className="size-4" />
            Import backup
          </button>
          <input
            ref={input}
            type="file"
            hidden
            accept="application/json,.json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const res = await importBackup(await file.text());
                setMsg(`Imported ${res.applications} applications and ${res.files} files.`);
                loadMeta();
              } catch (err) {
                setMsg(err instanceof Error ? err.message : 'Import failed.');
              }
            }}
          />
        </div>
        <p className="mt-3 text-xs text-muted">
          The export is a single JSON file with your applications and the actual resume files
          embedded, so it restores completely on another machine.
        </p>
      </Card>

      <Card title="Sample data" subtitle="Fill the charts with a realistic season of applications.">
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={!isEmpty}
            title={isEmpty ? undefined : 'Only available on an empty tracker'}
            onClick={async () => {
              await loadSampleData();
              setMsg('Sample data loaded.');
            }}
            style={isEmpty ? undefined : { opacity: 0.5, cursor: 'not-allowed' }}
          >
            Load sample data
          </button>
          <button
            className="btn"
            style={{ color: 'var(--critical)' }}
            onClick={() => {
              if (confirm('Delete every application and document? This cannot be undone.')) {
                void clearAll().then(() => {
                  setMsg('Cleared. A snapshot was saved first — see Database above.');
                  loadMeta();
                });
              }
            }}
          >
            Delete all data
          </button>
        </div>
      </Card>

      {msg && (
        <p className="text-sm text-ink-2" aria-live="polite">
          {msg}
        </p>
      )}
    </div>
  );
}
