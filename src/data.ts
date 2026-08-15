import type { Application, StageEvent, Status, StoredFile } from './types';
import { isTerminal, stageIndex } from './lib/stages';
import { today } from './lib/date';

export { today };

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(body || `${res.status} ${res.statusText}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export interface State {
  revision: number;
  applications: Application[];
  files: StoredFile[];
}

export function fetchState() {
  return request<State>('/api/state');
}

export interface Snapshot {
  name: string;
  size: number;
  createdAt: string;
}

export interface Meta {
  dbPath: string;
  backupDir: string;
  revision: number;
  snapshots: Snapshot[];
}

export function fetchMeta() {
  return request<Meta>('/api/meta');
}

export function createSnapshot() {
  return request<{ name: string }>('/api/backups', { method: 'POST' });
}

// --- applications ------------------------------------------------------------

export function blankApplication(overrides: Partial<Application> = {}): Application {
  const now = new Date().toISOString();
  return {
    id: uid(),
    company: '',
    role: '',
    tags: [],
    status: 'saved',
    events: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export async function createApplication(input: Partial<Application>) {
  const app = blankApplication(input);
  // Creating something already marked as applied should seed the timeline, so
  // the funnel and the "applied over time" chart see it immediately.
  if (app.status !== 'saved' && app.events.length === 0) {
    const date = app.appliedAt ?? today();
    app.events = [{ id: uid(), status: 'applied', date }];
    if (app.status !== 'applied') {
      app.events.push({ id: uid(), status: app.status, date });
    }
    app.appliedAt ??= date;
  }
  await request('/api/applications', json(app));
  return app;
}

export async function updateApplication(id: string, patch: Partial<Application>) {
  await request(`/api/applications/${id}`, {
    ...json({ ...patch, updatedAt: new Date().toISOString() }),
    method: 'PATCH',
  });
}

export async function deleteApplication(id: string) {
  await request(`/api/applications/${id}`, { method: 'DELETE' });
}

export async function bulkPutApplications(applications: Application[]) {
  await request('/api/applications/bulk', json({ applications }));
}

/**
 * Move an application to a new status, appending to its event log. The log is
 * the source of truth for the funnel, so every transition goes through here.
 */
export async function setStatus(app: Application, status: Status, date = today(), note?: string) {
  const events: StageEvent[] = app.events.map((e) => ({ ...e }));
  const existing = events.find((e) => e.status === status);
  if (existing) {
    existing.date = date;
    if (note !== undefined) existing.note = note;
  } else {
    events.push({ id: uid(), status, date, note });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || stageIndex(a.status) - stageIndex(b.status));

  const patch: Partial<Application> = { status, events };
  if (status === 'applied' && !app.appliedAt) patch.appliedAt = date;
  await updateApplication(app.id, patch);
}

export async function removeEvent(app: Application, eventId: string) {
  const events = app.events.filter((e) => e.id !== eventId);
  // Recompute current status from what's left: the latest non-terminal wins
  // unless a terminal event survives.
  const terminal = [...events].reverse().find((e) => isTerminal(e.status));
  const furthest = events.reduce(
    (best, e) => (stageIndex(e.status) > stageIndex(best.status) ? e : best),
    events[0],
  );
  const status: Status = terminal ? terminal.status : (furthest?.status ?? 'saved');
  await updateApplication(app.id, { events, status });
}

// --- files -------------------------------------------------------------------

export async function saveFile(
  file: File,
  kind: StoredFile['kind'],
  label?: string,
): Promise<StoredFile> {
  // Raw body upload — headers carry the metadata, so no multipart parser is
  // needed on either end. encodeURIComponent keeps non-ASCII filenames legal.
  return request<StoredFile>('/api/files', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-filename': encodeURIComponent(file.name),
      'x-kind': kind,
      ...(label ? { 'x-label': encodeURIComponent(label) } : {}),
    },
    body: file,
  });
}

export async function updateFileLabel(id: string, label: string) {
  await request(`/api/files/${id}`, { ...json({ label }), method: 'PATCH' });
}

export async function deleteFile(id: string) {
  await request(`/api/files/${id}`, { method: 'DELETE' });
}

export function fileUrl(f: StoredFile) {
  return `/api/files/${f.id}`;
}

export function openFile(f: StoredFile) {
  window.open(fileUrl(f), '_blank', 'noopener');
}
