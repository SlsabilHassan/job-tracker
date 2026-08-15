import { useEffect, useMemo, useRef, useState } from 'react';
import type { Application, StoredFile } from '../types';
import { deleteFile, openFile, saveFile, updateFileLabel } from '../data';
import { resumePerformance } from '../lib/stats';
import { Empty } from './ui';
import { IconExternal, IconTrash, IconUpload } from './icons';

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Local state while typing, one PATCH after the pause — not one per keystroke. */
function LabelInput({ id, label }: { id: string; label: string }) {
  const [value, setValue] = useState(label);
  const dirty = useRef(false);

  useEffect(() => {
    if (!dirty.current) setValue(label);
  }, [label]);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      void updateFileLabel(id, value).then(() => {
        dirty.current = false;
      });
    }, 400);
    return () => clearTimeout(t);
  }, [value, id]);

  return (
    <input
      className="w-full bg-transparent text-sm font-medium text-ink outline-none"
      value={value}
      aria-label="Document label"
      onChange={(e) => {
        dirty.current = true;
        setValue(e.target.value);
      }}
    />
  );
}

export function Resumes({ apps, files }: { apps: Application[]; files: StoredFile[] }) {
  const input = useRef<HTMLInputElement>(null);
  const perf = useMemo(() => {
    const rows = resumePerformance(apps, files);
    return new Map(rows.map((r) => [r.id, r]));
  }, [apps, files]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h1 className="mr-auto text-lg font-semibold text-ink">
          Documents
          <span className="ml-2 text-sm font-normal text-muted">{files.length}</span>
        </h1>
        <button className="btn-primary" onClick={() => input.current?.click()}>
          <IconUpload className="size-4" />
          Upload
        </button>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept=".pdf,.doc,.docx,.txt,.md,.rtf"
          onChange={async (e) => {
            for (const f of Array.from(e.target.files ?? [])) await saveFile(f, 'resume');
            e.target.value = '';
          }}
        />
      </div>

      {files.length === 0 ? (
        <Empty
          title="No documents yet"
          body="Upload the resume versions you send out. Attach one to each application and the dashboard will tell you which version actually gets replies."
          action={
            <button className="btn-primary" onClick={() => input.current?.click()}>
              Upload a resume
            </button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {files.map((f) => {
            const stats = perf.get(f.id);
            return (
              <li key={f.id} className="card flex flex-col gap-3 p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <LabelInput id={f.id} label={f.label} />
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {f.filename} · {size(f.size)} ·{' '}
                      {f.kind === 'cover' ? 'Cover letter' : 'Resume'}
                    </p>
                  </div>
                  <button
                    className="text-muted hover:text-ink"
                    onClick={() => openFile(f)}
                    aria-label={`Open ${f.filename}`}
                  >
                    <IconExternal className="size-4" />
                  </button>
                  <button
                    className="text-muted hover:text-critical"
                    onClick={() => {
                      if (confirm(`Delete "${f.label}"? Applications keep their history but lose the attachment.`))
                        void deleteFile(f.id);
                    }}
                    aria-label={`Delete ${f.label}`}
                  >
                    <IconTrash className="size-4" />
                  </button>
                </div>

                <dl className="grid grid-cols-4 gap-2 border-t border-line pt-3 text-center">
                  {[
                    ['Sent', stats?.sent ?? 0],
                    ['Replies', stats?.responded ?? 0],
                    ['Interviews', stats?.interviews ?? 0],
                    ['Offers', stats?.offers ?? 0],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[11px] text-muted">{label}</dt>
                      <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
