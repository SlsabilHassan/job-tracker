/**
 * The SQLite file is already the durable copy — these exports exist for moving
 * between machines and for keeping a copy somewhere the app can't reach.
 */

export async function exportBackup(): Promise<Blob> {
  const res = await fetch('/api/export');
  if (!res.ok) throw new Error('Export failed.');
  return new Blob([JSON.stringify(await res.json(), null, 2)], { type: 'application/json' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface ImportResult {
  applications: number;
  files: number;
}

/** Merge a backup into the database. Matching ids are overwritten. */
export async function importBackup(text: string): Promise<ImportResult> {
  const parsed: unknown = JSON.parse(text);
  const res = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'Import failed.');
  }
  return (await res.json()) as ImportResult;
}

export async function clearAll() {
  const res = await fetch('/api/reset', { method: 'POST' });
  if (!res.ok) throw new Error('Could not clear the database.');
}
