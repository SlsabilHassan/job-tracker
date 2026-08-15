import express from 'express';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// Deliberately not `PORT`: dev harnesses and editors inject that for the web
// server, and the API silently stealing it collides with Vite.
const PORT = Number(process.env.API_PORT ?? 3001);
/** Override with JOB_TRACKER_DB to point at Dropbox/iCloud instead. */
const DB_PATH = process.env.JOB_TRACKER_DB ?? join(ROOT, 'data', 'jobs.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
// Deliberately NOT WAL. WAL keeps recent writes in a sidecar `-wal` file, so
// copying jobs.db on its own can miss them, and file-sync tools (Dropbox,
// iCloud) that carry db and -wal out of step can corrupt the database. The
// rollback journal keeps everything inside the one file between transactions,
// which is the whole point of storing it this way. At a few thousand rows the
// throughput difference is irrelevant.
db.pragma('journal_mode = DELETE');
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id            TEXT PRIMARY KEY,
    company       TEXT NOT NULL DEFAULT '',
    role          TEXT NOT NULL DEFAULT '',
    location      TEXT,
    workMode      TEXT,
    link          TEXT,
    source        TEXT,
    jd            TEXT,
    compensation  TEXT,
    resumeId      TEXT,
    coverLetterId TEXT,
    contact       TEXT,
    notes         TEXT,
    tags          TEXT NOT NULL DEFAULT '[]',
    status        TEXT NOT NULL DEFAULT 'saved',
    appliedAt     TEXT,
    createdAt     TEXT NOT NULL,
    updatedAt     TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS events (
    id            TEXT PRIMARY KEY,
    applicationId TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    status        TEXT NOT NULL,
    date          TEXT NOT NULL,
    note          TEXT
  );
  CREATE INDEX IF NOT EXISTS events_app ON events(applicationId);

  CREATE TABLE IF NOT EXISTS files (
    id        TEXT PRIMARY KEY,
    label     TEXT NOT NULL,
    filename  TEXT NOT NULL,
    mime      TEXT NOT NULL,
    size      INTEGER NOT NULL,
    kind      TEXT NOT NULL DEFAULT 'resume',
    createdAt TEXT NOT NULL,
    data      BLOB NOT NULL
  );
`);

// --- snapshots ---------------------------------------------------------------
// One file on one disk is a single point of failure. These rotating local
// snapshots cover the failures that happen *on* this machine — an accidental
// reset, a bad import, corruption. They do NOT cover losing the machine; only
// an off-machine copy does that, which is why /api/db exists.

const BACKUP_DIR = join(dirname(DB_PATH), 'backups');
const KEEP_SNAPSHOTS = 30;
const SNAPSHOT_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Don't re-snapshot on every dev-server restart. */
const MIN_SNAPSHOT_AGE_MS = 6 * 60 * 60 * 1000;

mkdirSync(BACKUP_DIR, { recursive: true });

function listSnapshots() {
  return readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db'))
    .map((name) => {
      const s = statSync(join(BACKUP_DIR, name));
      return { name, size: s.size, createdAt: s.mtime.toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * SQLite's online backup API — safe to call while the server is serving, and it
 * produces a consistent file even mid-transaction. Not a filesystem copy.
 */
async function snapshot(tag = 'auto') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = `jobs-${stamp}-${tag}.db`;
  await db.backup(join(BACKUP_DIR, name));
  for (const old of listSnapshots().slice(KEEP_SNAPSHOTS)) {
    try {
      unlinkSync(join(BACKUP_DIR, old.name));
    } catch {
      /* already gone */
    }
  }
  return name;
}

async function snapshotIfStale() {
  const [newest] = listSnapshots();
  const age = newest ? Date.now() - Date.parse(newest.createdAt) : Infinity;
  if (age > MIN_SNAPSHOT_AGE_MS) await snapshot('auto');
}

/** Columns a client is allowed to write. Anything else in a payload is ignored. */
const APP_COLUMNS = [
  'company',
  'role',
  'location',
  'workMode',
  'link',
  'source',
  'jd',
  'compensation',
  'resumeId',
  'coverLetterId',
  'contact',
  'notes',
  'tags',
  'status',
  'appliedAt',
  'createdAt',
  'updatedAt',
];

/** SQLite has no boolean/array types — tags ride as JSON, undefined becomes NULL. */
function toColumn(key, value) {
  if (key === 'tags') return JSON.stringify(value ?? []);
  return value === undefined ? null : value;
}

function readApplications() {
  const apps = db.prepare('SELECT * FROM applications').all();
  const events = db.prepare('SELECT * FROM events').all();
  const byApp = new Map();
  for (const ev of events) {
    const list = byApp.get(ev.applicationId) ?? [];
    list.push({ id: ev.id, status: ev.status, date: ev.date, note: ev.note ?? undefined });
    byApp.set(ev.applicationId, list);
  }
  return apps.map((row) => {
    const out = { ...row };
    out.tags = JSON.parse(row.tags || '[]');
    out.events = (byApp.get(row.id) ?? []).sort((a, b) => a.date.localeCompare(b.date));
    for (const k of Object.keys(out)) if (out[k] === null) delete out[k];
    out.tags ??= [];
    return out;
  });
}

function readFiles() {
  // Metadata only — blobs stream through /api/files/:id so the state payload
  // stays small no matter how many resumes are stored.
  return db.prepare('SELECT id, label, filename, mime, size, kind, createdAt FROM files').all();
}

function readState() {
  return { applications: readApplications(), files: readFiles() };
}

// --- change notification -----------------------------------------------------
// Every mutation bumps a revision and pings open SSE connections, so a second
// tab (or a second window on the same Mac) redraws without a refresh.

let revision = 0;
const listeners = new Set();

function broadcast() {
  revision += 1;
  const frame = `data: ${JSON.stringify({ revision })}\n\n`;
  for (const res of listeners) res.write(frame);
}

// --- writes ------------------------------------------------------------------

const insertEvent = db.prepare(
  'INSERT INTO events (id, applicationId, status, date, note) VALUES (?, ?, ?, ?, ?)',
);
const clearEvents = db.prepare('DELETE FROM events WHERE applicationId = ?');

function writeEvents(appId, events) {
  clearEvents.run(appId);
  for (const ev of events ?? []) {
    insertEvent.run(ev.id, appId, ev.status, ev.date, ev.note ?? null);
  }
}

const upsertApplication = db.transaction((app) => {
  const cols = APP_COLUMNS.filter((c) => app[c] !== undefined);
  db.prepare(
    `INSERT INTO applications (id, ${cols.join(', ')})
     VALUES (@id, ${cols.map((c) => '@' + c).join(', ')})
     ON CONFLICT(id) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}`,
  ).run({
    id: app.id,
    ...Object.fromEntries(cols.map((c) => [c, toColumn(c, app[c])])),
  });
  if (app.events !== undefined) writeEvents(app.id, app.events);
});

const patchApplication = db.transaction((id, patch) => {
  const cols = APP_COLUMNS.filter((c) => c in patch);
  if (cols.length) {
    db.prepare(
      `UPDATE applications SET ${cols.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`,
    ).run({ id, ...Object.fromEntries(cols.map((c) => [c, toColumn(c, patch[c])])) });
  }
  if (patch.events !== undefined) writeEvents(id, patch.events);
});

// --- app ---------------------------------------------------------------------

const app = express();
app.use(express.json({ limit: '10mb' }));

app.get('/api/state', (_req, res) => {
  res.json({ revision, ...readState() });
});

app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders?.();
  res.write(`data: ${JSON.stringify({ revision })}\n\n`);
  listeners.add(res);
  // Comment frames keep proxies from closing an idle stream.
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(ping);
    listeners.delete(res);
  });
});

app.post('/api/applications', (req, res) => {
  upsertApplication(req.body);
  broadcast();
  res.json({ ok: true });
});

app.patch('/api/applications/:id', (req, res) => {
  patchApplication(req.params.id, req.body);
  broadcast();
  res.json({ ok: true });
});

app.delete('/api/applications/:id', (req, res) => {
  db.prepare('DELETE FROM applications WHERE id = ?').run(req.params.id);
  broadcast();
  res.json({ ok: true });
});

app.post('/api/applications/bulk', (req, res) => {
  db.transaction(() => {
    for (const a of req.body.applications ?? []) upsertApplication(a);
  })();
  broadcast();
  res.json({ ok: true });
});

app.post('/api/reset', async (_req, res) => {
  // Snapshot first, always — this is the one button that can throw everything
  // away, so it must never be the last word.
  const backup = await snapshot('before-reset');
  db.transaction(() => {
    db.prepare('DELETE FROM events').run();
    db.prepare('DELETE FROM applications').run();
    db.prepare('DELETE FROM files').run();
  })();
  broadcast();
  res.json({ ok: true, backup });
});

// --- files -------------------------------------------------------------------

app.post('/api/files', express.raw({ type: '*/*', limit: '25mb' }), (req, res) => {
  const header = (name, fallback = '') => {
    const raw = req.get(name);
    return raw ? decodeURIComponent(raw) : fallback;
  };
  const record = {
    id: header('x-id') || crypto.randomUUID(),
    label: header('x-label') || header('x-filename', 'Untitled').replace(/\.[^.]+$/, ''),
    filename: header('x-filename', 'file'),
    mime: req.get('content-type') || 'application/octet-stream',
    size: req.body.length,
    kind: header('x-kind', 'resume'),
    createdAt: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO files (id, label, filename, mime, size, kind, createdAt, data)
     VALUES (@id, @label, @filename, @mime, @size, @kind, @createdAt, @data)`,
  ).run({ ...record, data: req.body });
  broadcast();
  res.json(record);
});

app.get('/api/files/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).end();
  res.set('Content-Type', row.mime);
  // `inline` so PDFs open in the browser's viewer rather than downloading.
  res.set('Content-Disposition', `inline; filename="${row.filename.replace(/"/g, '')}"`);
  res.send(row.data);
});

app.patch('/api/files/:id', (req, res) => {
  if (typeof req.body.label === 'string') {
    db.prepare('UPDATE files SET label = ? WHERE id = ?').run(req.body.label, req.params.id);
  }
  broadcast();
  res.json({ ok: true });
});

app.delete('/api/files/:id', (req, res) => {
  const { id } = req.params;
  db.transaction(() => {
    db.prepare('UPDATE applications SET resumeId = NULL WHERE resumeId = ?').run(id);
    db.prepare('UPDATE applications SET coverLetterId = NULL WHERE coverLetterId = ?').run(id);
    db.prepare('DELETE FROM files WHERE id = ?').run(id);
  })();
  broadcast();
  res.json({ ok: true });
});

// --- backup ------------------------------------------------------------------

app.get('/api/export', (_req, res) => {
  const files = db.prepare('SELECT * FROM files').all().map(({ data, ...rest }) => ({
    ...rest,
    data: Buffer.from(data).toString('base64'),
  }));
  res.json({
    format: 'job-tracker',
    version: 2,
    exportedAt: new Date().toISOString(),
    applications: readApplications(),
    files,
  });
});

app.post('/api/import', async (req, res) => {
  const payload = req.body;
  if (payload?.format !== 'job-tracker') {
    return res.status(400).json({ error: 'Not a Job Tracker backup file.' });
  }
  // An import overwrites matching ids, so keep a copy of what was there first.
  await snapshot('before-import');
  db.transaction(() => {
    for (const f of payload.files ?? []) {
      db.prepare(
        `INSERT INTO files (id, label, filename, mime, size, kind, createdAt, data)
         VALUES (@id, @label, @filename, @mime, @size, @kind, @createdAt, @data)
         ON CONFLICT(id) DO UPDATE SET label = excluded.label, data = excluded.data`,
      ).run({
        id: f.id,
        label: f.label,
        filename: f.filename,
        mime: f.mime,
        size: f.size,
        kind: f.kind ?? 'resume',
        createdAt: f.createdAt,
        data: Buffer.from(f.data, 'base64'),
      });
    }
    for (const a of payload.applications ?? []) upsertApplication({ ...a, tags: a.tags ?? [] });
  })();
  broadcast();
  res.json({
    applications: (payload.applications ?? []).length,
    files: (payload.files ?? []).length,
  });
});

app.get('/api/meta', (_req, res) => {
  res.json({ dbPath: DB_PATH, backupDir: BACKUP_DIR, revision, snapshots: listSnapshots() });
});

app.post('/api/backups', async (_req, res) => {
  res.json({ name: await snapshot('manual') });
});

/** Download the live database as a single file — the off-machine copy. */
app.get('/api/db', async (_req, res) => {
  const name = await snapshot('download');
  res.download(join(BACKUP_DIR, name), `jobs-${new Date().toISOString().slice(0, 10)}.db`);
});

app.get('/api/backups/:name', (req, res) => {
  // basename() keeps a crafted name from walking out of the backups directory.
  const name = basename(req.params.name);
  const path = join(BACKUP_DIR, name);
  if (!name.endsWith('.db') || !existsSync(path)) return res.status(404).end();
  res.download(path, name);
});

// Serve the built UI when it exists, so `npm start` is a single process.
const dist = join(ROOT, 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
}

app.listen(PORT, '127.0.0.1', async () => {
  console.log(`Job Tracker API on http://localhost:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
  await snapshotIfStale().catch((e) => console.warn('Snapshot failed:', e.message));
  console.log(`Snapshots: ${listSnapshots().length} in ${BACKUP_DIR}`);
  setInterval(() => {
    void snapshot('auto').catch((e) => console.warn('Snapshot failed:', e.message));
  }, SNAPSHOT_INTERVAL_MS).unref();
});
