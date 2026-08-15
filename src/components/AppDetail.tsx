import { useEffect, useMemo, useRef, useState } from 'react';
import type { Application, Status, StoredFile, WorkMode } from '../types';
import { ALL_STATUSES, isTerminal, STATUS_META } from '../lib/stages';
import {
  deleteApplication,
  openFile,
  removeEvent,
  saveFile,
  setStatus,
  today,
  updateApplication,
} from '../data';
import { Field, StatusChip } from './ui';
import { IconClose, IconExternal, IconTrash, IconUpload } from './icons';

/** Fields edited as free text, autosaved after a short pause. */
type Draft = Pick<
  Application,
  | 'company'
  | 'role'
  | 'location'
  | 'link'
  | 'source'
  | 'compensation'
  | 'contact'
  | 'jd'
  | 'notes'
  | 'appliedAt'
  | 'workMode'
> & { tagsText: string };

function toDraft(a: Application): Draft {
  return {
    company: a.company,
    role: a.role,
    location: a.location ?? '',
    link: a.link ?? '',
    source: a.source ?? '',
    compensation: a.compensation ?? '',
    contact: a.contact ?? '',
    jd: a.jd ?? '',
    notes: a.notes ?? '',
    appliedAt: a.appliedAt ?? '',
    workMode: a.workMode,
    tagsText: a.tags.join(', '),
  };
}

export function AppDetail({
  app,
  files,
  onClose,
}: {
  app: Application;
  files: StoredFile[];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(app));
  const [saved, setSaved] = useState(false);
  const dirty = useRef(false);
  const appId = app.id;

  // Reset the draft when a different application is opened.
  useEffect(() => {
    setDraft(toDraft(app));
    dirty.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  // Debounced autosave — this is the whole "no save button" contract.
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      const { tagsText, ...rest } = draft;
      void updateApplication(appId, {
        ...rest,
        appliedAt: rest.appliedAt || undefined,
        tags: tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }).then(() => {
        setSaved(true);
        setTimeout(() => setSaved(false), 1200);
      });
    }, 400);
    return () => clearTimeout(t);
  }, [draft, appId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    dirty.current = true;
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const resumes = useMemo(() => files.filter((f) => f.kind === 'resume'), [files]);
  const covers = useMemo(() => files.filter((f) => f.kind === 'cover'), [files]);
  const resume = files.find((f) => f.id === app.resumeId);
  const cover = files.find((f) => f.id === app.coverLetterId);

  const timeline = useMemo(
    () => [...app.events].sort((a, b) => b.date.localeCompare(a.date)),
    [app.events],
  );

  const [newStatus, setNewStatus] = useState<Status>('screen');
  const [newDate, setNewDate] = useState(today());
  const [newNote, setNewNote] = useState('');

  async function attach(kind: 'resume' | 'cover', file: File) {
    const rec = await saveFile(file, kind);
    await updateApplication(appId, kind === 'resume' ? { resumeId: rec.id } : { coverLetterId: rec.id });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
        role="presentation"
        aria-hidden
      />
      <aside
        role="dialog"
        aria-label={`${app.company || 'Application'} details`}
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-line bg-surface shadow-2xl"
      >
        <header className="flex items-start gap-3 border-b border-line p-5">
          <div className="min-w-0 flex-1">
            <input
              className="w-full bg-transparent text-lg font-semibold text-ink outline-none"
              value={draft.company}
              placeholder="Company"
              onChange={(e) => set('company', e.target.value)}
              aria-label="Company"
            />
            <input
              className="mt-0.5 w-full bg-transparent text-sm text-ink-2 outline-none"
              value={draft.role}
              placeholder="Role"
              onChange={(e) => set('role', e.target.value)}
              aria-label="Role"
            />
          </div>
          <span
            className={`mt-1 text-[11px] text-muted transition-opacity ${saved ? 'opacity-100' : 'opacity-0'}`}
            aria-live="polite"
          >
            Saved
          </span>
          <button
            className="btn px-2 py-2"
            onClick={() => {
              if (confirm(`Delete the ${app.company || 'untitled'} application? This can't be undone.`)) {
                void deleteApplication(appId).then(onClose);
              }
            }}
            aria-label="Delete application"
          >
            <IconTrash className="size-4" />
          </button>
          <button className="btn px-2 py-2" onClick={onClose} aria-label="Close">
            <IconClose className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {/* Status */}
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <StatusChip status={app.status} />
            <label className="flex items-center gap-2 text-xs text-muted">
              Move to
              <select
                className="field w-auto py-1.5 text-xs"
                value={app.status}
                onChange={(e) => void setStatus(app, e.target.value as Status)}
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>
            {app.link && (
              <a
                href={app.link}
                target="_blank"
                rel="noreferrer noopener"
                className="btn ml-auto py-1.5 text-xs"
              >
                <IconExternal className="size-3.5" />
                Job posting
              </a>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Job link" className="sm:col-span-2">
              <input
                className="field"
                value={draft.link}
                placeholder="https://…"
                onChange={(e) => set('link', e.target.value)}
              />
            </Field>
            <Field label="Date applied">
              <input
                type="date"
                className="field"
                value={draft.appliedAt}
                onChange={(e) => set('appliedAt', e.target.value)}
              />
            </Field>
            <Field label="Source">
              <input
                className="field"
                value={draft.source}
                placeholder="LinkedIn, referral, careers page…"
                onChange={(e) => set('source', e.target.value)}
              />
            </Field>
            <Field label="Location">
              <input
                className="field"
                value={draft.location}
                placeholder="City, State"
                onChange={(e) => set('location', e.target.value)}
              />
            </Field>
            <Field label="Work mode">
              <select
                className="field"
                value={draft.workMode ?? ''}
                onChange={(e) => set('workMode', (e.target.value || undefined) as WorkMode | undefined)}
              >
                <option value="">—</option>
                <option value="onsite">On-site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>
            </Field>
            <Field label="Compensation">
              <input
                className="field"
                value={draft.compensation}
                placeholder="$140k – $180k"
                onChange={(e) => set('compensation', e.target.value)}
              />
            </Field>
            <Field label="Contact / recruiter">
              <input
                className="field"
                value={draft.contact}
                placeholder="Name, email"
                onChange={(e) => set('contact', e.target.value)}
              />
            </Field>
            <Field label="Tags" className="sm:col-span-2">
              <input
                className="field"
                value={draft.tagsText}
                placeholder="remote, dream job, referral (comma separated)"
                onChange={(e) => set('tagsText', e.target.value)}
              />
            </Field>
          </div>

          {/* Documents */}
          <h3 className="mt-8 mb-3 text-sm font-semibold text-ink">Documents</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <DocPicker
              label="Resume sent"
              current={resume}
              options={resumes}
              onPick={(id) => void updateApplication(appId, { resumeId: id })}
              onUpload={(f) => void attach('resume', f)}
            />
            <DocPicker
              label="Cover letter"
              current={cover}
              options={covers}
              onPick={(id) => void updateApplication(appId, { coverLetterId: id })}
              onUpload={(f) => void attach('cover', f)}
            />
          </div>

          {/* Timeline */}
          <h3 className="mt-8 mb-3 text-sm font-semibold text-ink">Timeline</h3>
          <div className="card divide-y divide-line">
            {timeline.length === 0 && (
              <p className="px-4 py-5 text-sm text-muted">
                No stages logged yet. Add one below and it shows up in the funnel.
              </p>
            )}
            {timeline.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  aria-hidden
                  className="mt-1.5 size-2 shrink-0 rounded-full"
                  style={{ background: STATUS_META[ev.status].dot }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{STATUS_META[ev.status].label}</p>
                  {ev.note && <p className="mt-0.5 text-xs text-ink-2">{ev.note}</p>}
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted">{ev.date}</span>
                <button
                  className="shrink-0 text-muted hover:text-ink"
                  onClick={() => void removeEvent(app, ev.id)}
                  aria-label={`Remove ${STATUS_META[ev.status].label} event`}
                >
                  <IconClose className="size-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex-1">
              <span className="label">Stage</span>
              <select
                className="field"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as Status)}
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Date</span>
              <input
                type="date"
                className="field w-auto"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
            </label>
            <label className="flex-1">
              <span className="label">Note</span>
              <input
                className="field"
                value={newNote}
                placeholder="Optional"
                onChange={(e) => setNewNote(e.target.value)}
              />
            </label>
            <button
              className="btn-primary"
              onClick={() => {
                void setStatus(app, newStatus, newDate, newNote || undefined);
                setNewNote('');
              }}
            >
              Log stage
            </button>
          </div>

          {/* Notes + JD */}
          <h3 className="mt-8 mb-3 text-sm font-semibold text-ink">Notes</h3>
          <textarea
            className="field min-h-28 resize-y"
            value={draft.notes}
            placeholder="Prep notes, interviewer names, what you'd say differently…"
            onChange={(e) => set('notes', e.target.value)}
          />

          <div className="mt-8 mb-3 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-ink">Job description</h3>
            <span className="text-xs text-muted">
              {draft.jd ? `${draft.jd.trim().split(/\s+/).length} words` : 'Paste it here'}
            </span>
          </div>
          <textarea
            className="field min-h-56 resize-y font-mono text-xs leading-relaxed"
            value={draft.jd}
            placeholder="Paste the full job description — it stays searchable after the posting comes down."
            onChange={(e) => set('jd', e.target.value)}
          />

          <p className="mt-6 text-xs text-muted">
            {isTerminal(app.status) ? 'Closed' : 'Open'} · last updated{' '}
            {new Date(app.updatedAt).toLocaleString()}
          </p>
        </div>
      </aside>
    </div>
  );
}

function DocPicker({
  label,
  current,
  options,
  onPick,
  onUpload,
}: {
  label: string;
  current?: StoredFile;
  options: StoredFile[];
  onPick: (id: string | undefined) => void;
  onUpload: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex gap-2">
        <select
          className="field min-w-0 flex-1"
          value={current?.id ?? ''}
          onChange={(e) => onPick(e.target.value || undefined)}
        >
          <option value="">None</option>
          {options.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <button
          className="btn shrink-0 px-2.5"
          onClick={() => input.current?.click()}
          aria-label={`Upload ${label}`}
          title="Upload a new file"
        >
          <IconUpload className="size-4" />
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".pdf,.doc,.docx,.txt,.md,.rtf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = '';
          }}
        />
      </div>
      {current && (
        <button
          className="mt-1.5 text-xs text-muted underline underline-offset-2 hover:text-ink"
          onClick={() => openFile(current)}
        >
          Open {current.filename}
        </button>
      )}
    </div>
  );
}
